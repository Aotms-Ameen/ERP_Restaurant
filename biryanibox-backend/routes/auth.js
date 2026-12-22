const express = require('express');
const router  = express.Router();
const crypto  = require('crypto');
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

const escapeHtml = (value = '') =>
  String(value).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

const safeEqual = (a = '', b = '') => {
  const bufA = Buffer.from(String(a));
  const bufB = Buffer.from(String(b));
  return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
};

const isExpired = (date) => !date || new Date(date).getTime() < Date.now();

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
    });
  }
  return smtpTransport;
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

const sendEmail = async ({ to, subject, html }) => {
  const failures = [];

  if (getResendClient()) {
    try {
      if (await sendViaResend({ to, subject, html })) return { provider: 'resend' };
    } catch (err) {
      failures.push(`resend: ${err.message}`);
    }
  }

  if (getSmtpTransport()) {
    try {
      if (await sendViaSmtp({ to, subject, html })) return { provider: 'smtp' };
    } catch (err) {
      failures.push(`smtp: ${err.message}`);
    }
  }

  // Nothing is configured at all — keep local development usable.
  if (failures.length === 0) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('No email provider is configured (set RESEND_API_KEY or SMTP_HOST/SMTP_USER/SMTP_PASS)');
    }
    console.warn(`[Email] No provider configured — "${subject}" was not sent to ${to}`);
    return { provider: null, skipped: true };
  }

  throw new Error(failures.join(' | '));
};

const sendOTPEmail = async (email, otp, name, subject = 'Your Biryani Box OTP Code') => {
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
      return res.status(502).json({
        success: false,
        message: 'Could not send the verification email. Please try again in a moment.',
      });
    }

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
    if (typeof password !== 'string' || password.length < 6) {
      return res.status(400).json({ success: false, message: 'Password must be at least 6 characters' });
    }

    const pending = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (!pending) return res.status(400).json({ success: false, message: 'Please request an OTP first' });
    if (pending.is_verified) {
      return res.status(409).json({ success: false, message: 'Email already registered. Please sign in instead.' });
    }
    if (!pending.otp_code || !safeEqual(pending.otp_code, String(otp).trim())) {
      return res.status(400).json({ success: false, message: 'Invalid OTP' });
    }
    if (isExpired(pending.otp_expires)) {
      return res.status(400).json({ success: false, message: 'OTP expired. Request a new one.' });
    }

    const fullName = (name || `${first_name || ''} ${last_name || ''}`.trim()) || pending.name;

    // The role is intentionally NOT read from this request — it was validated and
    // stored by /send-otp, so an OTP cannot be reused to escalate privileges.
    // Re-resolve it so rows pending from an older UI land on a usable role.
    const resolvedRole = resolveSignupRole(pending.role) || 'customer';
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
      token:   signToken(user),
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
    if (typeof password !== 'string' || password.length < 6) {
      return res.status(400).json({ success: false, message: 'Password must be at least 6 characters' });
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

// ─── POST /api/auth/register-request ──────────────────────────────────────────
// "Create Account" on the sign-in portal. Stores a PENDING account (no session
// is issued) and sends the details to the owner, who must grant access before
// the account can sign in (login checks is_approved).
router.post('/register-request', async (req, res, next) => {
  try {
    const { name, email, password, confirm_password } = req.body;

    const fullName = String(name || '').trim();
    const normalizedEmail = normalizeEmail(email);
    if (!fullName) return res.status(400).json({ success: false, message: 'Name is required' });
    if (!normalizedEmail) return res.status(400).json({ success: false, message: 'Email is required' });
    if (!isValidEmail(normalizedEmail)) {
      return res.status(400).json({ success: false, message: 'Enter a valid email address' });
    }
    if (typeof password !== 'string' || password.length < 6) {
      return res.status(400).json({ success: false, message: 'Password must be at least 6 characters' });
    }
    if (confirm_password !== undefined && password !== confirm_password) {
      return res.status(400).json({ success: false, message: 'Passwords do not match' });
    }

    const existing = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (existing) {
      return res.status(409).json({
        success: false,
        message: existing.is_approved === false
          ? 'An account request for this email is already awaiting owner approval.'
          : 'Email already registered. Please sign in instead.',
      });
    }

    const nameFields = resolveNameFields({ name: fullName });
    const user = await prisma.user.create({
      data: {
        name:          nameFields.name || fullName,
        first_name:    nameFields.first_name,
        last_name:     nameFields.last_name,
        email:         normalizedEmail,
        password_hash: await hashPassword(password),
        role:          'customer',
        is_verified:   true,
        is_active:     true,
        // Access is only granted by the owner from the dashboard.
        is_approved:   false,
      },
    });

    // Send the new account's details to every active owner (in-app bell) and
    // try an email copy when a mail provider is configured. Neither may fail
    // the signup itself.
    try {
      const owners = await prisma.user.findMany({
        where: { role: 'owner', is_active: true },
        select: { id: true, email: true, name: true },
      });
      if (owners.length) {
        await notifyMany(owners.map((o) => ({
          user_id: o.id,
          type: 'account_request',
          title: '👤 New Account Request',
          message: `${user.name} (${user.email}) requested a new account from the sign-in portal. Open Staff Management to approve or reject it.`,
        })));

        const emailOwners = owners.filter((o) => o.email);
        if (emailOwners.length) {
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
        }
      }
    } catch (notifyErr) {
      console.error('[Auth] Account request notification failed:', notifyErr.message);
    }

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

// ─── POST /api/auth/login ─────────────────────────────────────────────────────
router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = req.body;

    const normalizedEmail = normalizeEmail(email);
    if (!normalizedEmail || !password) {
      return res.status(400).json({ success: false, message: 'Email and password required' });
    }

    const user = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (!user || !user.password_hash) {
      return res.status(401).json({ success: false, message: 'Invalid credentials' });
    }

    // A malformed/garbage hash makes bcrypt throw — treat it as a failed login.
    const isMatch = await matchPassword(password, user.password_hash);
    if (!isMatch) return res.status(401).json({ success: false, message: 'Invalid credentials' });

    // Accounts that never finished the OTP step used to keep the literal "TEMP"
    // as the password; that must never produce a session.
    if (!user.is_verified && password === 'TEMP') {
      return res.status(403).json({
        success: false,
        message: 'Please verify your email address to finish creating your account.',
      });
    }

    if (!user.is_active) return res.status(403).json({ success: false, message: 'Account deactivated' });
    if (user.is_approved === false) {
      return res.status(403).json({ success: false, message: 'Your account is awaiting owner approval.' });
    }

    res.json({
      success: true,
      token:   signToken(user),
      user:    authPayload(user),
    });
  } catch (err) { next(err); }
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

    res.json({
      success: true,
      token:   signToken(user),
      user:    authPayload(user),
    });
  } catch (err) { next(err); }
});

