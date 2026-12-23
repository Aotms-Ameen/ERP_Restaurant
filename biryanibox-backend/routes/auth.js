const express = require('express');
const router  = express.Router();
const crypto  = require('crypto');
const jwt     = require('jsonwebtoken');
const nodemailer = require('nodemailer');
const { Resend } = require('resend');
const prisma = require('../config/prisma');
const { protect } = require('../middleware/auth');
const {
  hashPassword,
  matchPassword,
  resolveNameFields,
  generateOtp,
  signToken,
} = require('../services/userService');
const { withId } = require('../utils/serialize');
const { notifyMany } = require('../utils/notify');
const supabaseMfa = require('../services/supabaseMfa');
const supabaseOtp = require('../services/supabaseOtp');
const { isLocked, recordFailure, clearFailures } = require('../utils/otpAttempts');
const loginAttempts = require('../utils/loginAttempts');

// Minimum password length for every password-setting endpoint (and mirrored in
// the frontend forms). 6 characters is trivially brute-forceable offline.
const PASSWORD_MIN_LENGTH = 8;

// ─── Roles ────────────────────────────────────────────────────────────────────
// Roles the rest of the API actually authorizes (see middleware/auth.js and the
// routes). Anything outside this list would get a dashboard it cannot load.
const SELF_SERVICE_ROLES = ['customer', 'waiter', 'chef', 'delivery'];
const PRIVILEGED_ROLES   = ['owner', 'manager'];

// Older clients/UIs used other names for the same job. They are mapped onto the
// canonical role so a signup can never land on a role no route authorizes.
const ROLE_ALIASES = { staff: 'waiter', captain: 'waiter', rider: 'delivery' };

// Escape hatch for demos/seeding where self-signup of privileged roles is wanted.
const privilegedSignupAllowed = () => process.env.ALLOW_PRIVILEGED_SIGNUP === 'true';

// ─── Helpers ──────────────────────────────────────────────────────────────────
const normalizeEmail = (value) => (typeof value === 'string' ? value.trim().toLowerCase() : '');
const isValidEmail   = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value || '');

// Password stored for signups that have not verified their OTP yet. It is
// random, so a pending account can never be signed into before verification.
const pendingPassword = () => `pending-${crypto.randomBytes(24).toString('hex')}`;

// Returns the role a self-signup may take, or null when a privileged role was
// requested and the escape hatch is off.
const resolveSignupRole = (role) => {
  const requested = ROLE_ALIASES[role] || role;
  if (PRIVILEGED_ROLES.includes(requested)) return privilegedSignupAllowed() ? requested : null;
  return SELF_SERVICE_ROLES.includes(requested) ? requested : 'customer';
};

// Self-signup is customer-only. Staff roles (waiter/chef/delivery) reach ERP
// modules, so they must be provisioned by an owner or manager instead of being
// claimable by anyone who knows the role name.
const selfSignupBlocked = (role) => role !== 'customer' && !privilegedSignupAllowed();

const escapeHtml = (value = '') =>
  String(value).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

const safeEqual = (a = '', b = '') => {
  const bufA = Buffer.from(String(a));
  const bufB = Buffer.from(String(b));
  return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
};

const isExpired = (date) => !date || new Date(date).getTime() < Date.now();

// A 6-digit code has no attempt budget of its own, so every verify route checks
// the per-email lock first and counts wrong guesses (audit A-02).
const otpLocked = (res, retryAfterSeconds) => res.status(429).json({
  success: false,
  code: 'OTP_TOO_MANY_ATTEMPTS',
  message: `Too many wrong codes. Please try again in ${Math.max(1, Math.ceil(retryAfterSeconds / 60))} minute(s) or request a new code.`,
});

const otpDenied = async (res, email) => {
  const result = await recordFailure(email);
  if (result.blocked) return otpLocked(res, result.retryAfterSeconds);
  return res.status(400).json({ success: false, message: 'Invalid OTP' });
};

// Per-account password lockout: stops distributed guessing that slips past the
// per-IP limiter.
const loginLocked = (res, retryAfterSeconds) => res.status(429).json({
  success: false,
  code: 'LOGIN_TOO_MANY_ATTEMPTS',
  message: `Too many failed sign-in attempts. Please try again in ${Math.max(1, Math.ceil(retryAfterSeconds / 60))} minute(s).`,
  retry_after: retryAfterSeconds,
});

const loginDenied = async (res, email) => {
  const result = await loginAttempts.recordFailure(email);
  if (result.blocked) return loginLocked(res, result.retryAfterSeconds);
  return res.status(401).json({ success: false, message: 'Invalid credentials' });
};

// Single shape for every endpoint that returns a session.
const authPayload = (user) => ({
  id:             user.id || user._id,
  name:           user.name,
  first_name:     user.first_name,
  last_name:      user.last_name,
  email:          user.email,
  phone:          user.phone,
  role:           user.role,
  loyalty_points: user.loyalty_points,
  total_spent:    user.total_spent,
  reward_coupons: user.reward_coupons,
  avatar_url:     user.avatar_url,
  mfa_enabled:    !!user.mfa_enabled,
});

// ─── Email delivery ───────────────────────────────────────────────────────────
// Two providers are supported: Resend (needs a verified sending domain) and
// Gmail SMTP (works for any recipient with an app password). Whichever is
// healthy delivers the message, so a Resend domain problem can never block OTPs.
let resendClient   = null;
let smtpTransport  = null;

const getResendClient = () => {
  if (!process.env.RESEND_API_KEY) return null;
  if (!resendClient) resendClient = new Resend(process.env.RESEND_API_KEY);
  return resendClient;
};

const getSmtpTransport = () => {
  if (!process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASS) return null;
  if (!smtpTransport) {
    smtpTransport = nodemailer.createTransport({
      host:   process.env.SMTP_HOST,
      port:   Number(process.env.SMTP_PORT || 587),
      secure: process.env.SMTP_SECURE === 'true',
      auth:   { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
      // Render's web services block outbound SMTP ports; without short deadlines
      // a blocked port hung the request until nodemailer's 2-minute default and
      // the browser gave up with a timeout error.
      connectionTimeout: 8000,
      greetingTimeout: 8000,
      socketTimeout: 12000,
    });
  }
  return smtpTransport;
};

// Every provider attempt gets a hard deadline so a hanging network call can
// never hold an OTP request open.
const EMAIL_PROVIDER_TIMEOUT_MS = Number(process.env.EMAIL_PROVIDER_TIMEOUT_MS || 10000);
const withEmailTimeout = (promise, label) => {
  let timer;
  return Promise.race([
    promise.finally(() => clearTimeout(timer)),
    new Promise((_, reject) => {
      timer = setTimeout(
        () => reject(new Error(`${label} timed out after ${EMAIL_PROVIDER_TIMEOUT_MS}ms`)),
        EMAIL_PROVIDER_TIMEOUT_MS,
      );
    }),
  ]);
};

// Resend reports API failures in the returned `error` field instead of throwing,
// so a plain try/catch would silently swallow "domain not verified" and similar.
const sendViaResend = async ({ to, subject, html }) => {
  const client = getResendClient();
  if (!client) return false;

  const { data, error } = await client.emails.send({
    from: process.env.RESEND_FROM || 'Biryani Box <no-reply@biriyani-box.com>',
    to,
    subject,
    html,
  });
  if (error) throw new Error(error.message || 'Resend rejected the request');

  console.log(`[Email] "${subject}" sent to ${to} via resend (${data?.id || 'no id'})`);
  return true;
};

// Gmail requires the From address to be the authenticated account or an alias.
const sendViaSmtp = async ({ to, subject, html }) => {
  const transport = getSmtpTransport();
  if (!transport) return false;

  const info = await transport.sendMail({
    from:    `"Biryani Box" <${process.env.SMTP_USER}>`,
    to,
    subject,
    html,
  });

  console.log(`[Email] "${subject}" sent to ${to} via smtp (${info.messageId})`);
  return true;
};

// Brevo (HTTPS API) — works on hosts that block SMTP ports. The sender address
// only needs single-sender verification (no domain DNS needed) on brevo.com.
const sendViaBrevo = async ({ to, subject, html }) => {
  if (!process.env.BREVO_API_KEY) return false;

  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      'api-key': process.env.BREVO_API_KEY,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      sender:      { name: 'Biryani Box', email: process.env.BREVO_SENDER || process.env.SMTP_USER || 'maheshchoudare21@gmail.com' },
      to:          [{ email: to }],
      subject,
      htmlContent: html,
    }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.message || `Brevo rejected the request (${res.status})`);

  console.log(`[Email] "${subject}" sent to ${to} via brevo (${body.messageId || 'no id'})`);
  return true;
};

