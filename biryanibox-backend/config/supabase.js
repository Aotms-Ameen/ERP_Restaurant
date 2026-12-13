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

module.exports = {
  supabase: client,
  isConfigured,
  MENU_IMAGE_BUCKET,
  ensureMenuImageBucket,
};
