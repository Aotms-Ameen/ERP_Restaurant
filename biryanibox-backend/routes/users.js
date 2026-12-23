const express = require('express');
const router = express.Router();
const prisma = require('../config/prisma');
// Phase 6.3 Batch B: loyalty_transactions moved to Postgres.
const { protect, authorize } = require('../middleware/auth');
const { hashPassword, matchPassword, resolveNameFields, signToken } = require('../services/userService');
const { withId, withIds } = require('../utils/serialize');
const { notify } = require('../utils/notify');
const supabaseMfa = require('../services/supabaseMfa');

// All non-customer, non-owner staff roles a manager/owner can create
const SUPPORT_ROLES = ['servant', 'helper', 'cleaner', 'security'];
// 'delivery' added so manager can list, create, and delete riders
const MANAGER_ROLES = ['waiter', 'chef', 'delivery', ...SUPPORT_ROLES];
const OWNER_ROLES   = ['manager', ...MANAGER_ROLES];

// Helper: check if requester can manage target role
const canManage = (requesterRole, targetRole) => {
  if (requesterRole === 'owner')   return OWNER_ROLES.includes(targetRole);
  if (requesterRole === 'manager') return MANAGER_ROLES.includes(targetRole);
  return false;
};

// Prisma rejects unknown keys (Mongoose silently dropped them) and will not cast
// strings to Date/Int, so request bodies are whitelisted and coerced first.
// Minimum password length for every password-setting endpoint (mirrored in the
// frontend forms).
const PASSWORD_MIN_LENGTH = 8;
const passwordProblem = (value) => {
  if (typeof value !== 'string' || value.length < PASSWORD_MIN_LENGTH) {
    return `Password must be at least ${PASSWORD_MIN_LENGTH} characters`;
  }
  return null;
};
// Owners and managers may read other accounts; everyone else only their own.
const canReadUser = (actor, targetId) =>
  actor.id === targetId || ['owner', 'manager'].includes(actor.role);

const USER_WRITABLE_FIELDS = [
  'name', 'first_name', 'last_name', 'email', 'phone', 'avatar_url',
  'dob', 'gender', 'address', 'city', 'state', 'pincode',
  'emergency_contact_name', 'emergency_contact_phone', 'joining_date',
  'id_proof_type', 'id_proof_number', 'bank_account', 'ifsc_code', 'salary',
  'is_active', 'is_approved', 'disabled_reason', 'disabled_at',
  'loyalty_points', 'order_count', 'total_spent',
  'vehicle_type', 'driver_rating', 'delivery_count',
];

const DATE_FIELDS = ['dob', 'joining_date', 'disabled_at'];
const NUMBER_FIELDS = ['salary', 'loyalty_points', 'order_count', 'total_spent', 'driver_rating', 'delivery_count'];

const pickUserFields = (body = {}) => {
  const data = {};
  for (const field of USER_WRITABLE_FIELDS) {
    if (body[field] === undefined) continue;
    let value = body[field];

    if (DATE_FIELDS.includes(field)) {
      value = value === null || value === '' ? null : new Date(value);
      if (value instanceof Date && Number.isNaN(value.getTime())) continue;
    } else if (NUMBER_FIELDS.includes(field)) {
      if (value === null || value === '') continue;
      value = Number(value);
      if (Number.isNaN(value)) continue;
    }

    data[field] = value;
  }
  return data;
};

// Mirrors `.select('-password_hash -reset_token -reset_expire')`
const selectSafeUser = (user) => {
  if (!user) return user;
  const { password_hash, reset_token, reset_expire, otp_code, otp_expires, supabase_uid, ...safe } = user;
  return withId(safe);
};

