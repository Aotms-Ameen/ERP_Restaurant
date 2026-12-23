// AI usage limits, throttling and cost monitoring.
//
// Every model call funnels through here so a misconfigured assistant cannot
// burn through a provider balance: per-user, per-session, per-minute and global
// daily limits are enforced before the network call, input and output sizes are
// capped, and token usage and estimated cost are tracked for a usage report.
//
// Pricing is never invented. The operator supplies the provider's published
// per-million-token rates through environment variables; until they do, the
// estimated cost stays at 0 and cost reports say pricing is not configured.
//
// Limit counters live in sharedState, so with SHARED_STATE_DRIVER=postgres
// every API instance draws from the same daily / per-user / per-session /
// per-minute budget and the same monthly spend cap. With the default memory
// driver the counters are process-local, which is correct for a single
// instance. The detailed usage report (tokens, successes, per-model breakdown)
// is still kept per process; fleet-wide enforcement is what is shared.
//
// reserve() is async. A shared-store failure fails closed (the call is blocked
// with reason "storage-unavailable") because the point of the limiter is to
// protect provider spend.

const sharedState = require('./sharedState');

const num = (name, fallback, { min = 0, max = Number.MAX_SAFE_INTEGER } = {}) => {
  const raw = process.env[name];
  if (raw === undefined || raw === null || String(raw).trim() === '') return fallback;
  const value = Number(raw);
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
};

/** Effective limits, read fresh so a restart or test can change them via env. */
function limits() {
  return {
    maxRequestsPerUser: Math.floor(num('AI_MAX_REQUESTS_PER_USER', 40, { min: 1, max: 10000 })),
    maxRequestsPerSession: Math.floor(num('AI_MAX_REQUESTS_PER_SESSION', 12, { min: 1, max: 10000 })),
    maxRequestsPerMinute: Math.floor(num('AI_MAX_REQUESTS_PER_MINUTE', 10, { min: 1, max: 1000 })),
    maxInputTokens: Math.floor(num('AI_MAX_INPUT_TOKENS', 4000, { min: 100, max: 200000 })),
    maxOutputTokens: Math.floor(num('AI_MAX_OUTPUT_TOKENS', 500, { min: 32, max: 16000 })),
    dailyRequestLimit: Math.floor(num('AI_DAILY_REQUEST_LIMIT', 500, { min: 1, max: 1000000 })),
    monthlyBudgetUsd: num('AI_MONTHLY_BUDGET_USD', 0, { min: 0, max: 1000000 }),
    requestTimeoutMs: Math.floor(num('AI_REQUEST_TIMEOUT_MS', 12000, { min: 1000, max: 60000 })),
    maxRetries: Math.floor(num('AI_MAX_RETRIES', 1, { min: 0, max: 3 })),
    priceInputPerMillionUsd: num('AI_PRICE_INPUT_PER_1M_USD', 0, { min: 0, max: 100000 }),
    priceOutputPerMillionUsd: num('AI_PRICE_OUTPUT_PER_1M_USD', 0, { min: 0, max: 100000 }),
  };
}

const emptyCounters = () => ({
  requests: 0,
  success: 0,
  failed: 0,
  blocked: 0,
  inputTokens: 0,
  outputTokens: 0,
  estimatedCostUsd: 0,
  byModel: {},
});

const state = {
  totals: emptyCounters(),
  days: new Map(),      // 'YYYY-MM-DD' -> counters
  users: new Map(),     // `${userKey}|${day}` -> count
  sessions: new Map(),  // `${sessionKey}|${day}` -> count
  reasons: {},          // normalised failure/block reason -> count
};

const dayKey = (date = new Date()) => date.toISOString().slice(0, 10);
const monthKey = (date = new Date()) => date.toISOString().slice(0, 7);

/** TTL that carries a day-scoped counter past the next UTC midnight. */
function endOfUtcDayTtl(now) {
  const date = new Date(now);
  const nextMidnight = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + 1);
  return Math.max(60 * 1000, nextMidnight - now + 60 * 1000);
}

function cloneCounters(counters) {
  return { ...counters, byModel: { ...counters.byModel } };
}