const sendEmail = async ({ to, subject, html }) => {
  const failures = [];
  const attempts = [];

  if (getResendClient()) attempts.push(['resend', () => sendViaResend({ to, subject, html })]);
  if (process.env.BREVO_API_KEY) attempts.push(['brevo', () => sendViaBrevo({ to, subject, html })]);
  if (getSmtpTransport()) attempts.push(['smtp', () => sendViaSmtp({ to, subject, html })]);

  for (const [name, send] of attempts) {
    try {
      if (await withEmailTimeout(send(), name)) return { provider: name };
    } catch (err) {
      console.warn(`[Email] ${name} delivery failed: ${err.message}`);
      failures.push(`${name}: ${err.message}`);
    }
  }

  // Nothing is configured at all — keep local development usable.
  if (attempts.length === 0) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('No email provider is configured (set RESEND_API_KEY, BREVO_API_KEY or SMTP_HOST/SMTP_USER/SMTP_PASS)');
    }
    console.warn(`[Email] No provider configured — "${subject}" was not sent to ${to}`);
    return { provider: null, skipped: true };
  }

  throw new Error(failures.join(' | '));
};

// OTPs go through Supabase Auth first: the project's custom SMTP delivers the
// email and Supabase itself owns the code. The providers below only run as a
// fallback when Supabase is unconfigured or refuses the request, in which case
// the locally generated code stored on the user row is the one that verifies.
const sendOTPEmailViaSupabase = async (email, name) => {
  if (!supabaseOtp.isConfigured) return false;
  try {
    await withEmailTimeout(supabaseOtp.sendOtp({ email, name }), 'supabase');
    console.log(`[Email] OTP sent to ${email} via supabase`);
    return true;
  } catch (err) {
    console.warn(`[Email] supabase delivery failed: ${err.message}`);
    if (err.code === 'OTP_COOLDOWN') throw err;
    return false;
  }
};

// Answers the Supabase user id when Supabase accepts the code, or null when
// Supabase is not configured or rejected it (wrong, expired or offline) so the
// caller falls back to the locally stored code.
const verifySupabaseOtp = async (email, otp) => {
  if (!supabaseOtp.isConfigured) return null;
  try {
    return await withEmailTimeout(
      supabaseOtp.verifyOtp({ email, token: String(otp).trim() }),
      'supabase-verify',
    );
  } catch (err) {
    console.warn(`[Email] supabase OTP verification failed: ${err.message}`);
    return null;
  }
};

const sendOTPEmail = async (email, otp, name, subject = 'Your Biryani Box OTP Code') => {
  if (await sendOTPEmailViaSupabase(email, name)) return;

  const result = await sendEmail({
    to: email,
    subject,
    html: `
      <div style="font-family:sans-serif;max-width:480px;margin:auto;padding:32px;background:#111;color:#fff;border-radius:16px;">
        <h2 style="color:#f97316;">Biryani Box 🍛</h2>
        <p>Hi <strong>${escapeHtml(name || 'there')}</strong>,</p>
        <p>Your one-time verification code is:</p>
        <div style="font-size:40px;font-weight:900;letter-spacing:8px;color:#f97316;padding:20px 0;">${otp}</div>
        <p style="color:#888;font-size:12px;">This code expires in 10 minutes. Do not share it.</p>
      </div>
    `,
  });
  // Local development without an API key — surface the code in the server log.
  if (result.skipped) console.warn(`[Email] OTP for ${email}: ${otp}`);
};

// ─── POST /api/auth/send-otp ──────────────────────────────────────────────────
// Step 1 of registration: create/refresh a PENDING account and email an OTP.
router.post('/send-otp', async (req, res, next) => {
  try {
    const { email, name, first_name, last_name, mobile, phone, role } = req.body;

    const normalizedEmail = normalizeEmail(email);
    if (!normalizedEmail) return res.status(400).json({ success: false, message: 'Email required' });
    if (!isValidEmail(normalizedEmail)) {
      return res.status(400).json({ success: false, message: 'Enter a valid email address' });
    }

    const selectedRole = resolveSignupRole(role);
    if (!selectedRole) {
      return res.status(403).json({
        success: false,
        message: 'Owner and manager accounts can only be created by an existing owner.',
      });
    }
    if (selfSignupBlocked(selectedRole)) {
      return res.status(403).json({
        success: false,
        message: 'Staff accounts can only be created by an owner or manager.',
      });
    }

    const existing = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (existing && existing.is_verified) {
      return res.status(409).json({ success: false, message: 'Email already registered. Please sign in instead.' });
    }

    const fullName = (name || `${first_name || ''} ${last_name || ''}`.trim()) || existing?.name || 'Guest';

    const nameFields = resolveNameFields(
      {
        name: fullName,
        first_name: first_name ? String(first_name).trim() : undefined,
        last_name: last_name ? String(last_name).trim() : undefined,
      },
      existing || {},
    );

    const otp = generateOtp();
    const data = {
      name:          nameFields.name || fullName || 'Guest',
      first_name:    nameFields.first_name,
      last_name:     nameFields.last_name,
      phone:         mobile || phone || existing?.phone || null,
      role:          selectedRole,
      // Never keep a usable password until the address is verified.
      password_hash: await hashPassword(pendingPassword()),
      is_verified:   false,
      otp_code:      otp.otp_code,
      otp_expires:   otp.otp_expires,
    };

    if (existing) {
      await prisma.user.update({ where: { id: existing.id }, data });
    } else {
      await prisma.user.create({ data: { email: normalizedEmail, ...data } });
    }

    try {
      await sendOTPEmail(normalizedEmail, otp.otp_code, fullName);
    } catch (mailErr) {
      console.error('[Email] OTP delivery failed:', mailErr.message);
      if (mailErr.code === 'OTP_COOLDOWN') {
        return res.status(429).json({ success: false, message: mailErr.message });
      }
      return res.status(502).json({
        success: false,
        message: 'Could not send the verification email. Please try again in a moment.',
      });
    }

    await clearFailures(normalizedEmail);
    res.json({ success: true, message: 'OTP sent to your email' });
  } catch (err) { next(err); }
});

