const test = require('node:test');
const assert = require('node:assert/strict');

// Every test here runs on the default memory driver; SHARED_STATE_DRIVER is
// left unset so no database is needed. The postgres driver issues the same
// operations against shared_state / shared_events (see the migration).
delete process.env.SHARED_STATE_DRIVER;

const sharedState = require('../utils/sharedState');
const jobLease = require('../utils/jobLease');
const inboxBus = require('../utils/inboxBus');
const aiUsage = require('../utils/aiUsage');
const otpAttempts = require('../utils/otpAttempts');
const loginAttempts = require('../utils/loginAttempts');
const { rateLimit } = require('../middleware/rateLimit');

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

test.beforeEach(() => {
  sharedState.resetMemoryForTests();
});

test('driver defaults to memory and ignores unknown values', () => {
  assert.equal(sharedState.driverName(), 'memory');
  process.env.SHARED_STATE_DRIVER = 'postgres';
  assert.equal(sharedState.driverName(), 'postgres');
  process.env.SHARED_STATE_DRIVER = 'redis';
  assert.equal(sharedState.driverName(), 'memory');
  delete process.env.SHARED_STATE_DRIVER;
});

test('counters increment atomically and reset after their TTL', async () => {
  const first = await sharedState.add('scaling:test:counter', 1, 80);
  assert.equal(first.count, 1);
  const second = await sharedState.add('scaling:test:counter', 1, 80);
  assert.equal(second.count, 2);

  await sleep(120);
  const afterExpiry = await sharedState.add('scaling:test:counter', 1, 5000);
  assert.equal(afterExpiry.count, 1);
});

test('get / set / del round-trip with expiry', async () => {
  await sharedState.set('scaling:test:value', { hello: 'world' }, 5000);
  assert.deepEqual(await sharedState.get('scaling:test:value'), { hello: 'world' });
  await sharedState.del('scaling:test:value');
  assert.equal(await sharedState.get('scaling:test:value'), null);

  await sharedState.set('scaling:test:short', { ok: true }, 30);
  assert.deepEqual(await sharedState.get('scaling:test:short'), { ok: true });
  await sleep(60);
  assert.equal(await sharedState.get('scaling:test:short'), null);
});

test('a lease is exclusive, renewable and released only by its owner', async () => {
  const token = await sharedState.acquireLease('scaling:test:lease', 5000);
  assert.ok(token);
  assert.equal(await sharedState.acquireLease('scaling:test:lease', 5000), null);

  assert.equal(await sharedState.renewLease('scaling:test:lease', 'wrong-token', 5000), false);
  assert.equal(await sharedState.renewLease('scaling:test:lease', token, 5000), true);

  assert.equal(await sharedState.releaseLease('scaling:test:lease', 'wrong-token'), false);
  assert.equal(await sharedState.releaseLease('scaling:test:lease', token), true);

  const again = await sharedState.acquireLease('scaling:test:lease', 5000);
  assert.ok(again);
});

test('an expired lease can be acquired by someone else', async () => {
  const token = await sharedState.acquireLease('scaling:test:short-lease', 30);
  assert.ok(token);
  await sleep(60);
  const takeover = await sharedState.acquireLease('scaling:test:short-lease', 5000);
  assert.ok(takeover);
  assert.notEqual(takeover, token);
});

test('withLease runs once and skips while the lease is held', async () => {
  let runs = 0;
  const first = await jobLease.withLease('scaling:test:job', 5000, async () => {
    runs += 1;
    const nested = await jobLease.withLease('scaling:test:job', 5000, async () => {
      runs += 1;
      return 'should-not-run';
    });
    assert.equal(nested.skipped, true);
    return 'done';
  });

  assert.equal(first.skipped, false);
  assert.equal(first.result, 'done');
  assert.equal(runs, 1);

  // Released after completion, so the next invocation can take it again.
  const second = await jobLease.withLease('scaling:test:job', 5000, async () => 'again');
  assert.equal(second.skipped, false);
  assert.equal(second.result, 'again');
});

test('runScheduled allows one tick per interval across callers', async () => {
  let ticks = 0;
  const tick = () => jobLease.runScheduled('scaling:test:scheduled', 60 * 1000, async () => {
    ticks += 1;
    return 'ran';
  });

  const first = await tick();
  assert.equal(first.skipped, false);
  assert.equal(ticks, 1);

  const second = await tick();
  assert.equal(second.skipped, true);
  assert.equal(ticks, 1);
});

