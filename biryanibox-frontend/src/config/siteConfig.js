export const PUBLIC_URL_PLACEHOLDER = 'https://www.biryani-box.com';
export const VERIFIED_DEPLOYED_URL = 'https://www.biryani-box.com';

const PRIVATE_IPV4_RE =
  /^(10\.\d{1,3}\.\d{1,3}\.\d{1,3}|127\.\d{1,3}\.\d{1,3}\.\d{1,3}|169\.254\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3})$/;

/**
 * Validates that a URL is a public HTTPS URL suitable for a production QR code.
 * Rejects localhost, loopback, private network IPs, and non-HTTPS schemes.
 */
export function isValidPublicHttpsUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return false;

    const host = parsed.hostname.toLowerCase();
    if (
      !host ||
      host === 'localhost' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host === '[::1]' ||
      host.endsWith('.local') ||
      PRIVATE_IPV4_RE.test(host)
    ) {
      return false;
    }

    return host.includes('.');
  } catch {
    return false;
  }
}

/**
 * Resolves the final public HTTPS website URL if deployed or explicitly configured.
 */
export function resolveDeployedSiteUrl(customUrl = '') {
  if (isValidPublicHttpsUrl(customUrl)) {
    return new URL(customUrl.trim()).toString().replace(/\/+$/, '');
  }

  const envUrl = import.meta.env.VITE_PUBLIC_SITE_URL;
  if (isValidPublicHttpsUrl(envUrl)) {
    return new URL(envUrl.trim()).toString().replace(/\/+$/, '');
  }

  if (typeof window !== 'undefined' && isValidPublicHttpsUrl(window.location.href)) {
    const base = import.meta.env.BASE_URL || '/';
    const resolved = new URL(base, window.location.origin).toString();
    return resolved.replace(/\/+$/, '');
  }

  if (isValidPublicHttpsUrl(VERIFIED_DEPLOYED_URL)) {
    return VERIFIED_DEPLOYED_URL;
  }

  return null;
}

/**
 * Resolves static assets under Vite's configured BASE_URL for root or subpath deployments.
 */
export function assetUrl(relativePath) {
  const base = import.meta.env.BASE_URL || '/';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  const cleanPath = String(relativePath || '').replace(/^\/+/, '');
  return `${normalizedBase}${cleanPath}`;
}