// ─── POST /api/auth/verify-otp ────────────────────────────────────────────────
// Step 2 of registration: check the OTP, set the real password, issue a session.
router.post('/verify-otp', async (req, res, next) => {
  try {
    const { email, otp, name, first_name, last_name, mobile, phone, password } = req.body;

    const normalizedEmail = normalizeEmail(email);
    if (!normalizedEmail || !otp) {
      return res.status(400).json({ success: false, message: 'Email and OTP required' });
    }
    if (!isValidEmail(normalizedEmail)) {
      return res.status(400).json({ success: false, message: 'Enter a valid email address' });
    }
    if (typeof password !== 'string' || password.length < PASSWORD_MIN_LENGTH) {
      return res.status(400).json({ success: false, message: `Password must be at least ${PASSWORD_MIN_LENGTH} characters` });
    }

    const lock = await isLocked(normalizedEmail);
    if (lock.blocked) return otpLocked(res, lock.retryAfterSeconds);

    const pending = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (!pending) return res.status(400).json({ success: false, message: 'Please request an OTP first' });
    if (pending.is_verified) {
      return res.status(409).json({ success: false, message: 'Email already registered. Please sign in instead.' });
    }
    if (!(await verifySupabaseOtp(normalizedEmail, otp))) {
      if (!pending.otp_code || !safeEqual(pending.otp_code, String(otp).trim())) {
        return await otpDenied(res, normalizedEmail);
      }
      if (isExpired(pending.otp_expires)) {
        return res.status(400).json({ success: false, message: 'OTP expired. Request a new one.' });
      }
    }
    await clearFailures(normalizedEmail);

    const fullName = (name || `${first_name || ''} ${last_name || ''}`.trim()) || pending.name;

    // The role is intentionally NOT read from this request — it was validated and
    // stored by /send-otp, so an OTP cannot be reused to escalate privileges.
    // Re-resolve it so rows pending from an older UI land on a usable role.
    let resolvedRole = resolveSignupRole(pending.role) || 'customer';
    if (selfSignupBlocked(resolvedRole)) resolvedRole = 'customer';
    const nameFields = resolveNameFields(
      {
        name: fullName,
        first_name: first_name ? String(first_name).trim() : undefined,
        last_name: last_name ? String(last_name).trim() : undefined,
      },
      pending,
    );

    const data = {
      role:          resolvedRole,
      name:          nameFields.name || fullName,
      first_name:    nameFields.first_name,
      last_name:     nameFields.last_name,
      password_hash: await hashPassword(password),
      is_verified:   true,
      otp_code:      null,
      otp_expires:   null,
    };
    if (mobile || phone) data.phone = mobile || phone;

    const user = await prisma.user.update({ where: { id: pending.id }, data });

    res.json({
      success: true,
      token:   signToken(user, req.body?.remember_me === true),
      user:    authPayload(user),
    });
  } catch (err) { next(err); }
});

// ─── POST /api/auth/register ──────────────────────────────────────────────────
// Direct signup without email verification (used by legacy clients).
router.post('/register', async (req, res, next) => {
  try {
    const { name, first_name, last_name, email, mobile, phone, role, password } = req.body;

    const fullName = name || `${first_name || ''} ${last_name || ''}`.trim();
    if (!fullName) return res.status(400).json({ success: false, message: 'Name required' });
    if (typeof password !== 'string' || password.length < PASSWORD_MIN_LENGTH) {
      return res.status(400).json({ success: false, message: `Password must be at least ${PASSWORD_MIN_LENGTH} characters` });
    }

    const normalizedEmail = normalizeEmail(email);
    if (!normalizedEmail) return res.status(400).json({ success: false, message: 'Email required' });
    if (!isValidEmail(normalizedEmail)) {
      return res.status(400).json({ success: false, message: 'Enter a valid email address' });
    }

    const selectedRole = resolveSignupRole(role);
    if (!selectedRole) {
      return res.status(403).json({
        success: false,
        message: 'Owner and manager accounts can only be created by an existing owner.',
      });
    }
    if (selfSignupBlocked(selectedRole)) {
      return res.status(403).json({
        success: false,
        message: 'Staff accounts can only be created by an owner or manager.',
      });
    }

    // Check every row, not just verified ones, so a pending signup isn't hit with
    // a duplicate-key 500 when it already owns this email.
    const existing = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (existing?.is_verified) {
      return res.status(409).json({ success: false, message: 'Email already registered' });
    }
    if (existing) {
      return res.status(409).json({
        success: false,
        message: 'This email is already pending verification. Use the OTP sent to it, or resend the OTP.',
      });
    }

    const nameFields = resolveNameFields({
      name:       fullName,
      first_name: first_name ? String(first_name).trim() : undefined,
      last_name:  last_name ? String(last_name).trim() : undefined,
    });

    const user = await prisma.user.create({
      data: {
        name:          nameFields.name || fullName,
        first_name:    nameFields.first_name,
        last_name:     nameFields.last_name,
        email:         normalizedEmail,
        phone:         mobile || phone || null,
        password_hash: await hashPassword(password),
        role:          selectedRole,
        is_verified:   true,
      },
    });

    res.status(201).json({
      success: true,
      token:   signToken(user),
      user:    authPayload(user),
    });
  } catch (err) { next(err); }
});

// Tells every active owner about a new account request (in-app bell + an email
// copy when a mail provider is configured). Never fails the request itself.
async function notifyOwnersOfAccountRequest(user) {
  try {
    const owners = await prisma.user.findMany({
      where: { role: 'owner', is_active: true },
      select: { id: true, email: true, name: true },
    });
    if (!owners.length) return;

    await notifyMany(owners.map((o) => ({
      user_id: o.id,
      type: 'account_request',
      title: '👤 New Account Request',
      message: `${user.name} (${user.email}) requested a new account from the sign-in portal. Open Staff Management to approve or reject it.`,
    })));

    const emailOwners = owners.filter((o) => o.email);
    if (!emailOwners.length) return;

    const html = `
      <div style="font-family:sans-serif;max-width:480px;margin:auto;padding:32px;background:#111;color:#fff;border-radius:16px;">
        <h2 style="color:#f97316;">Biryani Box 🍛</h2>
        <p>A new account requested access from the sign-in portal:</p>
        <table style="width:100%;font-size:14px;margin:16px 0;">
          <tr><td style="color:#888;padding:4px 0;">Name</td><td style="text-align:right;">${escapeHtml(user.name)}</td></tr>
          <tr><td style="color:#888;padding:4px 0;">Email</td><td style="text-align:right;">${escapeHtml(user.email)}</td></tr>
          <tr><td style="color:#888;padding:4px 0;">Requested</td><td style="text-align:right;">${new Date(user.created_at).toLocaleString('en-IN')}</td></tr>
        </table>
        <p style="color:#888;font-size:12px;">Approve or reject this request in the ERP dashboard → Staff Management → Account Requests. The account cannot sign in until approved.</p>
      </div>
    `;
    for (const owner of emailOwners) {
      try {
        await sendEmail({ to: owner.email, subject: 'New account request — Biryani Box', html });
      } catch (mailErr) {
        console.warn('[Auth] Owner email for account request failed:', mailErr.message);
      }
    }
  } catch (notifyErr) {
    console.error('[Auth] Account request notification failed:', notifyErr.message);
  }
}