// ─── POST /api/auth/logout ────────────────────────────────────────────────────
router.post('/logout', protect, (req, res) => {
  res.json({ success: true, message: 'Logged out successfully' });
});

// ─── GET /api/auth/me ─────────────────────────────────────────────────────────
router.get('/me', protect, async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.user.id } });
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });
    // Mirrors `.select('-password_hash -reset_token -reset_expire -otp_code')`
    const { password_hash, reset_token, reset_expire, otp_code, ...safe } = user;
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
    if (!user) return res.status(404).json({ success: false, message: 'No user with that email' });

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
      if (result.skipped) console.warn(`[Email] Password reset token for ${normalizedEmail}: ${resetToken}`);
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
    if (typeof password !== 'string' || password.length < 6) {
      return res.status(400).json({ success: false, message: 'Password must be at least 6 characters' });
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
    if (!user) return res.status(404).json({ success: false, message: 'No account found with that email' });

    const otp = generateOtp();
    await prisma.user.update({
      where: { id: user.id },
      data: { otp_code: otp.otp_code, otp_expires: otp.otp_expires },
    });

    try {
      await sendOTPEmail(normalizedEmail, otp.otp_code, user.name, 'Reset Your Biryani Box Password');
    } catch (mailErr) {
      console.error('[Email] Reset OTP delivery failed:', mailErr.message);
      return res.status(502).json({
        success: false,
        message: 'Could not send the verification email. Please try again in a moment.',
      });
    }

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
    if (typeof new_password !== 'string' || new_password.length < 6) {
      return res.status(400).json({ success: false, message: 'Password must be at least 6 characters' });
    }

    const user = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (!user) return res.status(404).json({ success: false, message: 'No account found with that email' });
    if (!user.otp_code || !safeEqual(user.otp_code, String(otp).trim())) {
      return res.status(400).json({ success: false, message: 'Invalid OTP' });
    }
    if (isExpired(user.otp_expires)) {
      return res.status(400).json({ success: false, message: 'OTP expired. Request a new one.' });
    }

    // Proving control of the inbox also verifies the address and clears any
    // half-finished signup state.
    await prisma.user.update({
      where: { id: user.id },
      data: {
        password_hash: await hashPassword(new_password),
        is_verified:   true,
        otp_code:      null,
        otp_expires:   null,
      },
    });

    res.json({ success: true, message: 'Password updated successfully.' });
  } catch (err) { next(err); }
});

module.exports = router;
