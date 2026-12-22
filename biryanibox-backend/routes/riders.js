const express = require('express');
const crypto  = require('crypto');
const multer  = require('multer');
const router  = express.Router();
const prisma  = require('../config/prisma');
const { protect, authorize } = require('../middleware/auth');
const { hashPassword, resolveNameFields } = require('../services/userService');
const { withId } = require('../utils/serialize');
const { notifyMany } = require('../utils/notify');
const {
  supabase,
  isConfigured: storageReady,
  RIDER_DOCUMENT_BUCKET,
  ensureRiderDocumentBucket,
} = require('../config/supabase');

// Rider KYC uploads arrive as multipart/form-data during signup (before the
// account can sign in, so the route is public). Buffer in memory with a 5 MB
// cap and hand the bytes straight to Supabase Storage — nothing touches disk.
const DOC_TYPES = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
};
const DOC_KINDS = ['profile', 'licence', 'id', 'rc', 'document'];

const uploadDoc = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) => {
    if (!DOC_TYPES[file.mimetype]) {
      return cb(new Error('Unsupported file type. Use JPG, PNG, WebP or PDF.'));
    }
    return cb(null, true);
  },
});

// ─── Helpers ──────────────────────────────────────────────────────────────────
const normalizeEmail = (value) => (typeof value === 'string' ? value.trim().toLowerCase() : '');
const isValidEmail   = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value || '');
const clean          = (value) => (typeof value === 'string' ? value.trim() : '');

// Indian mobile number → 10 digits, dropping the +91 / 0 prefix people type.
const normalizePhone = (raw) => {
  const digits = String(raw || '').replace(/\D/g, '');
  let local = digits;
  if (local.length === 12 && local.startsWith('91')) local = local.slice(2);
  else if (local.length === 11 && local.startsWith('0')) local = local.slice(1);
  return /^[6-9]\d{9}$/.test(local) ? local : null;
};

const isValidUrl = (value) => /^https?:\/\/\S+$/i.test(value || '');
const IFSC_RE   = /^[A-Z]{4}0[A-Z0-9]{6}$/i;
const PINCODE_RE = /^[1-9]\d{5}$/;

// Returns a Date, null for an empty value, or undefined for garbage so the
// caller can answer 400 instead of letting Prisma throw.
const parseDate = (value) => {
  if (value === undefined || value === null || value === '') return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
};

// Drops password_hash and the OTP columns from a user row.
const safeRider = (user) => {
  const { password_hash, otp_code, otp_expires, ...rest } = user || {};
  return rest;
};

