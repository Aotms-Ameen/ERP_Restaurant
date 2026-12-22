// Supabase Auth two-step login (authenticator app TOTP).
//
// The app keeps its own email+password check and its own JWT session
// (`public.users` + `bb_token`), so Supabase Auth is used purely as the TOTP
// engine: every user is linked to an `auth.users` record and gets an aal1
// session (magic-link exchange, server-side only — no email is sent), which the
// authenticator code then upgrades to aal2. Passwords are never stored in
// Supabase: the throwaway one set at creation is random and never used.
const crypto = require('crypto');
const { createClient } = require('@supabase/supabase-js');
const prisma = require('../config/prisma');

const SUPABASE_URL = (process.env.SUPABASE_URL || '').replace(/\/+$/, '');
const PUBLISHABLE_KEY =
  process.env.SUPABASE_PUBLISHABLE_KEY ||
  process.env.SUPABASE_ANON_KEY ||
  process.env.SUPABASE_KEY;
const SECRET_KEY =
  process.env.SUPABASE_SECRET_KEY ||
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.SUPABASE_SERVICE_KEY ||
  process.env.SUPABASE_KEY;

const isConfigured = Boolean(SUPABASE_URL && PUBLISHABLE_KEY && SECRET_KEY);
const ISSUER = 'Biryani Box';

class MfaError extends Error {
  constructor(message, status = 400, code = null) {
    super(message);
    this.name = 'MfaError';
    this.status = status;
    this.code = code;
  }
}

// Roles that must set up an authenticator app before they can sign in.
// Comma separated; defaults to the privileged dashboard roles. Set
// MFA_REQUIRED_ROLES=none (or empty) to make two-step login purely optional.
const requiredRoles = () =>
  String(process.env.MFA_REQUIRED_ROLES ?? 'owner,manager')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter((s) => s && s !== 'none');

const roleRequiresMfa = (role) => requiredRoles().includes(String(role || '').toLowerCase());