// GET /api/users — waiter has read-only access for Riders Hub
router.get('/', protect, authorize('owner', 'manager', 'waiter'), async (req, res, next) => {
  try {
    const { role } = req.query;
    const where = {};
    if (role) where.role = role;
    // Manager: can only see roles they manage (no customers, no owners)
    if (req.user.role === 'manager') {
      where.role = { in: role ? [role].filter(r => MANAGER_ROLES.includes(r)) : MANAGER_ROLES };
    }
    // Waiter: read-only — can only see delivery riders for Riders Hub
    if (req.user.role === 'waiter') {
      where.role = 'delivery';
    }
    // Owner: can see everyone including customers — no filter override
    const users = await prisma.user.findMany({ where });
    const data = users.map(selectSafeUser);
    res.json({ success: true, count: data.length, data });
  } catch (err) { next(err); }
});

// GET /api/users/me — get own profile
router.get('/me', protect, async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.user.id } });
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });
    res.json({ success: true, data: selectSafeUser(user) });
  } catch (err) { next(err); }
});

// PATCH /api/users/me — update own profile (name, phone, avatar_url)
router.patch('/me', protect, async (req, res, next) => {
  try {
    const allowed = ['name', 'phone', 'avatar_url'];
    const updateData = {};
    allowed.forEach(field => { if (req.body[field] !== undefined) updateData[field] = req.body[field]; });

    const existing = await prisma.user.findUnique({ where: { id: req.user.id } });
    if (!existing) return res.status(404).json({ success: false, message: 'User not found' });

    const updated = await prisma.user.update({
      where: { id: req.user.id },
      data: updateData,
    });
    res.json({ success: true, data: selectSafeUser(updated) });
  } catch (err) { next(err); }
});

// PATCH /api/users/me/password — change own password
router.patch('/me/password', protect, async (req, res, next) => {
  try {
    const { current_password, new_password, currentPassword, newPassword } = req.body;
    const curPass = current_password || currentPassword;
    const newPass = new_password || newPassword;
    if (!curPass || !newPass) return res.status(400).json({ success: false, message: 'current_password and new_password are required' });
    const pwErr = passwordProblem(newPass);
    if (pwErr) return res.status(400).json({ success: false, message: pwErr });

    const user = await prisma.user.findUnique({ where: { id: req.user.id } });
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });

    const match = await matchPassword(curPass, user.password_hash);
    if (!match) return res.status(401).json({ success: false, message: 'Current password is incorrect' });

    // Changing the password revokes every other session; the fresh token in
    // the response keeps this device signed in.
    const updated = await prisma.user.update({
      where: { id: user.id },
      data: { password_hash: await hashPassword(newPass), token_version: { increment: 1 } },
    });
    res.json({ success: true, message: 'Password updated successfully', token: signToken(updated) });
  } catch (err) { next(err); }
});

// POST /api/users/me/device-token — register this phone for push alerts
router.post('/me/device-token', protect, async (req, res, next) => {
  try {
    const token = typeof req.body.token === 'string' ? req.body.token.trim() : '';
    if (!token) return res.status(400).json({ success: false, message: 'Device token required' });
    const platform = ['android', 'ios', 'web'].includes(req.body.platform) ? req.body.platform : 'android';
    const deviceInfo = req.body.device_info ? String(req.body.device_info).slice(0, 200) : null;

    // FCM tokens are unique per install: a phone that signs into another account
    // must move the token to that user rather than leave alerts on the old owner.
    const saved = await prisma.deviceToken.upsert({
      where: { token },
      update: { user_id: req.user.id, platform, device_info: deviceInfo },
      create: { user_id: req.user.id, token, platform, device_info: deviceInfo },
    });
    res.json({ success: true, data: withId(saved) });
  } catch (err) { next(err); }
});

// DELETE /api/users/me/device-token — clear this phone on logout (or every phone)
router.delete('/me/device-token', protect, async (req, res, next) => {
  try {
    const raw = req.body?.token !== undefined ? req.body.token : req.query.token;
    const token = typeof raw === 'string' ? raw.trim() : '';
    const where = { user_id: req.user.id, ...(token ? { token } : {}) };
    const result = await prisma.deviceToken.deleteMany({ where });
    res.json({ success: true, message: 'Device token removed', deleted: result.count });
  } catch (err) { next(err); }
});