// ─── POST /api/riders/register ────────────────────────────────────────────────
// Public rider signup (multi-step form in the mobile app). The account is
// created as role 'delivery' with is_approved=false and a pending rider_profiles
// row: the owner reviews the documents in the ERP, then flips approval on
// (login stays blocked with "awaiting owner approval" until they do).
router.post('/register', async (req, res, next) => {
  try {
    const body = req.body || {};

    const fullName = clean(body.name || body.full_name);
    const email = normalizeEmail(body.email);
    const phoneRaw = clean(body.phone || body.mobile);
    const password = body.password;

    const vehicleType = clean(body.vehicle_type);
    const vehicleReg = clean(body.vehicle_registration_number || body.vehicle_number).toUpperCase();
    const licenceNumber = clean(body.licence_number).toUpperCase();

    // ── Required fields ────────────────────────────────────────────────────
    if (!fullName) return res.status(400).json({ success: false, message: 'Full name is required' });
    if (!email) return res.status(400).json({ success: false, message: 'Email is required' });
    if (!isValidEmail(email)) return res.status(400).json({ success: false, message: 'Enter a valid email address' });
    if (!phoneRaw) return res.status(400).json({ success: false, message: 'Mobile number is required' });
    const phone = normalizePhone(phoneRaw);
    if (!phone) return res.status(400).json({ success: false, message: 'Enter a valid 10-digit Indian mobile number' });
    if (typeof password !== 'string' || password.length < 6) {
      return res.status(400).json({ success: false, message: 'Password must be at least 6 characters' });
    }
    if (!vehicleType) return res.status(400).json({ success: false, message: 'Vehicle type is required' });
    if (!vehicleReg) return res.status(400).json({ success: false, message: 'Vehicle registration number is required' });
    if (!licenceNumber) return res.status(400).json({ success: false, message: 'Driving licence number is required' });

    // ── Optional fields, validated only when supplied ──────────────────────
    const dob = parseDate(body.dob);
    if (dob === undefined) return res.status(400).json({ success: false, message: 'Date of birth is not a valid date' });

    const licenceExpiry = parseDate(body.licence_expiry);
    if (licenceExpiry === undefined) {
      return res.status(400).json({ success: false, message: 'Licence expiry is not a valid date' });
    }
    if (licenceExpiry && licenceExpiry.getTime() < Date.now()) {
      return res.status(400).json({ success: false, message: 'Driving licence has expired' });
    }

    const pincode = clean(body.pincode);
    if (pincode && !PINCODE_RE.test(pincode)) {
      return res.status(400).json({ success: false, message: 'Enter a valid 6-digit pincode' });
    }

    const ifsc = clean(body.ifsc_code).toUpperCase();
    if (ifsc && !IFSC_RE.test(ifsc)) {
      return res.status(400).json({ success: false, message: 'Enter a valid IFSC code' });
    }

    const urlFields = [
      'profile_photo_url', 'licence_document_url', 'id_document_url', 'rc_document_url',
    ];
    for (const field of urlFields) {
      const value = clean(body[field]);
      if (value && !isValidUrl(value)) {
        return res.status(400).json({ success: false, message: `${field.replace(/_url$/, '').replace(/_/g, ' ')} must be a valid URL` });
      }
    }

    // Phone normalisation drops the country code, so two spellings of the same
    // number must not bypass the duplicate check.
    const [existingEmail, existingPhone] = await Promise.all([
      prisma.user.findUnique({ where: { email } }),
      prisma.user.findFirst({ where: { phone: { in: [phone, `+91${phone}`, `91${phone}`] } }, select: { id: true } }),
    ]);
    if (existingEmail) {
      return res.status(409).json({ success: false, message: 'Email already registered. Please sign in instead.' });
    }
    if (existingPhone) {
      return res.status(409).json({ success: false, message: 'Mobile number already registered. Please sign in instead.' });
    }

    const nameFields = resolveNameFields({ name: fullName });

    const user = await prisma.user.create({
      data: {
        name: nameFields.name || fullName,
        first_name: nameFields.first_name,
        last_name: nameFields.last_name,
        email,
        phone,
        password_hash: await hashPassword(password),
        role: 'delivery',
        vehicle_type: vehicleType,
        avatar_url: clean(body.profile_photo_url) || null,
        dob,
        gender: clean(body.gender) || null,
        address: clean(body.address) || null,
        city: clean(body.city) || null,
        state: clean(body.state) || null,
        pincode: pincode || null,
        emergency_contact_name: clean(body.emergency_contact_name) || null,
        emergency_contact_phone: normalizePhone(body.emergency_contact_phone) || clean(body.emergency_contact_phone) || null,
        bank_account: clean(body.bank_account || body.account_number) || null,
        ifsc_code: ifsc || null,
        is_verified: true,
        is_active: true,
        // Riders cannot sign in until the owner approves the application.
        is_approved: false,
        riderProfile: {
          create: {
            vehicle_registration_number: vehicleReg,
            vehicle_model: clean(body.vehicle_model) || null,
            licence_number: licenceNumber,
            licence_expiry: licenceExpiry,
            profile_photo_url: clean(body.profile_photo_url) || null,
            licence_document_url: clean(body.licence_document_url) || null,
            id_document_url: clean(body.id_document_url) || null,
            rc_document_url: clean(body.rc_document_url) || null,
            bank_account_holder: clean(body.bank_account_holder) || null,
            bank_name: clean(body.bank_name) || null,
            upi_id: clean(body.upi_id) || null,
            status: 'pending',
          },
        },
      },
      include: { riderProfile: true },
    });

    // Let the owner/manager know there is an application to review. Fire-and-
    // forget: a notification hiccup must not turn a saved application into a 500.
    notifyMany(
      (await prisma.user.findMany({
        where: { role: { in: ['owner', 'manager'] }, is_active: true },
        select: { id: true },
      })).map((u) => ({
        user_id: u.id,
        type: 'delivery',
        title: '🧾 New Rider Registration',
        message: `${user.name} applied as a rider (${vehicleType} · ${vehicleReg}). Review the documents in Users and approve the account.`,
      })),
    ).catch((err) => console.error('[Riders] Registration notification failed:', err.message));

    res.status(201).json({
      success: true,
      message: 'Registration submitted. Your account is awaiting owner approval.',
      data: withId({
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        status: user.riderProfile?.status || 'pending',
        account_status: 'pending_approval',
        is_approved: user.is_approved,
        created_at: user.created_at,
      }),
    });
  } catch (err) {
    // Two applications racing with the same email hit the unique index.
    if (err.code === 'P2002') {
      return res.status(409).json({ success: false, message: 'Email already registered. Please sign in instead.' });
    }
    next(err);
  }
});