// ─── POST /api/auth/register-request/send-otp ─────────────────────────────────
// Step 1 of "Create Account": checks the email is free, stores a PENDING
// signup row (is_verified=false, is_approved=false) and emails an OTP. The
// password is not needed yet and the owner is not notified until step 3.
router.post('/register-request/send-otp', async (req, res, next) => {
  try {
    const { name, email } = req.body || {};

    const fullName = String(name || '').trim();
    const normalizedEmail = normalizeEmail(email);
    if (!normalizedEmail) return res.status(400).json({ success: false, message: 'Email is required' });
    if (!isValidEmail(normalizedEmail)) {
      return res.status(400).json({ success: false, message: 'Enter a valid email address' });
    }

    const existing = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    // Only a pending (not yet owner-approved) request may be refreshed; any
    // approved account is rejected so a signup can never overwrite it. A
    // verified-but-unfinished signup re-verifies with a fresh OTP.
    if (existing && existing.is_approved !== false) {
      return res.status(409).json({
        success: false,
        message: 'Email already registered. Please sign in instead.',
      });
    }

    const otp = generateOtp();
    const data = {
      ...(fullName
        ? (() => {
            const n = resolveNameFields({ name: fullName });
            return { name: n.name || fullName, first_name: n.first_name, last_name: n.last_name };
          })()
        : {}),
      // Never keep a usable password until the account is created.
      password_hash: await hashPassword(pendingPassword()),
      role:          'customer',
      is_verified:   false,
      is_active:     true,
      // Access is only granted by the owner after the email is verified.
      is_approved:   false,
      otp_code:      otp.otp_code,
      otp_expires:   otp.otp_expires,
    };

    if (existing) {
      await prisma.user.update({ where: { id: existing.id }, data });
    } else {
      await prisma.user.create({ data: { email: normalizedEmail, name: fullName || 'Guest', ...data } });
    }

    try {
      await sendOTPEmail(normalizedEmail, otp.otp_code, fullName || existing?.name || 'there', 'Verify your email — Biryani Box');
    } catch (mailErr) {
      console.error('[Email] Signup OTP delivery failed:', mailErr.message);
      if (mailErr.code === 'OTP_COOLDOWN') {
        return res.status(429).json({ success: false, message: mailErr.message });
      }
      return res.status(502).json({
        success: false,
        message: 'Could not send the verification email. Please try again in a moment.',
      });
    }

    await clearFailures(normalizedEmail);
    res.json({ success: true, message: `OTP sent to ${normalizedEmail}` });
  } catch (err) {
    if (err?.code === 'P2002') {
      return res.status(409).json({ success: false, message: 'Email already registered. Please sign in instead.' });
    }
    next(err);
  }
});

// ─── POST /api/auth/register-request/verify-otp ───────────────────────────────
// Step 2 of "Create Account": checks the emailed OTP and marks the signup row's
// email verified. Still no session and no owner notification — the final
// /register-request call (step 3, with the password) does that.
router.post('/register-request/verify-otp', async (req, res, next) => {
  try {
    const { email, otp } = req.body || {};
    const normalizedEmail = normalizeEmail(email);
    if (!normalizedEmail || !otp) {
      return res.status(400).json({ success: false, message: 'Email and OTP required' });
    }

    const lock = await isLocked(normalizedEmail);
    if (lock.blocked) return otpLocked(res, lock.retryAfterSeconds);

    const pending = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (!pending || pending.is_approved !== false) {
      return res.status(400).json({ success: false, message: 'Please request an OTP first' });
    }
    if (pending.is_verified) {
      return res.status(400).json({ success: false, message: 'Invalid OTP' });
    }
    if (!(await verifySupabaseOtp(normalizedEmail, otp))) {
      if (!pending.otp_code || !safeEqual(pending.otp_code, String(otp).trim())) {
        return await otpDenied(res, normalizedEmail);
      }
      if (isExpired(pending.otp_expires)) {
        return res.status(400).json({ success: false, message: 'OTP expired. Request a new one.' });
      }
    }
    await clearFailures(normalizedEmail);

    await prisma.user.update({
      where: { id: pending.id },
      data: { is_verified: true, otp_code: null, otp_expires: null },
    });

    res.json({ success: true, message: 'Email verified successfully.' });
  } catch (err) { next(err); }
});

// ─── POST /api/auth/register-request ──────────────────────────────────────────
// Step 3 of "Create Account": email already verified via OTP. Sets the chosen
// password, keeps the account PENDING owner approval (no session is issued) and
// sends the details to the owner, who must grant access before sign-in.
router.post('/register-request', async (req, res, next) => {
  try {
    const { name, email, password, confirm_password, agreed_terms } = req.body || {};

    const fullName = String(name || '').trim();
    const normalizedEmail = normalizeEmail(email);
    if (!fullName) return res.status(400).json({ success: false, message: 'Name is required' });
    if (!normalizedEmail) return res.status(400).json({ success: false, message: 'Email is required' });
    if (!isValidEmail(normalizedEmail)) {
      return res.status(400).json({ success: false, message: 'Enter a valid email address' });
    }
    if (typeof password !== 'string' || password.length < PASSWORD_MIN_LENGTH) {
      return res.status(400).json({ success: false, message: `Password must be at least ${PASSWORD_MIN_LENGTH} characters` });
    }
    if (confirm_password !== undefined && password !== confirm_password) {
      return res.status(400).json({ success: false, message: 'Passwords do not match' });
    }
    if (agreed_terms !== true) {
      return res.status(400).json({ success: false, message: 'You must agree to the Terms & Conditions to create an account.' });
    }

    const existing = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (!existing || !existing.is_verified) {
      return res.status(400).json({
        success: false,
        message: 'Please verify your email with the OTP first.',
      });
    }
    if (existing.is_approved !== false) {
      return res.status(409).json({
        success: false,
        message: 'Email already registered. Please sign in instead.',
      });
    }

    const nameFields = resolveNameFields({ name: fullName });
    const user = await prisma.user.update({
      where: { id: existing.id },
      data: {
        name:          nameFields.name || fullName,
        first_name:    nameFields.first_name,
        last_name:     nameFields.last_name,
        password_hash: await hashPassword(password),
        role:          'customer',
        is_active:     true,
        // Access is only granted by the owner from the dashboard.
        is_approved:   false,
      },
    });

    await notifyOwnersOfAccountRequest(user);

    res.status(201).json({
      success: true,
      message: 'Account request submitted. The owner will review it and grant access — you can sign in once approved.',
    });
  } catch (err) {
    if (err?.code === 'P2002') {
      return res.status(409).json({ success: false, message: 'Email already registered. Please sign in instead.' });
    }
    next(err);
  }
});