// GET /api/users/pending — owner-only: accounts created from the sign-in
// portal's "Create Account" form, waiting for access approval.
router.get('/pending', protect, authorize('owner'), async (req, res, next) => {
  try {
    const users = await prisma.user.findMany({
      // Unverified signups are still waiting for their email OTP — not ready
      // for the owner to review yet.
      where: { is_approved: false, is_verified: true },
      orderBy: { created_at: 'desc' },
    });
    const data = users.map(selectSafeUser);
    res.json({ success: true, count: data.length, data });
  } catch (err) { next(err); }
});

// PATCH /api/users/:id/approval — owner grants or denies access to a pending account
router.patch('/:id/approval', protect, authorize('owner'), async (req, res, next) => {
  try {
    const target = await prisma.user.findUnique({ where: { id: req.params.id } });
    if (!target) return res.status(404).json({ success: false, message: 'User not found' });
    if (target.role === 'owner') {
      return res.status(400).json({ success: false, message: 'Owner accounts do not need approval' });
    }

    const approved = req.body.approved !== false;
    if (approved && !target.is_verified) {
      return res.status(400).json({ success: false, message: 'This account has not verified its email address yet.' });
    }
    if (!approved) {
      if (target.is_approved) {
        return res.status(400).json({ success: false, message: 'This account is already approved' });
      }
      await prisma.user.delete({ where: { id: target.id } });
      return res.json({ success: true, message: `Account request from ${target.name} rejected.` });
    }

    // The owner can also choose which role the new account gets when granting
    // access (defaults to the role requested at signup, i.e. customer).
    const APPROVABLE_ROLES = ['customer', 'manager', 'waiter', 'chef', 'delivery', 'servant', 'helper', 'cleaner', 'security'];
    const ROLE_ALIASES = { rider: 'delivery', staff: 'waiter', captain: 'waiter' };
    let role = target.role;
    if (req.body.role !== undefined && req.body.role !== null && req.body.role !== '') {
      const requested = String(req.body.role).trim().toLowerCase();
      role = ROLE_ALIASES[requested] || requested;
      if (!APPROVABLE_ROLES.includes(role)) {
        return res.status(400).json({ success: false, message: `Invalid role '${req.body.role}'` });
      }
    }

    const user = await prisma.user.update({
      where: { id: target.id },
      data: { is_approved: true, is_active: true, role },
    });

    // Let the applicant know access was granted (shows up in their notification
    // bell once they sign in).
    notify({
      user_id: user.id,
      type: 'account_approved',
      title: '✅ Account Approved',
      message: 'Your Biryani Box account has been approved by the owner. You can now sign in.',
    }).catch(() => {});

    res.json({ success: true, message: `${user.name}'s account approved.`, data: selectSafeUser(user) });
  } catch (err) { next(err); }
});

// GET /api/users/:id — self or staff (owner/manager); other users' rows carry
// personal and payroll data.
router.get('/:id', protect, async (req, res, next) => {
  try {
    if (!canReadUser(req.user, req.params.id)) {
      return res.status(403).json({ success: false, message: 'Not authorized to view this user' });
    }
    const user = await prisma.user.findUnique({ where: { id: req.params.id } });
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });
    res.json({ success: true, data: selectSafeUser(user) });
  } catch (err) { next(err); }
});

// POST /api/users — create staff with full details
router.post('/', protect, async (req, res, next) => {
  try {
    const { role, password, password_hash, ...rest } = req.body;
    if (!role) return res.status(400).json({ success: false, message: 'Role is required' });

    // Authorization check
    if (!canManage(req.user.role, role)) {
      return res.status(403).json({
        success: false,
        message: `Your role '${req.user.role}' cannot create users with role '${role}'`
      });
    }

    const rawPassword = password || password_hash;
    const pwErr = passwordProblem(rawPassword);
    if (pwErr) return res.status(400).json({ success: false, message: pwErr });
    const data = pickUserFields(rest);
    const nameFields = resolveNameFields(rest, {});

    const user = await prisma.user.create({
      data: {
        ...data,
        role,
        name:          data.name || nameFields.name || 'Staff',
        first_name:    data.first_name !== undefined ? data.first_name : nameFields.first_name,
        last_name:     data.last_name !== undefined ? data.last_name : nameFields.last_name,
        password_hash: await hashPassword(rawPassword),
      },
    });

    res.status(201).json({ success: true, data: selectSafeUser(user) });
  } catch (err) { next(err); }
});

