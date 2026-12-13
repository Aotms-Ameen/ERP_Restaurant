'use client';
import { withBase } from '@/lib/basePath';

// Every request goes through here, so the /party mount prefix is applied once.
export async function api(path, { method = 'GET', body, headers = {} } = {}) {
  const res = await fetch(withBase(path), {
    method,
    headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...headers },
    body: body ? JSON.stringify(body) : undefined,
    cache: 'no-store',
    credentials: 'same-origin',
  });
  let data = {};
  try { data = await res.json(); } catch {}
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}
