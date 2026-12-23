const test = require('node:test');
const assert = require('node:assert/strict');

// Stub the Prisma module before loading the middleware so no database client is
// constructed and no query can leave the machine.
process.env.JWT_SECRET = 'qa-test-jwt-secret-do-not-use-in-production';

let userRow = null;
const prismaPath = require.resolve('../config/prisma');
require.cache[prismaPath] = {
  id: prismaPath,
  filename: prismaPath,
  loaded: true,
  exports: {
    user: {
      findUnique: async () => userRow,
    },
  },
};

const jwt = require('jsonwebtoken');
const { protect, authorize, optionalProtect } = require('../middleware/auth');

const SECRET = process.env.JWT_SECRET;
const sign = (payload) => jwt.sign(payload, SECRET, { expiresIn: '1h' });

const makeRes = () => {
  const res = {
    statusCode: 200,
    body: undefined,
    status(code) { this.statusCode = code; return this; },
    json(payload) { this.body = payload; return this; },
  };
  return res;
};

const makeReq = (token) => ({
  headers: token ? { authorization: `Bearer ${token}` } : {},
});

const baseUser = () => ({
  id: 'user-1',
  name: 'Test User',
  email: 'test@example.com',
  role: 'customer',
  is_active: true,
  is_approved: true,
  token_version: 1,
  password_hash: 'hash',
});

test.beforeEach(() => {
  userRow = baseUser();
});

test('protect rejects a missing token', async () => {
  const res = makeRes();
  let nextCalled = false;
  await protect(makeReq(), res, () => { nextCalled = true; });
  assert.equal(res.statusCode, 401);
  assert.equal(nextCalled, false);
});

test('protect accepts a valid access token for an active approved user', async () => {
  const res = makeRes();
  let nextCalled = false;
  const req = makeReq(sign({ id: 'user-1', purpose: 'access', tv: 1 }));
  await protect(req, res, () => { nextCalled = true; });
  assert.equal(nextCalled, true);
  assert.equal(req.user.id, 'user-1');
  assert.equal(req.user._id, 'user-1');
  assert.equal(req.user.password_hash, undefined);
});

test('protect rejects MFA intermediate tokens', async () => {
  for (const purpose of ['mfa_login', 'mfa_setup']) {
    const res = makeRes();
    let nextCalled = false;
    await protect(makeReq(sign({ id: 'user-1', purpose, tv: 1 })), res, () => { nextCalled = true; });
    assert.equal(res.statusCode, 401);
    assert.equal(nextCalled, false);
  }
});

test('protect rejects a token whose token_version was revoked', async () => {
  const res = makeRes();
  let nextCalled = false;
  await protect(makeReq(sign({ id: 'user-1', purpose: 'access', tv: 0 })), res, () => { nextCalled = true; });
  assert.equal(res.statusCode, 401);
  assert.equal(nextCalled, false);
});

test('protect rejects deactivated users', async () => {
  userRow.is_active = false;
  const res = makeRes();
  let nextCalled = false;
  await protect(makeReq(sign({ id: 'user-1', purpose: 'access', tv: 1 })), res, () => { nextCalled = true; });
  assert.equal(res.statusCode, 401);
  assert.equal(nextCalled, false);
});

test('protect rejects users awaiting owner approval', async () => {
  userRow.is_approved = false;
  const res = makeRes();
  let nextCalled = false;
  await protect(makeReq(sign({ id: 'user-1', purpose: 'access', tv: 1 })), res, () => { nextCalled = true; });
  assert.equal(res.statusCode, 401);
  assert.equal(nextCalled, false);
});

test('protect accepts legacy users with is_approved undefined', async () => {
  delete userRow.is_approved;
  const res = makeRes();
  let nextCalled = false;
  await protect(makeReq(sign({ id: 'user-1', purpose: 'access', tv: 1 })), res, () => { nextCalled = true; });
  assert.equal(nextCalled, true);
});

test('protect rejects tokens for users that no longer exist', async () => {
  userRow = null;
  const res = makeRes();
  let nextCalled = false;
  await protect(makeReq(sign({ id: 'ghost', purpose: 'access', tv: 0 })), res, () => { nextCalled = true; });
  assert.equal(res.statusCode, 401);
  assert.equal(nextCalled, false);
});

test('protect rejects tokens signed with the wrong secret or malformed tokens', async () => {
  for (const token of [jwt.sign({ id: 'user-1' }, 'wrong-secret'), 'not-a-jwt']) {
    const res = makeRes();
    let nextCalled = false;
    await protect(makeReq(token), res, () => { nextCalled = true; });
    assert.equal(res.statusCode, 401);
    assert.equal(nextCalled, false);
  }
});

test('optionalProtect lets guests through and ignores invalid tokens', async () => {
  let nextCalled = 0;
  const reqGuest = makeReq(undefined);
  await optionalProtect(reqGuest, makeRes(), () => { nextCalled += 1; });
  assert.equal(nextCalled, 1);
  assert.equal(reqGuest.user, undefined);

  userRow.is_active = false;
  const reqBad = makeReq(sign({ id: 'user-1', purpose: 'access', tv: 1 }));
  await optionalProtect(reqBad, makeRes(), () => { nextCalled += 1; });
  assert.equal(nextCalled, 2);
  assert.equal(reqBad.user, undefined);
});

test('authorize allows listed roles and denies others', () => {
  const middleware = authorize('owner', 'manager');

  const resOk = makeRes();
  let nextOk = false;
  middleware({ user: { role: 'manager' } }, resOk, () => { nextOk = true; });
  assert.equal(nextOk, true);

  const resDenied = makeRes();
  let nextDenied = false;
  middleware({ user: { role: 'customer' } }, resDenied, () => { nextDenied = true; });
  assert.equal(resDenied.statusCode, 403);
  assert.equal(nextDenied, false);
});