// ─── POST /api/riders/upload-document ─────────────────────────────────────────
// Public on purpose: the registration form uploads the profile photo and KYC
// documents before an account (and therefore a token) exists. The client saves
// the returned URL in the matching *_url field of POST /register.
router.post('/upload-document', (req, res, next) => {
  uploadDoc.single('file')(req, res, (err) => {
    if (err) {
      const message = err.code === 'LIMIT_FILE_SIZE'
        ? 'File is too large — the limit is 5 MB.'
        : err.message || 'Upload failed';
      return res.status(400).json({ success: false, message });
    }
    next();
  });
}, async (req, res, next) => {
  try {
    if (!storageReady || !supabase) {
      return res.status(503).json({
        success: false,
        message: 'Document storage is not configured on the server.',
      });
    }
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'No file received. Attach the file as field "file".' });
    }

    await ensureRiderDocumentBucket();

    const kindRaw = clean(req.body?.kind).toLowerCase();
    const kind = DOC_KINDS.includes(kindRaw) ? kindRaw : 'document';

    const ext = DOC_TYPES[req.file.mimetype];
    const base = String(req.file.originalname || 'document')
      .replace(/\.[^.]+$/, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'document';
    const path = `${kind}/${Date.now()}-${crypto.randomBytes(6).toString('hex')}-${base}.${ext}`;

    const { error: uploadError } = await supabase.storage
      .from(RIDER_DOCUMENT_BUCKET)
      .upload(path, req.file.buffer, {
        contentType: req.file.mimetype,
        cacheControl: '31536000',
        upsert: false,
      });

    if (uploadError) {
      return res.status(502).json({ success: false, message: uploadError.message });
    }

    const { data: publicUrl } = supabase.storage.from(RIDER_DOCUMENT_BUCKET).getPublicUrl(path);
    res.status(201).json({
      success: true,
      data: {
        url: publicUrl.publicUrl,
        path,
        kind,
        size: req.file.size,
        mime: req.file.mimetype,
      },
    });
  } catch (err) { next(err); }
});

// ─── PATCH /api/riders/availability ───────────────────────────────────────────
// Dashboard online/offline switch. rider_profiles.is_online is what the
// dashboard summary reports; upsert because seeded riders predate the table.
router.patch('/availability', protect, authorize('delivery'), async (req, res, next) => {
  try {
    const isOnline = req.body?.is_online;
    if (typeof isOnline !== 'boolean') {
      return res.status(400).json({ success: false, message: 'is_online must be true or false' });
    }

    const rider = await prisma.user.findUnique({
      where: { id: req.user.id },
      select: { id: true, is_approved: true },
    });
    if (!rider) return res.status(404).json({ success: false, message: 'User not found' });

    const now = new Date();
    const profile = await prisma.riderProfile.upsert({
      where: { user_id: rider.id },
      create: {
        user_id: rider.id,
        is_online: isOnline,
        last_online_at: isOnline ? now : null,
        status: rider.is_approved ? 'approved' : 'pending',
      },
      // Keep the previous last_online_at when going offline — it records the
      // last time the rider was reachable for dispatch.
      update: {
        is_online: isOnline,
        ...(isOnline ? { last_online_at: now } : {}),
      },
      select: { is_online: true, last_online_at: true },
    });

    res.json({
      success: true,
      message: isOnline ? 'You are now online' : 'You are now offline',
      data: withId({
        user_id: rider.id,
        is_online: profile.is_online,
        last_online_at: profile.last_online_at,
      }),
    });
  } catch (err) { next(err); }
});

// ─── GET /api/riders/me ───────────────────────────────────────────────────────
// The rider's own account + vehicle/bank profile for the Profile tab.
router.get('/me', protect, authorize('delivery'), async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      include: { riderProfile: true },
    });
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });

    const { riderProfile, ...rest } = user;
    res.json({
      success: true,
      data: withId({
        ...safeRider(rest),
        status: riderProfile?.status || (user.is_approved ? 'approved' : 'pending'),
        rider_profile: riderProfile || null,
      }),
    });
  } catch (err) { next(err); }
});

module.exports = router;