let adminClient = null;
const getAdmin = () => {
  if (!isConfigured) throw new MfaError('Two-step login is not configured on this server', 503, 'MFA_UNAVAILABLE');
  if (!adminClient) {
    adminClient = createClient(SUPABASE_URL, SECRET_KEY, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
  }
  return adminClient.auth.admin;
};

// Walk auth.users to find the account for an email. listUsers is paginated and
// the client library exposes no lookup-by-email on the admin API.
async function findAuthUserByEmail(email) {
  const target = String(email || '').trim().toLowerCase();
  if (!target) return null;
  const adm = getAdmin();
  for (let page = 1; page <= 25; page++) {
    const { data, error } = await adm.listUsers({ page, perPage: 200 });
    if (error) throw new MfaError(error.message || 'Could not read Supabase Auth users', 502, 'MFA_LOOKUP_FAILED');
    const users = data?.users || [];
    const hit = users.find((u) => (u.email || '').toLowerCase() === target);
    if (hit) return hit;
    if (users.length < 200) break;
  }
  return null;
}

/**
 * Returns the Supabase Auth user id for an app user, creating and linking the
 * auth.users record on first use.
 */
async function ensureAuthUser(user) {
  if (!isConfigured) throw new MfaError('Two-step login is not configured on this server', 503, 'MFA_UNAVAILABLE');
  if (!user?.email) throw new MfaError('This account has no email address for two-step login.', 400, 'MFA_EMAIL_MISSING');
  const adm = getAdmin();

  if (user.supabase_uid) {
    const { data, error } = await adm.getUserById(user.supabase_uid);
    if (!error && data?.user) return user.supabase_uid;
    // Stale link — fall through to lookup/create and relink.
  }

  let authUser = await findAuthUserByEmail(user.email);
  if (!authUser) {
    const created = await adm.createUser({
      email: user.email,
      email_confirm: true,
      // Never used for signing in; our password stays in public.users.
      password: `bb-${crypto.randomBytes(24).toString('hex')}`,
      user_metadata: { name: user.name || '', bb_user_id: user.id },
    });
    if (created.error) {
      // Race or already registered without a link — try the lookup once more.
      authUser = await findAuthUserByEmail(user.email);
      if (!authUser) throw new MfaError(created.error.message || 'Could not link the account for two-step login', 502, 'MFA_LINK_FAILED');
    } else {
      authUser = created.data?.user || null;
    }
  }
  if (!authUser?.id) throw new MfaError('Could not link the account for two-step login', 502, 'MFA_LINK_FAILED');

  await prisma.user.update({ where: { id: user.id }, data: { supabase_uid: authUser.id } });
  return authUser.id;
}

/**
 * Creates a fresh aal1 Supabase session for the email without sending anything:
 * admin generateLink returns a hashed magic-link token, verifyOtp exchanges it
 * for a session on a client of its own (verifyOtp keeps the session on the
 * client instance, so sharing one would race between concurrent logins).
 */
async function createAal1Session(email) {
  if (!isConfigured) throw new MfaError('Two-step login is not configured on this server', 503, 'MFA_UNAVAILABLE');
  const adm = getAdmin();
  const { data, error } = await adm.generateLink({ type: 'magiclink', email });
  if (error) throw new MfaError(error.message || 'Could not start two-step login', 502, 'MFA_SESSION_FAILED');
  const tokenHash = data?.properties?.hashed_token;
  if (!tokenHash) throw new MfaError('Could not start two-step login', 502, 'MFA_SESSION_FAILED');

  const client = createClient(SUPABASE_URL, PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { data: verified, error: verifyError } = await client.auth.verifyOtp({ type: 'magiclink', token_hash: tokenHash });
  const accessToken = verified?.session?.access_token;
  if (verifyError || !accessToken) {
    throw new MfaError(verifyError?.message || 'Could not start two-step login', 502, 'MFA_SESSION_FAILED');
  }
  return { accessToken, refreshToken: verified.session.refresh_token || null };
}

// GoTrue user-session REST call (enroll / challenge / verify) with the session
// JWT of the user being verified. Failures are normalised into MfaError.
async function userRequest(accessToken, method, path, body) {
  let res;
  try {
    res = await fetch(`${SUPABASE_URL}/auth/v1${path}`, {
      method,
      headers: {
        apikey: PUBLISHABLE_KEY,
        Authorization: `Bearer ${accessToken}`,
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch (err) {
    throw new MfaError('Could not reach the authentication service', 503, 'MFA_UNAVAILABLE');
  }
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = null; }
  if (!res.ok) {
    const message = data?.error_description || data?.msg || data?.message || data?.error || `Authentication service error (${res.status})`;
    throw new MfaError(message, res.status, data?.error_code || data?.code || null);
  }
  return data;
}

/** All factors attached to a Supabase Auth user (admin API). */
async function listUserFactors(authUserId) {
  const { data, error } = await getAdmin().mfa.listFactors({ userId: authUserId });
  if (error) throw new MfaError(error.message || 'Could not read authenticator settings', 502, 'MFA_LIST_FAILED');
  return data?.factors || [];
}

/** Removes one factor (works for both verified and unverified TOTP factors). */
async function deleteFactor(authUserId, factorId) {
  const { error } = await getAdmin().mfa.deleteFactor({ userId: authUserId, id: factorId });
  if (error) throw new MfaError(error.message || 'Could not remove the authenticator', 502, 'MFA_DELETE_FAILED');
  return true;
}

/** Start a TOTP enrollment; returns the QR data-URI and manual secret. */
async function enrollTotp(accessToken, friendlyName = 'Authenticator app') {
  const data = await userRequest(accessToken, 'POST', '/factors', {
    factor_type: 'totp',
    friendly_name: String(friendlyName || 'Authenticator app').trim().slice(0, 60) || 'Authenticator app',
    issuer: ISSUER,
  });
  const totp = data?.totp || {};
  if (!data?.id || !totp.secret) {
    throw new MfaError('Could not create the authenticator setup', 502, 'MFA_ENROLL_FAILED');
  }
  const svg = String(totp.qr_code || '');
  const qrCode = svg.startsWith('data:')
    ? svg
    : (svg ? `data:image/svg+xml;base64,${Buffer.from(svg, 'utf8').toString('base64')}` : null);
  return {
    factorId: data.id,
    friendlyName: data.friendly_name || friendlyName,
    secret: totp.secret,
    uri: totp.uri || null,
    qrCode,
  };
}

/** Create a verification challenge for a TOTP factor. */
async function createChallenge(accessToken, factorId) {
  const data = await userRequest(accessToken, 'POST', `/factors/${encodeURIComponent(factorId)}/challenge`, {});
  if (!data?.id) throw new MfaError('Could not start the verification challenge', 502, 'MFA_CHALLENGE_FAILED');
  return data; // { id, type, expires_at }
}

/** Verify a 6-digit code against a challenge; resolves with the aal2 session. */
async function verifyChallenge(accessToken, factorId, challengeId, code) {
  try {
    return await userRequest(accessToken, 'POST', `/factors/${encodeURIComponent(factorId)}/verify`, {
      challenge_id: challengeId,
      code,
    });
  } catch (err) {
    if (err instanceof MfaError) {
      const msg = String(err.message || '').toLowerCase();
      if (err.code === 'mfa_challenge_expired' || /expired/.test(msg)) {
        throw new MfaError('The verification code window expired. Request a new code and try again.', 400, 'MFA_CHALLENGE_EXPIRED');
      }
      if (err.status === 429) {
        throw new MfaError('Too many attempts. Please wait a minute and try again.', 429, 'MFA_RATE_LIMITED');
      }
      if (err.status === 400 || err.status === 422) {
        throw new MfaError('Invalid verification code. Check your authenticator app and try again.', 400, 'MFA_INVALID_CODE');
      }
    }
    throw err;
  }
}

/** Removes every TOTP factor of an app user (disable / owner reset). */
async function removeAllTotpFactors(user) {
  const authUserId = await ensureAuthUser(user);
  const factors = await listUserFactors(authUserId);
  for (const factor of factors) {
    if (factor.factor_type === 'totp') await deleteFactor(authUserId, factor.id);
  }
  return authUserId;
}

module.exports = {
  MfaError,
  isConfigured,
  roleRequiresMfa,
  ensureAuthUser,
  createAal1Session,
  listUserFactors,
  deleteFactor,
  enrollTotp,
  createChallenge,
  verifyChallenge,
  removeAllTotpFactors,
};
