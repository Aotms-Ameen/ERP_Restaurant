const jwt = require('jsonwebtoken');
const prisma = require('../config/prisma');
const { publicUser } = require('../utils/serialize');
// Phase 6.3 Batch B: shift_logs moved to Postgres, so the check-in fallback
// below reads the same rows POST /api/shifts/checkin writes.

// Resolve the JWT subject against Postgres and shape it like the old Mongoose
// document: `publicUser` drops password_hash (replacing `.select('-password_hash')`)
// and adds the `_id` alias, so req.user._id keeps working across all routes.
const resolveUser = async (token) => {
  const decoded = jwt.verify(token, process.env.JWT_SECRET);
  // Sign-in intermediate tokens (purpose mfa_login / mfa_setup) must never
  // authenticate normal API calls. Access tokens predating the claim pass.
  if (decoded.purpose && decoded.purpose !== 'access') {
    throw new Error('Not an access token');
  }
  const user = await prisma.user.findUnique({ where: { id: decoded.id } });
  if (!user) return null;
  // Revocation check: logout, password resets and authenticator resets bump
  // token_version, so tokens minted before that no longer match. Tokens issued
  // before the claim existed carry no `tv` and count as version 0.
  if ((decoded.tv || 0) !== (user.token_version || 0)) {
    throw new Error('Token revoked');
  }
  // Deactivated accounts must lose access immediately, even with a valid JWT.
  if (!user.is_active) {
    throw new Error('Account deactivated');
  }
  // Accounts still awaiting owner approval must not reach protected APIs even
  // if they already hold a token. `undefined` counts as approved for legacy rows.
  if (user.is_approved === false) {
    throw new Error('Account pending approval');
  }
  return publicUser(user);
};

const extractToken = (req) => {
  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    return req.headers.authorization.split(' ')[1];
  }
  return undefined;
};

// ── protect: verify JWT ────────────────────────────────────────────────────
exports.protect = async (req, res, next) => {
  const token = extractToken(req);
  if (!token) return res.status(401).json({ success: false, message: 'Not authorized' });
  try {
    const user = await resolveUser(token);
    if (!user) return res.status(401).json({ success: false, message: 'User not found' });
    req.user = user;
    next();
  } catch (err) {
    return res.status(401).json({ success: false, message: 'Token invalid' });
  }
};

// ── optionalProtect: attach req.user when a valid token is sent ────────────
// Used by public endpoints that guests may call (e.g. table-QR ordering).
// A missing or invalid token is NOT an error — the request continues as a guest.
exports.optionalProtect = async (req, res, next) => {
  const token = extractToken(req);
  if (!token) return next();
  try {
    const user = await resolveUser(token);
    if (user) req.user = user;
  } catch (_) { /* invalid/expired token → treat as guest */ }
  next();
};

// ── authorize: role check ─────────────────────────────────────────────────
exports.authorize = (...roles) => (req, res, next) => {
  if (!roles.includes(req.user.role)) {
    return res.status(403).json({ success: false, message: `Role '${req.user.role}' is not authorized` });
  }
  next();
};

// ── requireCheckIn: staff (manager/waiter/chef/delivery) must be checked in
// Owner is EXEMPT from check-in.
const CHECK_IN_ROLES = ['manager', 'waiter', 'chef', 'delivery'];

exports.requireCheckIn = async (req, res, next) => {
  if (!req.user) return res.status(401).json({ success: false, message: 'Not authorized' });
  // Owner always has access — no check-in required
  if (req.user.role === 'owner') return next();
  // Customer has no check-in
  if (req.user.role === 'customer') return next();
  // Staff roles must be checked in
  if (!CHECK_IN_ROLES.includes(req.user.role)) return next();

  // Fast path: flag was written by POST /api/shifts/checkin
  if (req.user.is_checked_in) return next();

  // Fallback: an active shift row also proves the user is on duty. Covers
  // shifts opened before the flag was kept in sync — otherwise those users
  // would see "On Shift" in the UI yet get rejected by the API.
  try {
    const active = await prisma.shiftLog.findFirst({
      where: { user_id: req.user.id, status: 'active' },
      select: { id: true },
    });
    if (active) {
      await prisma.user.update({
        where: { id: req.user.id },
        data: { is_checked_in: true },
      }); // self-heal
      return next();
    }
  } catch (_) { /* fall through to the 403 below */ }

  return res.status(403).json({
    success: false,
    message: 'Please check in to start your shift before performing this action.',
    code: 'CHECK_IN_REQUIRED',
  });
};