function dayBucket(day) {
  if (!state.days.has(day)) state.days.set(day, emptyCounters());
  return state.days.get(day);
}

function modelKey(provider, model) {
  return `${provider || 'unknown'}|${model || 'unknown'}`;
}

function bumpModel(counters, provider, model, delta) {
  const key = modelKey(provider, model);
  if (!counters.byModel[key]) {
    counters.byModel[key] = {
      provider: provider || 'unknown',
      model: model || 'unknown',
      requests: 0,
      success: 0,
      failed: 0,
      inputTokens: 0,
      outputTokens: 0,
      estimatedCostUsd: 0,
    };
  }
  const entry = counters.byModel[key];
  entry.requests += delta.requests || 0;
  entry.success += delta.success || 0;
  entry.failed += delta.failed || 0;
  entry.inputTokens += delta.inputTokens || 0;
  entry.outputTokens += delta.outputTokens || 0;
  entry.estimatedCostUsd += delta.estimatedCostUsd || 0;
}

/** Approximate tokens from characters. Real provider usage wins when returned. */
function estimateTokens(text) {
  const length = String(text ?? '').length;
  return length === 0 ? 0 : Math.ceil(length / 4);
}

function safeReason(reason) {
  const text = String(reason || '').toLowerCase();
  if (!text) return 'unknown';
  if (text.startsWith('limit:')) return text.slice(0, 40);
  if (text.includes('timeout') || text.includes('in time')) return 'timeout';
  if (/\b(429)\b/.test(text)) return 'http-429';
  if (/\b5\d\d\b/.test(text)) return 'http-5xx';
  if (/\b4\d\d\b/.test(text)) return 'http-4xx';
  if (text.includes('no text') || text.includes('empty')) return 'empty-response';
  return 'network-or-other';
}

function countReason(reason) {
  const key = safeReason(reason);
  state.reasons[key] = (state.reasons[key] || 0) + 1;
}

function monthSpend(month) {
  let total = 0;
  for (const [day, counters] of state.days.entries()) {
    if (day.startsWith(month)) total += counters.estimatedCostUsd || 0;
  }
  return total;
}