// PUT /api/users/:id — update staff, including role change
router.put('/:id', protect, async (req, res, next) => {
  try {
    const target = await prisma.user.findUnique({ where: { id: req.params.id } });
    if (!target) return res.status(404).json({ success: false, message: 'User not found' });

    // password fields are handled by the dedicated password endpoints
    const { password_hash, password, role: newRole, ...updateBody } = req.body;

    // Check current role management permission
    if (!canManage(req.user.role, target.role)) {
      return res.status(403).json({ success: false, message: `Not authorized to update ${target.role}` });
    }

    const updateData = pickUserFields(updateBody);

    // If role is being changed, check permission for new role too
    if (newRole && newRole !== target.role) {
      if (!canManage(req.user.role, newRole)) {
        return res.status(403).json({ success: false, message: `Not authorized to assign role '${newRole}'` });
      }
      updateData.role = newRole;
    }

    const updated = await prisma.user.update({
      where: { id: target.id },
      data: updateData,
    });
    res.json({ success: true, data: selectSafeUser(updated) });
  } catch (err) { next(err); }
});

// PATCH /api/users/:id/status — temporarily enable/disable staff
router.patch('/:id/status', protect, authorize('owner', 'manager'), async (req, res, next) => {
  try {
    const target = await prisma.user.findUnique({ where: { id: req.params.id } });
    if (!target) return res.status(404).json({ success: false, message: 'User not found' });

    if (!canManage(req.user.role, target.role)) {
      return res.status(403).json({ success: false, message: `Not authorized to manage ${target.role}` });
    }

    const { is_active, disabled_reason } = req.body;
    const updateData = {
      is_active,
      disabled_reason: is_active ? '' : (disabled_reason || 'Temporarily disabled'),
      disabled_at: is_active ? null : new Date(),
      // Revoke existing sessions on deactivation so re-enabling the account
      // does not silently restore tokens issued before it was disabled.
      ...(is_active === false ? { token_version: { increment: 1 } } : {}),
    };

    const user = await prisma.user.update({
      where: { id: target.id },
      data: updateData,
    });
    res.json({ success: true, data: selectSafeUser(user) });
  } catch (err) { next(err); }
});

// PATCH /api/users/:id/password
router.patch('/:id/password', protect, async (req, res, next) => {
  try {
    const { currentPassword, newPassword, current_password, new_password } = req.body;
    const curPass = currentPassword || current_password;
    const newPass = newPassword || new_password;
    const pwErr = passwordProblem(newPass);
    if (pwErr) return res.status(400).json({ success: false, message: pwErr });

    // Only the owner may reset someone else's password; everyone else can only
    // change their own (with the current password checked below).
    if (req.user.id !== req.params.id && req.user.role !== 'owner') {
      return res.status(403).json({ success: false, message: 'Not authorized to change this password' });
    }

    const user = await prisma.user.findUnique({ where: { id: req.params.id } });
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });

    if (req.user.role !== 'owner') {
      const match = await matchPassword(curPass, user.password_hash);
      if (!match) return res.status(401).json({ success: false, message: 'Current password incorrect' });
    }

    const updated = await prisma.user.update({
      where: { id: user.id },
      data: { password_hash: await hashPassword(newPass), token_version: { increment: 1 } },
    });
    // Reset sessions for the target; when it is the caller's own password the
    // response carries a fresh token so this device stays signed in.
    const payload = { success: true, message: 'Password updated' };
    if (req.user.id === user.id) payload.token = signToken(updated);
    res.json(payload);
  } catch (err) { next(err); }
});

