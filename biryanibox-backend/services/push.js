// FCM push delivery for the rider mobile app, backed by firebase-admin.
//
// Firebase is only the transport: the Express API and PostgreSQL remain the
// single authoritative backend (STEP1_ANALYSIS.md §1). Push mirrors the in-app
// notification that was just written to `notifications`, so nothing depends on
// it — a push failure is logged and swallowed exactly like notify.js.
//
// Service account sources (first hit wins):
//   1. FIREBASE_SERVICE_ACCOUNT       — JSON string (Render env var / secret file)
//   2. FIREBASE_SERVICE_ACCOUNT_PATH  — explicit file path
//   3. mobile app/firebase-service-account.json (repo root, gitignored)
//
// Without a service account every send is a logged no-op, so local dev, tests
// and the web ERP keep working while the real phone alerts stay switched off.

const fs = require('fs');
const path = require('path');
const prisma = require('../config/prisma');

const DEFAULT_ACCOUNT_PATH = path.resolve(
  __dirname,
  '..',
  '..',
  'mobile app',
  'firebase-service-account.json',
);

// Codes FCM returns for a token that will never work again (app uninstalled,
// token rotated, malformed) — those rows are deleted from device_tokens so the
// table does not grow a graveyard of dead phones.
const INVALID_TOKEN_CODES = new Set([
  'messaging/registration-token-not-registered',
  'messaging/invalid-registration-token',
  'messaging/invalid-argument',
]);

function readServiceAccount() {
  if (process.env.FIREBASE_SERVICE_ACCOUNT) {
    try {
      const parsed = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
      if (parsed?.project_id && parsed?.client_email && parsed?.private_key) return parsed;
      console.warn('[Push] FIREBASE_SERVICE_ACCOUNT is set but is missing project_id, client_email or private_key');
    } catch (err) {
      console.warn(`[Push] FIREBASE_SERVICE_ACCOUNT is not valid JSON: ${err.message}`);
    }
    return null;
  }

  const filePath = process.env.FIREBASE_SERVICE_ACCOUNT_PATH || DEFAULT_ACCOUNT_PATH;
  try {
    if (!fs.existsSync(filePath)) return null;
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    if (parsed?.project_id && parsed?.client_email && parsed?.private_key) return parsed;
    console.warn(`[Push] Service account at ${filePath} is missing project_id, client_email or private_key`);
  } catch (err) {
    console.warn(`[Push] Could not read service account at ${filePath}: ${err.message}`);
  }
  return null;
}

let cachedClient = null;

function getClient() {
  if (cachedClient) return cachedClient;

  const serviceAccount = readServiceAccount();
  if (!serviceAccount) {
    cachedClient = { ok: false, reason: 'not-configured', messaging: null };
    return cachedClient;
  }

  try {
    // firebase-admin v14 exposes the modular API only.
    const { initializeApp, getApps, cert } = require('firebase-admin/app');
    const { getMessaging } = require('firebase-admin/messaging');
    const appName = 'biryanibox-push';
    const existing = getApps().find((a) => a.name === appName);
    const app = existing || initializeApp(
      { credential: cert(serviceAccount), projectId: serviceAccount.project_id },
      appName,
    );
    cachedClient = { ok: true, reason: null, messaging: getMessaging(app) };
    console.log(`[Push] Firebase messaging ready (project ${serviceAccount.project_id})`);
  } catch (err) {
    console.error('[Push] Firebase initialisation failed:', err.message);
    cachedClient = { ok: false, reason: 'init-failed', messaging: null };
  }
  return cachedClient;
}

/** True when a service account is present and Firebase initialised. */
const isConfigured = () => getClient().ok;

/** FCM data values must be strings; drop null/undefined keys. */
function stringData(data = {}) {
  const out = {};
  for (const [key, value] of Object.entries(data || {})) {
    if (value === undefined || value === null || value === '') continue;
    out[key] = String(value);
  }
  return out;
}

async function removeDeadTokens(tokens) {
  if (!tokens.length) return 0;
  try {
    const result = await prisma.deviceToken.deleteMany({ where: { token: { in: tokens } } });
    return result.count;
  } catch (err) {
    console.error('[Push] Could not prune dead tokens:', err.message);
    return 0;
  }
}

/**
 * Push one alert to a list of FCM registration tokens.
 * Never throws — push is a side effect of an already committed change.
 */
async function sendToTokens(tokens, { title, message, data } = {}) {
  const unique = [...new Set((tokens || []).filter((t) => typeof t === 'string' && t.trim()).map((t) => t.trim()))];
  if (!unique.length) return { sent: 0, failed: 0, removed: 0, skipped: true, reason: 'no-tokens' };
  if (!title) return { sent: 0, failed: 0, removed: 0, skipped: true, reason: 'no-title' };

  const client = getClient();
  if (!client.ok) return { sent: 0, failed: 0, removed: 0, skipped: true, reason: client.reason };

  let sent = 0;
  let failed = 0;
  const dead = [];

  // FCM accepts at most 500 tokens per multicast request.
  for (let i = 0; i < unique.length; i += 500) {
    const chunk = unique.slice(i, i + 500);
    try {
      const res = await client.messaging.sendEachForMulticast({
        tokens: chunk,
        notification: { title: String(title), body: String(message || '') },
        data: stringData(data),
        android: { priority: 'high' },
      });
      sent += res.successCount || 0;
      failed += res.failureCount || 0;
      (res.responses || []).forEach((r, idx) => {
        if (r.success) return;
        if (INVALID_TOKEN_CODES.has(r.error?.code || '')) dead.push(chunk[idx]);
      });
    } catch (err) {
      failed += chunk.length;
      console.error('[Push] Send failed:', err.message);
    }
  }

  const removed = await removeDeadTokens(dead);
  return { sent, failed, removed, skipped: false };
}

/** Push to every device registered by the given user ids. */
async function notifyUsers(userIds, { title, message, data } = {}) {
  const ids = [...new Set((userIds || []).filter(Boolean).map(String))];
  if (!ids.length) return { sent: 0, failed: 0, removed: 0, skipped: true, reason: 'no-users' };
  try {
    const rows = await prisma.deviceToken.findMany({
      where: { user_id: { in: ids } },
      select: { token: true },
    });
    return await sendToTokens(rows.map((r) => r.token), { title, message, data });
  } catch (err) {
    console.error('[Push] Token lookup failed:', err.message);
    return { sent: 0, failed: 0, removed: 0, skipped: true, reason: 'lookup-failed' };
  }
}

/** Fire-and-forget wrapper: committed routes must never wait on push. */
function pushAsync(promise) {
  Promise.resolve(promise).catch((err) => console.error('[Push] Delivery error:', err.message));
}

module.exports = { isConfigured, sendToTokens, notifyUsers, pushAsync };
