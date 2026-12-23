// User-domain helpers.
//
// Mongoose defined these as schema methods + a pre('save') hook on the User
// model. Prisma has no hooks, so the same behaviour is made explicit here and
// called from the routes.

const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');

const SALT_ROUNDS = 10;

/** Hash a plaintext password (mirrors the pre-save hook). */
async function hashPassword(plain) {
  const salt = await bcrypt.genSalt(SALT_ROUNDS);
  return bcrypt.hash(plain, salt);
}

/**
 * Compare a plaintext password against a stored hash.
 * A malformed hash makes bcrypt throw; a bad hash must read as "wrong password",
 * never as a 500 (matches the previous `user.matchPassword()` behaviour).
 */
async function matchPassword(plain, hash) {
  if (!hash) return false;
  try {
    return await bcrypt.compare(plain, hash);
  } catch {
    return false;
  }
}

/**
 * Mirrors the User pre-save hook:
 *  - build `name` from first/last when name is absent
 *  - derive first/last from `name` when they are absent
 * Fields that are explicitly supplied are never overwritten.
 */
function resolveNameFields({ name, first_name, last_name } = {}, existing = {}) {
  let outName = name !== undefined ? String(name).trim() : existing.name;
  let outFirst = first_name !== undefined ? String(first_name).trim() : existing.first_name;
  let outLast = last_name !== undefined ? String(last_name).trim() : existing.last_name;

  if (!outName && (outFirst || outLast)) {
    outName = `${outFirst || ''} ${outLast || ''}`.trim();
  }

  if (outName && !outFirst) {
    outFirst = outName.split(' ')[0] || undefined;
  }
  if (outName && !outLast) {
    outLast = outName.trim().split(' ').slice(1).join(' ') || undefined;
  }

  return {
    name: outName || undefined,
    first_name: outFirst || null,
    last_name: outLast || null,
  };
}

/** 6-digit OTP valid for 10 minutes (mirrors `user.generateOTP()`). */
function generateOtp() {
  return {
    // crypto.randomInt, not Math.random: a PRNG output is recoverable from a
    // short sequence and would make reset codes predictable (audit A-04).
    otp_code: String(crypto.randomInt(100000, 1000000)),
    otp_expires: new Date(Date.now() + 10 * 60 * 1000),
  };
}

/** How long a "Keep me signed in" session stays valid. */
const REMEMBER_ME_EXPIRE = '30d';

/**
 * JWT payload key stays `id` so existing tokens and decoded shapes are unchanged.
 * `remember` extends the session to 30 days for the "Keep me signed in" option.
 */
function signToken(user, remember = false) {
  return jwt.sign(
    // purpose marks this as a real access token so the short-lived two-step
    // tokens (mfa_login / mfa_setup) can never pass protect. `tv` carries the
    // user's token_version so logout / password changes revoke older tokens.
    { id: user.id || user._id, role: user.role, purpose: 'access', tv: user.token_version || 0 },
    process.env.JWT_SECRET,
    { expiresIn: remember ? REMEMBER_ME_EXPIRE : (process.env.JWT_EXPIRE || '7d') },
  );
}

module.exports = {
  hashPassword,
  matchPassword,
  resolveNameFields,
  generateOtp,
  signToken,
};