// ─── Two-step login (authenticator app TOTP) ──────────────────────────────────
const MFA_LOGIN_TTL = '10m';
const MFA_SETUP_TTL = '15m';
const MFA_MAX_FAILURES = 5;
const MFA_LOCK_MS = 10 * 60 * 1000;

// Wrong-code counters per user id; keeps a 6-digit code from being brute-forced.
const mfaFailures = new Map();
const mfaFailureCount = (userId) => {
  const now = Date.now();
  for (const [k, v] of mfaFailures) if (now - v.first >= MFA_LOCK_MS) mfaFailures.delete(k);
  return mfaFailures.get(userId)?.count || 0;
};
const noteMfaFailure = (userId) => {
  const now = Date.now();
  const cur = mfaFailures.get(userId);
  const next = !cur || now - cur.first >= MFA_LOCK_MS
    ? { count: 1, first: now }
    : { count: cur.count + 1, first: cur.first };
  mfaFailures.set(userId, next);
  return next.count;
};
const clearMfaFailures = (userId) => mfaFailures.delete(userId);

const signMfaToken = (user, extra = {}) =>
  jwt.sign(
    { id: user.id, purpose: 'mfa_login', tv: user.token_version || 0, ...extra },
    process.env.JWT_SECRET,
    { expiresIn: MFA_LOGIN_TTL, jwtid: crypto.randomUUID() },
  );

const verifyPurposeJwt = (token, purpose) => {
  const decoded = jwt.verify(token, process.env.JWT_SECRET);
  if (decoded.purpose !== purpose) throw new Error('Invalid token purpose');
  return decoded;
};

const mfaUnavailable = () =>
  new supabaseMfa.MfaError('Two-step verification is temporarily unavailable. Please try again shortly.', 503, 'MFA_UNAVAILABLE');

// Starts a TOTP challenge for a user that already has an authenticator linked.
async function beginMfaChallenge(user, remember = false) {
  const authUserId = await supabaseMfa.ensureAuthUser(user);
  const factors = await supabaseMfa.listUserFactors(authUserId);
  const factor = factors.find((f) => f.factor_type === 'totp' && f.status === 'verified');
  if (!factor) return null;
  const session = await supabaseMfa.createAal1Session(user.email);
  const challenge = await supabaseMfa.createChallenge(session.accessToken, factor.id);
  return {
    success: true,
    mfa_required: true,
    mfa_token: signMfaToken(user, { factor_id: factor.id, challenge_id: challenge.id, remember_me: remember === true }),
    factor_id: factor.id,
    challenge_id: challenge.id,
  };
}

// After the password (or Google) is verified, decide whether the login must
// stop for a second step: verify an existing authenticator code, or force
// setup for roles listed in MFA_REQUIRED_ROLES. Returns null to log in now.
async function twoStepLoginGate(user, remember = false) {
  if (!supabaseMfa.isConfigured) {
    if (supabaseMfa.roleRequiresMfa(user.role)) throw mfaUnavailable();
    return null;
  }

  if (user.mfa_enabled) {
    try {
      const challenge = await beginMfaChallenge(user, remember);
      if (challenge) return challenge;
    } catch (err) {
      console.error('[MFA] could not start challenge:', err.message);
      throw mfaUnavailable();
    }
    // Flag says enabled but no verified factor exists in Supabase — repair it.
    await prisma.user.update({ where: { id: user.id }, data: { mfa_enabled: false } });
    user.mfa_enabled = false;
  }

  if (supabaseMfa.roleRequiresMfa(user.role)) {
    return {
      success: true,
      mfa_setup_required: true,
      setup_token: jwt.sign(
        { id: user.id, purpose: 'mfa_setup', tv: user.token_version || 0, remember_me: remember === true },
        process.env.JWT_SECRET,
        { expiresIn: MFA_SETUP_TTL, jwtid: crypto.randomUUID() },
      ),
      message: 'Set up two-step verification with an authenticator app to continue.',
    };
  }
  return null;
}

// Auth for the setup endpoints: accepts a full access token (enabling from
// profile) or the short-lived mfa_setup token issued by a paused login.
const mfaActorAuth = async (req, res, next) => {
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : null;
    if (!token) return res.status(401).json({ success: false, message: 'Not authorized' });
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const purpose = decoded.purpose || 'access';
    if (purpose !== 'access' && purpose !== 'mfa_setup') {
      return res.status(401).json({ success: false, message: 'Not authorized' });
    }
    const user = await prisma.user.findUnique({ where: { id: decoded.id } });
    if (!user) return res.status(401).json({ success: false, message: 'Not authorized' });
    if ((decoded.tv || 0) !== (user.token_version || 0)) {
      return res.status(401).json({ success: false, message: 'Token invalid or expired' });
    }
    if (!user.is_active) return res.status(403).json({ success: false, message: 'Account deactivated' });
    if (user.is_approved === false) return res.status(403).json({ success: false, message: 'Your account is awaiting owner approval.' });
    req.mfaUser = user;
    req.mfaTokenPurpose = purpose;
    req.mfaRemember = decoded.remember_me === true;
    next();
  } catch {
    return res.status(401).json({ success: false, message: 'Token invalid or expired' });
  }
};

const sendMfaError = (res, err) => {
  if (err instanceof supabaseMfa.MfaError) {
    return res.status(err.status || 400).json({ success: false, message: err.message, code: err.code || undefined });
  }
  console.error('[MFA] unexpected error:', err?.message || err);
  const fallback = mfaUnavailable();
  return res.status(503).json({ success: false, message: fallback.message, code: fallback.code });
};

// ─── POST /api/auth/mfa/verify ────────────────────────────────────────────────
// Second step of login: checks the 6-digit authenticator code against the
// challenge issued by /login and only then issues the normal session token.
router.post('/mfa/verify', async (req, res, next) => {
  try {
    const { mfa_token, code } = req.body || {};
    const cleanCode = String(code || '').replace(/\D/g, '');
    if (!mfa_token) {
      return res.status(400).json({ success: false, code: 'MFA_SESSION_EXPIRED', message: 'Verification session missing. Please sign in again.' });
    }
    if (cleanCode.length !== 6) {
      return res.status(400).json({ success: false, message: 'Enter the 6-digit code from your authenticator app.' });
    }

    let decoded;
    try {
      decoded = verifyPurposeJwt(mfa_token, 'mfa_login');
      if (!decoded.factor_id || !decoded.challenge_id) throw new Error('incomplete');
    } catch {
      return res.status(401).json({ success: false, code: 'MFA_SESSION_EXPIRED', message: 'Verification session expired. Please sign in again.' });
    }

    const user = await prisma.user.findUnique({ where: { id: decoded.id } });
    if (!user) return res.status(401).json({ success: false, message: 'Account not found' });
    if (!user.is_active) return res.status(403).json({ success: false, message: 'Account deactivated' });
    if (user.is_approved === false) return res.status(403).json({ success: false, message: 'Your account is awaiting owner approval.' });
    if (!user.email) return res.status(400).json({ success: false, message: 'This account has no email address for two-step login.' });

    if (mfaFailureCount(user.id) >= MFA_MAX_FAILURES) {
      return res.status(429).json({ success: false, code: 'MFA_TOO_MANY_ATTEMPTS', message: 'Too many wrong codes. Please wait a few minutes and sign in again.' });
    }

    try {
      const session = await supabaseMfa.createAal1Session(user.email);
      await supabaseMfa.verifyChallenge(session.accessToken, decoded.factor_id, decoded.challenge_id, cleanCode);
    } catch (err) {
      if (err instanceof supabaseMfa.MfaError && err.code === 'MFA_INVALID_CODE') {
        const failures = noteMfaFailure(user.id);
        if (failures >= MFA_MAX_FAILURES) {
          return res.status(429).json({ success: false, code: 'MFA_TOO_MANY_ATTEMPTS', message: 'Too many wrong codes. Please wait a few minutes and sign in again.' });
        }
        return res.status(400).json({ success: false, code: err.code, message: err.message, attempts_left: MFA_MAX_FAILURES - failures });
      }
      return sendMfaError(res, err);
    }

    clearMfaFailures(user.id);
    const rememberMe = decoded.remember_me === true || req.body?.remember_me === true;
    res.json({ success: true, token: signToken(user, rememberMe), user: authPayload(user) });
  } catch (err) { next(err); }
});

