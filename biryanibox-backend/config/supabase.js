// Supabase Storage helper.
// The project already ships the @supabase/supabase-js client, but until now only
// Postgres (through Prisma) was in use. Menu images are the first asset that
// needs a real object store, so this module owns the single service-role client
// and the bucket lifecycle for them.
const { createClient } = require('@supabase/supabase-js');

const SUPABASE_URL = process.env.SUPABASE_URL;
// Accept every name Supabase has used for the service key so an older .env
// keeps working without edits.
const SERVICE_KEY =
  process.env.SUPABASE_SECRET_KEY ||
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.SUPABASE_SERVICE_KEY ||
  process.env.SUPABASE_KEY;

// Bucket that holds uploaded dish photos. Kept public so the returned URL can be
// rendered directly by <img> on the storefront and in the admin panel.
const MENU_IMAGE_BUCKET = process.env.SUPABASE_MENU_BUCKET || 'menu-images';

// Files customers send on WhatsApp are not public property: they are receipts,
// photographs and documents. This bucket stays private, and every read is a
// short-lived signed URL minted by the API for one authenticated operator.
const WHATSAPP_MEDIA_BUCKET = process.env.SUPABASE_WHATSAPP_BUCKET || 'whatsapp-media';

const isConfigured = Boolean(SUPABASE_URL && SERVICE_KEY);

// Service role: uploads must bypass the bucket's row-level policies. This client
// is server-only — never expose the key to the frontend.
let client = null;
if (isConfigured) {
  client = createClient(SUPABASE_URL, SERVICE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

let bucketReady = null;

// Create the bucket on first use. Supabase has no "create if not exists", so an
// existing bucket answers with an error we deliberately swallow.
const ensureMenuImageBucket = async () => {
  if (!client) throw new Error('Supabase Storage is not configured');
  if (!bucketReady) {
    bucketReady = (async () => {
      const { error } = await client.storage.getBucket(MENU_IMAGE_BUCKET);
      if (!error) return true;

      const created = await client.storage.createBucket(MENU_IMAGE_BUCKET, {
        public: true,
        fileSizeLimit: '5MB',
        allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/avif'],
      });
      // A race with another request may report "already exists" — treat as ready.
      if (created.error && !/exist/i.test(created.error.message)) {
        throw new Error(created.error.message);
      }
      return true;
    })().catch(err => {
      bucketReady = null; // allow a retry on the next upload
      throw err;
    });
  }
  return bucketReady;
};

/**
 * The private sibling of the bucket above. No `allowedMimeTypes`: a customer's
 * attachment is whatever WhatsApp let them send, and refusing it here would
 * lose a file the person has already received.
 */
let whatsappBucketReady = null;
const ensureWhatsAppBucket = async () => {
  if (!client) throw new Error('Supabase Storage is not configured');
  if (!whatsappBucketReady) {
    whatsappBucketReady = (async () => {
      const { error } = await client.storage.getBucket(WHATSAPP_MEDIA_BUCKET);
      if (!error) return true;

      const created = await client.storage.createBucket(WHATSAPP_MEDIA_BUCKET, {
        public: false,
        fileSizeLimit: '25MB',
      });
      if (created.error && !/exist/i.test(created.error.message)) {
        throw new Error(created.error.message);
      }
      return true;
    })().catch((err) => {
      whatsappBucketReady = null; // allow a retry on the next write
      throw err;
    });
  }
  return whatsappBucketReady;
};

/**
 * Stores one attachment and answers the object key it was written under.
 *
 * Answers null rather than throwing when storage is unconfigured or refuses
 * the write: a message that already reached the customer must not be reported
 * as failed because this workspace could not keep its own copy.
 */
const putWhatsAppObject = async (path, buffer, mime) => {
  if (!client || !buffer || !buffer.length) return null;
  try {
    await ensureWhatsAppBucket();
    const { error } = await client.storage.from(WHATSAPP_MEDIA_BUCKET).upload(path, buffer, {
      contentType: mime || 'application/octet-stream',
      upsert: true,
    });
    if (error) throw new Error(error.message);
    return path;
  } catch (err) {
    console.error('[Storage] WhatsApp attachment could not be stored:', err.message);
    return null;
  }
};

/** A URL that works for one authenticated operator for a few minutes, then stops. */
const signWhatsAppObject = async (path, seconds = 600) => {
  if (!client || !path) return null;
  try {
    const { data, error } = await client.storage.from(WHATSAPP_MEDIA_BUCKET).createSignedUrl(path, seconds);
    if (error) throw new Error(error.message);
    return data?.signedUrl || null;
  } catch (err) {
    console.error('[Storage] WhatsApp attachment could not be signed:', err.message);
    return null;
  }
};

/**
 * Reads a stored object back as bytes.
 *
 * Used when a template's sample has to be handed to Meta again: the handle
 * minted for an upload lapses after thirty days, so the bytes — not a URL —
 * are what gets re-sent. Null means storage is unconfigured or the object is
 * gone, and the caller says so instead of uploading nothing.
 */
const readWhatsAppObject = async (path) => {
  if (!client || !path) return null;
  try {
    const { data, error } = await client.storage.from(WHATSAPP_MEDIA_BUCKET).download(path);
    if (error || !data) throw new Error(error?.message || 'The file could not be read');
    return Buffer.from(await data.arrayBuffer());
  } catch (err) {
    console.error('[Storage] WhatsApp attachment could not be read:', err.message);
    return null;
  }
};

module.exports = {
  supabase: client,
  isConfigured,
  MENU_IMAGE_BUCKET,
  ensureMenuImageBucket,
  WHATSAPP_MEDIA_BUCKET,
  ensureWhatsAppBucket,
  putWhatsAppObject,
  signWhatsAppObject,
  readWhatsAppObject,
};