test('publish notifies local subscribers and unsubscribe stops delivery', async () => {
  const seen = [];
  const unsubscribe = sharedState.subscribe('scaling:test:channel', (payload) => seen.push(payload));

  await sharedState.publish('scaling:test:channel', { n: 1 });
  await sharedState.publish('scaling:test:channel', { n: 2 });
  assert.deepEqual(seen, [{ n: 1 }, { n: 2 }]);

  unsubscribe();
  await sharedState.publish('scaling:test:channel', { n: 3 });
  assert.deepEqual(seen, [{ n: 1 }, { n: 2 }]);
});

test('inboxBus fans out SSE change frames and closes streams', () => {
  const frames = [];
  const fakeRes = { write: (chunk) => frames.push(chunk), end: () => frames.push('END') };
  const unsubscribe = inboxBus.subscribe(fakeRes);
  assert.equal(inboxBus.listeners(), 1);

  inboxBus.publish('conv-1');
  assert.ok(frames.some((frame) => String(frame).includes('"conversation_id":"conv-1"')));

  inboxBus.publish();
  assert.ok(frames.some((frame) => String(frame).includes('"conversation_id":null')));

  unsubscribe();
  assert.equal(inboxBus.listeners(), 0);
});

test('rate limit middleware enforces its window for mutating methods only', async () => {
  const limiter = rateLimit({ name: 'scaling-test', windowMs: 60 * 1000, max: 2 });

  const call = (method, ip) => new Promise((resolve) => {
    const req = { method, headers: { 'cf-connecting-ip': ip }, ip };
    const res = {
      statusCode: 200,
      headers: {},
      body: null,
      setHeader(name, value) { this.headers[name] = value; },
      status(code) { this.statusCode = code; return this; },
      json(body) { this.body = body; resolve(this); },
    };
    limiter(req, res, () => {
      res.statusCode = 200;
      resolve(res);
    });
  });

  assert.equal((await call('POST', '203.0.113.10')).statusCode, 200);
  assert.equal((await call('POST', '203.0.113.10')).statusCode, 200);

  const limited = await call('POST', '203.0.113.10');
  assert.equal(limited.statusCode, 429);
  assert.equal(limited.body.code, 'RATE_LIMITED');
  assert.ok(Number(limited.headers['Retry-After']) >= 1);

  // Reads are never counted or throttled.
  assert.equal((await call('GET', '203.0.113.10')).statusCode, 200);
  assert.equal((await call('GET', '203.0.113.10')).statusCode, 200);

  // A different client has its own bucket.
  assert.equal((await call('POST', '203.0.113.11')).statusCode, 200);
});

test('OTP lockout locks after five failures and clears on success', async () => {
  for (let i = 0; i < 4; i += 1) {
    const result = await otpAttempts.recordFailure('Otp@Example.com');
    assert.equal(result.blocked, false);
    assert.equal(result.attemptsLeft, 4 - i);
  }
  const fifth = await otpAttempts.recordFailure('otp@example.com');
  assert.equal(fifth.blocked, true);
  assert.ok(fifth.retryAfterSeconds > 0);

  const locked = await otpAttempts.isLocked('OTP@EXAMPLE.COM');
  assert.equal(locked.blocked, true);

  await otpAttempts.clearFailures('otp@example.com');
  const cleared = await otpAttempts.isLocked('otp@example.com');
  assert.equal(cleared.blocked, false);

  const fresh = await otpAttempts.recordFailure('otp@example.com');
  assert.equal(fresh.blocked, false);
  assert.equal(fresh.attemptsLeft, 4);
});

test('login lockout locks after eight failures', async () => {
  for (let i = 0; i < 7; i += 1) {
    const result = await loginAttempts.recordFailure('staff@example.com');
    assert.equal(result.blocked, false);
  }
  const eighth = await loginAttempts.recordFailure('staff@example.com');
  assert.equal(eighth.blocked, true);
  assert.equal((await loginAttempts.isLocked('staff@example.com')).blocked, true);
});

test('AI limits read the same shared counters another instance would write', async () => {
  const previousUser = process.env.AI_MAX_REQUESTS_PER_USER;
  process.env.AI_MAX_REQUESTS_PER_USER = '1';
  aiUsage.resetUsageForTests();
  try {
    const first = await aiUsage.reserve({ userKey: 'shared-user' });
    assert.equal(first.allowed, true);

    // Simulate a second instance consuming one more request for the same user:
    // the shared counter is what reserve() checks, so this instance blocks.
    const day = new Date().toISOString().slice(0, 10);
    await sharedState.add(`ai:user:${day}:shared-user`, 1, 60 * 1000);

    const second = await aiUsage.reserve({ userKey: 'shared-user' });
    assert.equal(second.allowed, false);
    assert.equal(second.reason, 'user-limit');
  } finally {
    if (previousUser === undefined) delete process.env.AI_MAX_REQUESTS_PER_USER;
    else process.env.AI_MAX_REQUESTS_PER_USER = previousUser;
    aiUsage.resetUsageForTests();
  }
});
