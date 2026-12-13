// Envelope encryption for credentials that must survive a database leak.
//
// AES-256-GCM is authenticated: a tampered or foreign ciphertext fails to open
// instead of decrypting into garbage, so a corrupt value can never be mistaken
// for a working Meta App Secret. The key is derived from one environment secret
// rather than stored beside the data — rotating that secret invalidates every
// sealed value, which is the intended failure mode.
const { createCipheriv, createDecipheriv, createHash, randomBytes } = require('crypto');

/** Marks the ciphertext format so a future key rotation can tell versions apart. */
const VERSION = 'v1';
const IV_BYTES = 12; // GCM standard nonce length.
const MIN_KEY_CHARS = 32;

/** Carries a machine-readable reason so routes can answer with a stable code. */
class SecretBoxError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'SecretBoxError';
    this.code = code;
  }
}

/**
 * Derived lazily and cached per value. A missing key must not throw at require
 * time: every other API route in this server shares the module, so a
 * misconfigured encryption key would take the whole API down instead of
 * disabling one screen.
 */
let cached = null;
const encryptionKey = () => {
  const secret = String(process.env.WHATSAPP_ENCRYPTION_KEY || '').trim();
  if (secret.length < MIN_KEY_CHARS) return null;
  if (!cached || cached.source !== secret) {
    cached = { source: secret, key: createHash('sha256').update(secret).digest() };
  }
  return cached.key;
};

const isConfigured = () => Boolean(encryptionKey());

const requireKey = () => {
  const key = encryptionKey();
  if (!key) {
    throw new SecretBoxError(
      'KEY_MISSING',
      `WHATSAPP_ENCRYPTION_KEY is missing or shorter than ${MIN_KEY_CHARS} characters`,
    );
  }
  return key;
};

/** `v1.<iv>.<tag>.<ciphertext>`, all base64url. */
const seal = (plain) => {
  const key = requireKey();
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const data = Buffer.concat([cipher.update(String(plain), 'utf8'), cipher.final()]);

  return [
    VERSION,
    iv.toString('base64url'),
    cipher.getAuthTag().toString('base64url'),
    data.toString('base64url'),
  ].join('.');
};

/** Throws on a wrong key, a truncated payload, or tampering. */
const open = (payload) => {
  const key = requireKey();
  const parts = String(payload || '').split('.');
  if (parts.length !== 4 || parts[0] !== VERSION) {
    throw new SecretBoxError('MALFORMED', 'Unrecognised ciphertext format');
  }

  try {
    const [, iv, tag, data] = parts;
    const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64url'));
    decipher.setAuthTag(Buffer.from(tag, 'base64url'));
    return Buffer.concat([
      decipher.update(Buffer.from(data, 'base64url')),
      decipher.final(),
    ]).toString('utf8');
  } catch {
    // Deliberately opaque: the failure is "this key does not open this value",
    // and the ciphertext must never reach a log line or the client.
    throw new SecretBoxError('UNDECRYPTABLE', 'The stored secret cannot be opened with the current encryption key');
  }
};

module.exports = { seal, open, isConfigured, SecretBoxError, MIN_KEY_CHARS };