// ─── POST /api/auth/mfa/challenge ─────────────────────────────────────────────
// The authenticator challenge lapses after a few minutes. The sign-in screen
// swaps its expired session for a fresh challenge without asking the password
// again, as long as the short-lived mfa_token is still valid.
router.post('/mfa/challenge', async (req, res, next) => {
  try {
    const { mfa_token } = req.body || {};
    let decoded;
    try {
      decoded = verifyPurposeJwt(mfa_token, 'mfa_login');
      if (!decoded.factor_id) throw new Error('incomplete');
    } catch {
      return res.status(401).json({ success: false, code: 'MFA_SESSION_EXPIRED', message: 'Verification session expired. Please sign in again.' });
    }
    const user = await prisma.user.findUnique({ where: { id: decoded.id } });
    if (!user) return res.status(401).json({ success: false, message: 'Account not found' });
    if (!user.is_active) return res.status(403).json({ success: false, message: 'Account deactivated' });
    if (user.is_approved === false) return res.status(403).json({ success: false, message: 'Your account is awaiting owner approval.' });
    if (!user.email) return res.status(400).json({ success: false, message: 'This account has no email address for two-step login.' });

    try {
      const session = await supabaseMfa.createAal1Session(user.email);
      const challenge = await supabaseMfa.createChallenge(session.accessToken, decoded.factor_id);
      res.json({
        success: true,
        mfa_required: true,
        mfa_token: signMfaToken(user, { factor_id: decoded.factor_id, challenge_id: challenge.id, remember_me: decoded.remember_me === true }),
        factor_id: decoded.factor_id,
        challenge_id: challenge.id,
      });
    } catch (err) { return sendMfaError(res, err); }
  } catch (err) { next(err); }
});

// ─── POST /api/auth/mfa/setup ─────────────────────────────────────────────────
// Starts authenticator-app enrollment for the signed-in user, or for a login
// paused on the forced-setup step (Authorization: Bearer <setup_token>).
router.post('/mfa/setup', mfaActorAuth, async (req, res, next) => {
  try {
    if (!supabaseMfa.isConfigured) throw mfaUnavailable();
    const user = req.mfaUser;
    if (user.mfa_enabled) {
      return res.status(400).json({ success: false, code: 'MFA_ALREADY_ENABLED', message: 'Two-step login is already enabled on this account.' });
    }
    if (!user.email) return res.status(400).json({ success: false, message: 'This account has no email address for two-step login.' });

    const authUserId = await supabaseMfa.ensureAuthUser(user);
    const existing = await supabaseMfa.listUserFactors(authUserId);
    const verified = existing.find((f) => f.factor_type === 'totp' && f.status === 'verified');
    if (verified) {
      await prisma.user.update({ where: { id: user.id }, data: { mfa_enabled: true } });
      return res.status(409).json({ success: false, code: 'MFA_ALREADY_ENROLLED', message: 'An authenticator is already linked to this account. Sign in again and enter its code.' });
    }
    // Drop abandoned attempts so Supabase's limit on unverified factors never trips.
    for (const factor of existing) {
      if (factor.factor_type === 'totp' && factor.status === 'unverified') {
        try { await supabaseMfa.deleteFactor(authUserId, factor.id); } catch {}
      }
    }

    const session = await supabaseMfa.createAal1Session(user.email);
    const enrolled = await supabaseMfa.enrollTotp(session.accessToken, req.body?.device_name || 'Authenticator app');
    res.json({
      success: true,
      factor_id: enrolled.factorId,
      qr_code: enrolled.qrCode,
      secret: enrolled.secret,
      uri: enrolled.uri,
      issuer: 'Biryani Box',
      account: user.email,
    });
  } catch (err) { return sendMfaError(res, err); }
});

// ─── POST /api/auth/mfa/setup-verify ──────────────────────────────────────────
// Confirms enrollment with the first 6-digit code from the app, turns two-step
// login on, and returns a session (finishing a paused login or refreshing it).
router.post('/mfa/setup-verify', mfaActorAuth, async (req, res, next) => {
  try {
    if (!supabaseMfa.isConfigured) throw mfaUnavailable();
    const user = req.mfaUser;
    const factorId = String(req.body?.factor_id || '').trim();
    const cleanCode = String(req.body?.code || '').replace(/\D/g, '');
    if (!factorId) return res.status(400).json({ success: false, message: 'Restart the authenticator setup.' });
    if (cleanCode.length !== 6) return res.status(400).json({ success: false, message: 'Enter the 6-digit code shown in your authenticator app.' });

    const authUserId = await supabaseMfa.ensureAuthUser(user);
    const factors = await supabaseMfa.listUserFactors(authUserId);
    const factor = factors.find((f) => f.id === factorId && f.factor_type === 'totp');
    if (!factor) {
      return res.status(400).json({ success: false, code: 'MFA_FACTOR_NOT_FOUND', message: 'This setup expired. Please start again.' });
    }

    const session = await supabaseMfa.createAal1Session(user.email);
    const challenge = await supabaseMfa.createChallenge(session.accessToken, factorId);
    await supabaseMfa.verifyChallenge(session.accessToken, factorId, challenge.id, cleanCode);

    const updated = await prisma.user.update({ where: { id: user.id }, data: { mfa_enabled: true } });
    res.json({
      success: true,
      mfa_enabled: true,
      message: 'Two-step verification enabled.',
      token: signToken(updated, req.mfaRemember === true),
      user: authPayload(updated),
    });
  } catch (err) { return sendMfaError(res, err); }
});

// ─── GET /api/auth/mfa/status ─────────────────────────────────────────────────
router.get('/mfa/status', protect, async (req, res, next) => {
  try {
    const row = await prisma.user.findUnique({ where: { id: req.user.id }, select: { mfa_enabled: true, role: true } });
    if (!row) return res.status(404).json({ success: false, message: 'User not found' });
    res.json({
      success: true,
      enabled: !!row.mfa_enabled,
      required: supabaseMfa.roleRequiresMfa(row.role),
      available: supabaseMfa.isConfigured,
    });
  } catch (err) { next(err); }
});

