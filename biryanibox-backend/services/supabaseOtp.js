// Supabase Auth email OTPs.
//
// Supabase owns both halves of the OTP: GoTrue mints and stores the 6-digit
// code, and the project's custom SMTP delivers the email. The auth record is
// created confirmed up front so signInWithOtp always takes the "Magic Link"
// email template — that template in the Supabase dashboard must render
// {{ .Token }} for the code to appear in the message. Passwords never live in
// Supabase: ours stays in public.users, exactly like the MFA flow.
const crypto = require('crypto');
const { createClient } = require('@supabase/supabase-js');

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

let adminClient = null;
let publicClient = null;

const getAdmin = () => {
  if (!isConfigured) throw new Error('Supabase Auth is not configured on this server');
  if (!adminClient) {
    adminClient = createClient(SUPABASE_URL, SECRET_KEY, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
  }
  return adminClient.auth.admin;
};

const getPublicAuth = () => {
  if (!isConfigured) throw new Error('Supabase Auth is not configured on this server');
  if (!publicClient) {
    publicClient = createClient(SUPABASE_URL, PUBLISHABLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
  }
  return publicClient.auth;
};

// Creating the record up front keeps signInWithOtp on the "Magic Link"
// template and sidesteps projects where new-user signups are switched off. An
// address that is already registered is not an error.
async function ensureOtpUser(email, name) {
  const adm = getAdmin();
  const { error } = await adm.createUser({
    email,
    email_confirm: true,
    // Never used for signing in; only satisfies auth.users' password column.
    password: `bb-${crypto.randomBytes(24).toString('hex')}`,
    user_metadata: { name: name || '' },
  });
  if (!error) return;
  const alreadyExists =
    error.code === 'email_exists' ||
    error.error_code === 'email_exists' ||
    /already.*(registered|exists)|email_exists/i.test(error.message || '');
  if (!alreadyExists) throw new Error(error.message || 'Could not prepare the account for the OTP email');
}

/** Asks Supabase Auth to email a one-time code to this address. */
async function sendOtp({ email, name }) {
  await ensureOtpUser(email, name);
  const { error } = await getPublicAuth().signInWithOtp({
    email,
    options: { shouldCreateUser: true },
  });
  if (error) throw new Error(error.message || 'Supabase rejected the OTP request');
}

/**
 * Checks a one-time code with Supabase Auth. Resolves with the Supabase user
 * id on success; rejects when the code is wrong or has expired.
 */
async function verifyOtp({ email, token }) {
  const { data, error } = await getPublicAuth().verifyOtp({ email, token, type: 'email' });
  if (error || !data?.user) throw new Error(error?.message || 'Invalid OTP');
  return data.user.id;
}

module.exports = { isConfigured, sendOtp, verifyOtp };