function prune(now, day) {
  // Keep at most ~62 days of daily buckets.
  if (state.days.size > 70) {
    const cutoff = new Date(now - 62 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    for (const key of state.days.keys()) {
      if (key < cutoff) state.days.delete(key);
    }
  }
  // Daily per-user / per-session slots from previous days are dead weight.
  if (state.users.size > 5000) {
    for (const key of state.users.keys()) {
      if (!key.endsWith(`|${day}`)) state.users.delete(key);
    }
  }
  if (state.sessions.size > 5000) {
    for (const key of state.sessions.keys()) {
      if (!key.endsWith(`|${day}`)) state.sessions.delete(key);
    }
  }
}

function block(reason, retryAfterSeconds = null) {
  const day = dayBucket(dayKey());
  day.blocked += 1;
  state.totals.blocked += 1;
  countReason(`limit:${reason}`);
  return { allowed: false, reason, retryAfterSeconds };
}

/**
 * Checks every limit and, when allowed, reserves one request slot.
 * Call this immediately before the provider fetch; call record() when it ends.
 *
 * Shared counters are read first and incremented only when every check passes,
 * so blocked attempts do not consume budget. Two requests racing on different
 * instances can exceed a limit by at most one per racing instance.
 */
async function reserve({ userKey = 'anonymous', sessionKey = null } = {}) {
  const cfg = limits();
  const now = Date.now();
  const day = dayKey(new Date(now));
  const month = monthKey(new Date(now));
  const driver = sharedState.driverName();
  prune(now, day);

  const dayCounterKey = `ai:day:${day}`;
  const userCounterKey = `ai:user:${day}:${userKey}`;
  const sessionCounterKey = sessionKey ? `ai:session:${day}:${sessionKey}` : null;
  const minuteStart = Math.floor(now / 60000) * 60000;
  const minuteCounterKey = `ai:minute:${userKey}:${minuteStart}`;
  const costKey = `ai:month:${month}:cost_micros`;

  try {
    const [dayRow, userRow, sessionRow, minuteRow, costRow] = await Promise.all([
      sharedState.get(dayCounterKey),
      sharedState.get(userCounterKey),
      sessionCounterKey ? sharedState.get(sessionCounterKey) : Promise.resolve(null),
      sharedState.get(minuteCounterKey),
      driver === sharedState.POSTGRES ? sharedState.get(costKey) : Promise.resolve(null),
    ]);

    const spend = driver === sharedState.POSTGRES
      ? Number(costRow && costRow.count ? costRow.count : 0) / 1e6
      : monthSpend(month);

    if (cfg.monthlyBudgetUsd > 0 && spend >= cfg.monthlyBudgetUsd) {
      return block('monthly-budget');
    }
    if (Number(dayRow && dayRow.count) >= cfg.dailyRequestLimit) {
      return block('daily-limit');
    }
    if (Number(userRow && userRow.count) >= cfg.maxRequestsPerUser) {
      return block('user-limit');
    }
    if (sessionCounterKey && Number(sessionRow && sessionRow.count) >= cfg.maxRequestsPerSession) {
      return block('session-limit');
    }
    if (Number(minuteRow && minuteRow.count) >= cfg.maxRequestsPerMinute) {
      const retryAfterMs = Math.max(1000, minuteStart + 60000 - now);
      return block('rate-limit', Math.ceil(retryAfterMs / 1000));
    }

    // All checks passed — take the slots.
    const dayTtl = endOfUtcDayTtl(now);
    const writes = [
      sharedState.add(dayCounterKey, 1, dayTtl),
      sharedState.add(userCounterKey, 1, dayTtl),
      sharedState.add(minuteCounterKey, 1, 2 * 60 * 1000),
    ];
    if (sessionCounterKey) writes.push(sharedState.add(sessionCounterKey, 1, dayTtl));
    await Promise.all(writes);
  } catch (err) {
    console.error(`[AI] Usage store unavailable (${driver}):`, err.message);
    return block('storage-unavailable');
  }

  // Mirror into the process-local report counters.
  const today = dayBucket(day);
  state.users.set(`${userKey}|${day}`, (state.users.get(`${userKey}|${day}`) || 0) + 1);
  if (sessionKey) {
    const sessionSlot = `${sessionKey}|${day}`;
    state.sessions.set(sessionSlot, (state.sessions.get(sessionSlot) || 0) + 1);
  }
  today.requests += 1;
  state.totals.requests += 1;

  return { allowed: true };
}

/**
 * Records the outcome of a reserved request. Never pass prompts, keys or
 * personal data here — only counts, tokens, provider/model and a normalised
 * reason.
 */
function record({
  provider,
  model,
  inputTokens = 0,
  outputTokens = 0,
  ok = false,
  reason = null,
} = {}) {
  const cfg = limits();
  const today = dayBucket(dayKey());
  const inTokens = Math.max(0, Math.round(Number(inputTokens) || 0));
  const outTokens = Math.max(0, Math.round(Number(outputTokens) || 0));
  const cost = (inTokens / 1e6) * cfg.priceInputPerMillionUsd
    + (outTokens / 1e6) * cfg.priceOutputPerMillionUsd;

  const delta = {
    success: ok ? 1 : 0,
    failed: ok ? 0 : 1,
    inputTokens: inTokens,
    outputTokens: outTokens,
    estimatedCostUsd: cost,
  };

  for (const counters of [state.totals, today]) {
    counters.success += delta.success;
    counters.failed += delta.failed;
    counters.inputTokens += inTokens;
    counters.outputTokens += outTokens;
    counters.estimatedCostUsd += cost;
    bumpModel(counters, provider, model, delta);
  }

  if (!ok) countReason(reason);

  // The monthly budget check reads this key across instances; keep it in sync
  // without making the caller wait. Priced at zero until rates are configured.
  if (cost > 0 && sharedState.driverName() === sharedState.POSTGRES) {
    const key = `ai:month:${monthKey()}:cost_micros`;
    sharedState.add(key, Math.round(cost * 1e6), 40 * 24 * 60 * 60 * 1000).catch((err) => {
      console.error('[AI] Could not persist monthly spend:', err.message);
    });
  }

  return { inputTokens: inTokens, outputTokens: outTokens, estimatedCostUsd: cost };
}

/**
 * Trim a chat `messages` array so the estimated input fits the token budget.
 * System messages keep the first 75% of the budget; conversation turns are
 * kept newest-first and the tail of the budget goes to the latest message.
 */
function fitMessages(messages, maxInputTokens = limits().maxInputTokens) {
  const maxChars = Math.max(200, Math.floor(maxInputTokens * 4));
  const list = (Array.isArray(messages) ? messages : []).map((message) => ({
    role: message.role,
    content: String(message.content ?? ''),
  }));

  const total = list.reduce((sum, message) => sum + message.content.length, 0);
  if (total <= maxChars) return list;

  const systemBudget = Math.floor(maxChars * 0.75);
  let systemChars = 0;
  const system = [];
  for (const message of list.filter((item) => item.role === 'system')) {
    const room = systemBudget - systemChars;
    if (room <= 0) break;
    const content = message.content.slice(0, room);
    if (!content) continue;
    system.push({ role: message.role, content });
    systemChars += content.length;
  }

  let room = maxChars - systemChars;
  const conversation = [];
  const turns = list.filter((item) => item.role !== 'system');
  for (let i = turns.length - 1; i >= 0 && room > 0; i -= 1) {
    const content = turns[i].content.slice(0, room);
    if (!content) continue;
    conversation.unshift({ role: turns[i].role, content });
    room -= content.length;
  }

  return [...system, ...conversation];
}

function aggregateMonth(month) {
  const monthBucket = emptyCounters();
  for (const [day, counters] of state.days.entries()) {
    if (!day.startsWith(month)) continue;
    monthBucket.requests += counters.requests;
    monthBucket.success += counters.success;
    monthBucket.failed += counters.failed;
    monthBucket.blocked += counters.blocked;
    monthBucket.inputTokens += counters.inputTokens;
    monthBucket.outputTokens += counters.outputTokens;
    monthBucket.estimatedCostUsd += counters.estimatedCostUsd;
    for (const [key, entry] of Object.entries(counters.byModel)) {
      if (!monthBucket.byModel[key]) monthBucket.byModel[key] = { ...entry };
      else {
        const target = monthBucket.byModel[key];
        target.requests += entry.requests;
        target.success += entry.success;
        target.failed += entry.failed;
        target.inputTokens += entry.inputTokens;
        target.outputTokens += entry.outputTokens;
        target.estimatedCostUsd += entry.estimatedCostUsd;
      }
    }
  }
  return monthBucket;
}

/** Usage and cost report for the admin endpoint and logs (no secrets/PII). */
function usageReport() {
  const cfg = limits();
  const now = new Date();
  const day = dayKey(now);
  const month = monthKey(now);
  const today = state.days.get(day) || emptyCounters();
  const monthStats = aggregateMonth(month);
  const driver = sharedState.driverName();

  return {
    generated_at: now.toISOString(),
    limits: cfg,
    state_driver: driver,
    // With postgres counters, limits are enforced fleet-wide but this report
    // still shows the requests served by the answering instance.
    report_scope: driver === sharedState.POSTGRES ? 'instance' : 'process',
    pricing_configured: cfg.priceInputPerMillionUsd > 0 || cfg.priceOutputPerMillionUsd > 0,
    budget_configured: cfg.monthlyBudgetUsd > 0,
    totals: cloneCounters(state.totals),
    today: cloneCounters(today),
    current_month: { month, ...cloneCounters(monthStats) },
    by_date: [...state.days.entries()]
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .slice(-31)
      .map(([date, counters]) => ({ date, ...cloneCounters(counters) })),
    reasons: { ...state.reasons },
  };
}

/** Test helper: clear every in-memory counter and shared test state. */
function resetUsageForTests() {
  state.totals = emptyCounters();
  state.days.clear();
  state.users.clear();
  state.sessions.clear();
  state.reasons = {};
  if (sharedState.driverName() === sharedState.MEMORY) {
    sharedState.resetMemoryForTests();
  }
}

module.exports = {
  limits,
  estimateTokens,
  fitMessages,
  reserve,
  record,
  usageReport,
  resetUsageForTests,
};