// ─── POST /api/auth/mfa/disable ───────────────────────────────────────────────
router.post('/mfa/disable', protect, async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.user.id } });
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });
    if (user.password_hash) {
      const pw = req.body?.password;
      if (typeof pw !== 'string' || !pw) {
        return res.status(400).json({ success: false, message: 'Enter your current password to turn off two-step login.' });
      }
      const ok = await matchPassword(pw, user.password_hash);
      if (!ok) return res.status(401).json({ success: false, message: 'Current password is incorrect.' });
    }

    if (supabaseMfa.isConfigured && (user.supabase_uid || user.mfa_enabled)) {
      try {
        await supabaseMfa.removeAllTotpFactors(user);
      } catch (err) {
        console.error('[MFA] disable cleanup failed:', err.message);
        return sendMfaError(res, err);
      }
    }
    const updated = await prisma.user.update({
      where: { id: user.id },
      data: { mfa_enabled: false, token_version: { increment: 1 } },
    });
    const forced = supabaseMfa.roleRequiresMfa(user.role);
    res.json({
      success: true,
      mfa_enabled: false,
      // Driving the authenticator off revokes every existing session, so hand
      // the caller a fresh token for this one.
      token: signToken(updated),
      message: forced
        ? 'Two-step login turned off. Your role requires it, so you will be asked to set it up again at next sign-in.'
        : 'Two-step login turned off.',
    });
  } catch (err) { next(err); }
});

// ─── POST /api/auth/login ─────────────────────────────────────────────────────
router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = req.body;
    const rememberMe = req.body?.remember_me === true;

    const normalizedEmail = normalizeEmail(email);
    if (!normalizedEmail || !password) {
      return res.status(400).json({ success: false, message: 'Email and password required' });
    }

    const lock = await loginAttempts.isLocked(normalizedEmail);
    if (lock.blocked) return loginLocked(res, lock.retryAfterSeconds);

    const user = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (!user || !user.password_hash) {
      return await loginDenied(res, normalizedEmail);
    }

    // A malformed/garbage hash makes bcrypt throw — treat it as a failed login.
    const isMatch = await matchPassword(password, user.password_hash);
    if (!isMatch) return await loginDenied(res, normalizedEmail);
    await loginAttempts.clearFailures(normalizedEmail);

    // Accounts that never finished the OTP step used to keep the literal "TEMP"
    // as the password; that must never produce a session.
    if (!user.is_verified && password === 'TEMP') {
      return res.status(403).json({
        success: false,
        message: 'Please verify your email address to finish creating your account.',
      });
    }

    if (!user.is_active) return res.status(403).json({ success: false, message: 'Account deactivated' });
    if (!user.is_verified && user.is_approved === false) {
      return res.status(403).json({
        success: false,
        message: 'Please verify your email address with the OTP we sent to finish creating your account.',
      });
    }
    if (user.is_approved === false) {
      return res.status(403).json({ success: false, message: 'Your account is awaiting owner approval.' });
    }

    // Two-step login (authenticator app TOTP): pauses login until the code is
    // verified, or asks privileged roles to set up an authenticator first.
    const mfaGate = await twoStepLoginGate(user, rememberMe);
    if (mfaGate) return res.json(mfaGate);

    res.json({
      success: true,
      token:   signToken(user, rememberMe),
      user:    authPayload(user),
    });
  } catch (err) {
    if (err instanceof supabaseMfa.MfaError) return sendMfaError(res, err);
    next(err);
  }
});