// POST /api/users/:id/mfa-reset — owner-only: remove a staff member's
// authenticator app so they can enroll a new device at next sign-in.
router.post('/:id/mfa-reset', protect, authorize('owner'), async (req, res, next) => {
  try {
    const target = await prisma.user.findUnique({ where: { id: req.params.id } });
    if (!target) return res.status(404).json({ success: false, message: 'User not found' });
    if (target.role === 'owner' && req.body?.confirm_owner !== true) {
      return res.status(400).json({ success: false, message: 'Ask the owner to reset their own authenticator from their profile instead.' });
    }
    if (!target.mfa_enabled) {
      // Flag already off — drop any stray factor left behind, but do not notify.
      if (supabaseMfa.isConfigured && target.supabase_uid) {
        try { await supabaseMfa.removeAllTotpFactors(target); } catch { /* best-effort cleanup */ }
      }
      return res.json({ success: true, already_reset: true, message: `${target.name} does not have two-step login enabled.` });
    }

    if (supabaseMfa.isConfigured) {
      try {
        await supabaseMfa.removeAllTotpFactors(target);
      } catch (err) {
        if (err instanceof supabaseMfa.MfaError) {
          return res.status(err.status || 502).json({ success: false, message: err.message, code: err.code });
        }
        throw err;
      }
    }

    const updated = await prisma.user.update({
      where: { id: target.id },
      data: { mfa_enabled: false, token_version: { increment: 1 } },
    });

    notify({
      user_id: target.id,
      type: 'account_security',
      title: '🔐 Two-step login reset',
      message: 'The owner reset your authenticator app. You will set up two-step login again at your next sign-in.',
    }).catch(() => {});

    res.json({
      success: true,
      message: `${target.name}'s authenticator app was reset.`,
      data: selectSafeUser(updated),
    });
  } catch (err) { next(err); }
});

// DELETE /api/users/:id
router.delete('/:id', protect, authorize('owner', 'manager'), async (req, res, next) => {
  try {
    const target = await prisma.user.findUnique({ where: { id: req.params.id } });
    if (!target) return res.status(404).json({ success: false, message: 'User not found' });
    if (target.role === 'owner') return res.status(400).json({ success: false, message: 'Cannot delete owner account' });
    if (!canManage(req.user.role, target.role)) {
      return res.status(403).json({ success: false, message: `Not authorized to delete ${target.role}` });
    }

    await prisma.user.delete({ where: { id: target.id } });
    res.json({ success: true, message: 'User deleted' });
  } catch (err) { next(err); }
});

// GET /api/users/:id/loyalty — self or staff only
router.get('/:id/loyalty', protect, async (req, res, next) => {
  try {
    if (!canReadUser(req.user, req.params.id)) {
      return res.status(403).json({ success: false, message: 'Not authorized to view this loyalty account' });
    }
    const user = await prisma.user.findUnique({
      where: { id: req.params.id },
      select: { id: true, loyalty_points: true, name: true },
    });
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });

    const transactions = withIds(await prisma.loyaltyTransaction.findMany({
      where: { user_id: req.params.id },
      orderBy: { created_at: 'desc' },
      take: 20,
    }));
    res.json({ success: true, data: { points: user.loyalty_points, transactions } });
  } catch (err) { next(err); }
});

// PATCH /api/users/:id/loyalty
router.patch('/:id/loyalty', protect, authorize('owner', 'manager'), async (req, res, next) => {
  try {
    const { points, description } = req.body;

    const existing = await prisma.user.findUnique({ where: { id: req.params.id } });
    if (!existing) return res.status(404).json({ success: false, message: 'User not found' });

    // Replaces Mongo's { $inc: { loyalty_points: points } }
    const user = await prisma.user.update({
      where: { id: existing.id },
      data: { loyalty_points: { increment: Number(points) || 0 } },
      select: { id: true, loyalty_points: true },
    });

    await prisma.loyaltyTransaction.create({ data: { user_id: req.params.id, type: 'adjust', points, description } });
    res.json({ success: true, data: withId(user) });
  } catch (err) { next(err); }
});

module.exports = router;