// ─── POST /api/auth/google ────────────────────────────────────────────────────
// Google Identity Services hands the browser a signed ID token. Google validates
// that token for us at tokeninfo, so there is no local crypto and no new
// dependency. The verified email is the identity: an existing account is simply
// signed in, a new one is created as a customer.
router.post('/google', async (req, res, next) => {
  try {
    const { credential } = req.body;
    if (!credential) return res.status(400).json({ success: false, message: 'Google credential required' });

    const clientId = process.env.GOOGLE_CLIENT_ID;
    if (!clientId) {
      return res.status(503).json({ success: false, message: 'Google sign-in is not configured on this server' });
    }

    let profile;
    try {
      const tokenRes = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`);
      if (!tokenRes.ok) {
        return res.status(401).json({ success: false, message: 'Google sign-in failed. Please try again.' });
      }
      profile = await tokenRes.json();
    } catch (fetchErr) {
      console.error('[Google] token verification failed:', fetchErr.message);
      return res.status(502).json({ success: false, message: 'Could not reach Google. Please try again.' });
    }

    // tokeninfo already checks the signature and expiry, but a token minted for
    // another app would still be valid — the audience must be ours.
    if (profile.aud !== clientId) {
      return res.status(401).json({ success: false, message: 'Google token was issued for another app' });
    }
    if (String(profile.email_verified) !== 'true') {
      return res.status(401).json({ success: false, message: 'That Google account has no verified email' });
    }

    const normalizedEmail = normalizeEmail(profile.email);
    if (!normalizedEmail) {
      return res.status(400).json({ success: false, message: 'That Google account has no email address' });
    }

    let user = await prisma.user.findUnique({ where: { email: normalizedEmail } });

    if (!user) {
      const nameFields = resolveNameFields({
        name:       profile.name || normalizedEmail.split('@')[0],
        first_name: profile.given_name,
        last_name:  profile.family_name,
      });

      user = await prisma.user.create({
        data: {
          email:         normalizedEmail,
          name:          nameFields.name || normalizedEmail.split('@')[0],
          first_name:    nameFields.first_name,
          last_name:     nameFields.last_name,
          avatar_url:    profile.picture || null,
          role:          'customer',
          // Google already proved the address, so no OTP step is needed.
          is_verified:   true,
          // No password: Google stays the only way in until one is set.
          password_hash: null,
        },
      });
    }

    if (!user.is_active) return res.status(403).json({ success: false, message: 'Account deactivated' });
    if (user.is_approved === false) {
      return res.status(403).json({ success: false, message: 'Your account is awaiting owner approval.' });
    }

    // Same two-step gate as password login — Google proves the email, the
    // authenticator code still protects the account.
    const rememberMe = req.body?.remember_me === true;
    const mfaGate = await twoStepLoginGate(user, rememberMe);
    if (mfaGate) return res.json(mfaGate);

    res.json({
      success: true,
      token:   signToken(user, rememberMe),
      user:    authPayload(user),
    });
  } catch (err) {
    if (err instanceof supabaseMfa.MfaError) return sendMfaError(res, err);
    next(err);
  }
});

// ─── POST /api/auth/logout ────────────────────────────────────────────────────
// Bumps token_version so the token that just signed out — and any other device
// holding an older token — is rejected from here on.
router.post('/logout', protect, async (req, res, next) => {
  try {
    await prisma.user.update({
      where: { id: req.user.id },
      data: { token_version: { increment: 1 } },
    });
    res.json({ success: true, message: 'Logged out successfully' });
  } catch (err) { next(err); }
});

// ─── GET /api/auth/me ─────────────────────────────────────────────────────────
router.get('/me', protect, async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.user.id } });
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });
    // Mirrors `.select('-password_hash -reset_token -reset_expire -otp_code')`
    const { password_hash, reset_token, reset_expire, otp_code, supabase_uid, ...safe } = user;
    res.json({ success: true, data: withId(safe) });
  } catch (err) { next(err); }
});

// ─── POST /api/auth/refresh ───────────────────────────────────────────────────
router.post('/refresh', protect, (req, res) => {
  if (!req.user.is_active || req.user.is_approved === false) {
    return res.status(403).json({ success: false, message: 'Account is not allowed to sign in' });
  }
  res.json({ success: true, token: signToken(req.user) });
});

// ─── POST /api/auth/forgot-password ──────────────────────────────────────────
// Emails a reset link. The token is never returned in the response body.
router.post('/forgot-password', async (req, res, next) => {
  try {
    const normalizedEmail = normalizeEmail(req.body.email);
    if (!normalizedEmail) return res.status(400).json({ success: false, message: 'Email required' });

    const user = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    // Do not reveal whether an account exists for this address.
    if (!user) {
      return res.json({ success: true, message: 'If an account exists for that email, a password reset link has been sent.' });
    }

    const resetToken = crypto.randomBytes(20).toString('hex');
    await prisma.user.update({
      where: { id: user.id },
      data: {
        reset_token:  crypto.createHash('sha256').update(resetToken).digest('hex'),
        reset_expire: new Date(Date.now() + 10 * 60 * 1000),
      },
    });

    const clientUrl  = (process.env.CLIENT_URL || 'http://localhost:5173').split(',')[0].trim().replace(/\/+$/, '');
    const resetLink  = `${clientUrl}/reset-password?token=${resetToken}`;

    try {
      const result = await sendEmail({
        to: normalizedEmail,
        subject: 'Reset your Biryani Box password',
        html: `
          <div style="font-family:sans-serif;max-width:480px;margin:auto;padding:32px;background:#111;color:#fff;border-radius:16px;">
            <h2 style="color:#f97316;">Biryani Box 🍛</h2>
            <p>Hi <strong>${escapeHtml(user.name || 'there')}</strong>,</p>
            <p>We received a request to reset your password. This link expires in 10 minutes.</p>
            <p style="padding:20px 0;">
              <a href="${resetLink}" style="background:#f97316;color:#fff;padding:14px 24px;border-radius:12px;text-decoration:none;font-weight:700;">Reset password</a>
            </p>
            <p style="color:#888;font-size:12px;">If you didn't ask for this, you can safely ignore this email.</p>
          </div>
        `,
      });
      if (result.skipped && process.env.NODE_ENV !== 'production') {
        console.warn(`[Email] Password reset token for ${normalizedEmail}: ${resetToken}`);
      }
    } catch (mailErr) {
      console.error('[Email] Reset link delivery failed:', mailErr.message);
      return res.status(502).json({
        success: false,
        message: 'Could not send the reset email. Please try again in a moment.',
      });
    }

    res.json({ success: true, message: 'Password reset link sent to your email.' });
  } catch (err) { next(err); }
});

// ─── POST /api/auth/reset-password ───────────────────────────────────────────
router.post('/reset-password', async (req, res, next) => {
  try {
    const { token, password } = req.body;
    if (!token) return res.status(400).json({ success: false, message: 'Reset token required' });
    if (typeof password !== 'string' || password.length < PASSWORD_MIN_LENGTH) {
      return res.status(400).json({ success: false, message: `Password must be at least ${PASSWORD_MIN_LENGTH} characters` });
    }

    const hashed = crypto.createHash('sha256').update(String(token)).digest('hex');
    const user = await prisma.user.findFirst({
      where: {
        reset_token:  hashed,
        reset_expire: { gt: new Date() },
      },
    });
    if (!user) return res.status(400).json({ success: false, message: 'Invalid or expired token' });

    const updated = await prisma.user.update({
      where: { id: user.id },
      data: {
        password_hash: await hashPassword(password),
        is_verified:   true,
        reset_token:   null,
        reset_expire:  null,
        // Revoke sessions issued before this reset.
        token_version: { increment: 1 },
      },
    });

    res.json({ success: true, token: signToken(updated) });
  } catch (err) { next(err); }
});

// ─── POST /api/auth/forgot-password-otp ─────────────────────────────────────
router.post('/forgot-password-otp', async (req, res, next) => {
  try {
    const normalizedEmail = normalizeEmail(req.body.email);
    if (!normalizedEmail) return res.status(400).json({ success: false, message: 'Email required' });

    const user = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    // Same generic answer for unknown addresses so the endpoint cannot be used
    // to enumerate registered emails.
    if (!user) {
      return res.json({ success: true, message: 'If an account exists for that email, an OTP has been sent.' });
    }

    const otp = generateOtp();
    await prisma.user.update({
      where: { id: user.id },
      data: { otp_code: otp.otp_code, otp_expires: otp.otp_expires },
    });

    try {
      await sendOTPEmail(normalizedEmail, otp.otp_code, user.name, 'Reset Your Biryani Box Password');
    } catch (mailErr) {
      console.error('[Email] Reset OTP delivery failed:', mailErr.message);
      if (mailErr.code === 'OTP_COOLDOWN') {
        return res.status(429).json({ success: false, message: mailErr.message });
      }
      return res.status(502).json({
        success: false,
        message: 'Could not send the verification email. Please try again in a moment.',
      });
    }

    await clearFailures(normalizedEmail);
    res.json({ success: true, message: 'OTP sent to your email. Enter it to set a new password.' });
  } catch (err) { next(err); }
});

// ─── POST /api/auth/reset-password-otp ──────────────────────────────────────
router.post('/reset-password-otp', async (req, res, next) => {
  try {
    const { email, otp, new_password } = req.body;

    const normalizedEmail = normalizeEmail(email);
    if (!normalizedEmail || !otp || !new_password) {
      return res.status(400).json({ success: false, message: 'Email, OTP and new password are required' });
    }
    if (typeof new_password !== 'string' || new_password.length < PASSWORD_MIN_LENGTH) {
      return res.status(400).json({ success: false, message: `Password must be at least ${PASSWORD_MIN_LENGTH} characters` });
    }

    const lock = await isLocked(normalizedEmail);
    if (lock.blocked) return otpLocked(res, lock.retryAfterSeconds);

    const user = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (!user) return await otpDenied(res, normalizedEmail);
    if (!(await verifySupabaseOtp(normalizedEmail, otp))) {
      if (!user.otp_code || !safeEqual(user.otp_code, String(otp).trim())) {
        return await otpDenied(res, normalizedEmail);
      }
      if (isExpired(user.otp_expires)) {
        return res.status(400).json({ success: false, message: 'OTP expired. Request a new one.' });
      }
    }
    await clearFailures(normalizedEmail);

    // Proving control of the inbox also verifies the address and clears any
    // half-finished signup state.
    await prisma.user.update({
      where: { id: user.id },
      data: {
        password_hash: await hashPassword(new_password),
        is_verified:   true,
        otp_code:      null,
        otp_expires:   null,
        // Revoke sessions issued before this reset.
        token_version: { increment: 1 },
      },
    });

    res.json({ success: true, message: 'Password updated successfully.' });
  } catch (err) { next(err); }
});

module.exports = router;
