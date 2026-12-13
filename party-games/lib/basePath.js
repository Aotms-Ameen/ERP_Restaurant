// The platform serves this app from its own origin under /party, so any URL the
// code builds by hand has to carry that prefix. next/link and next/navigation add
// it automatically; fetch() and <img src> do not — those go through withBase().
export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || '';

export const withBase = (path) =>
  BASE_PATH && path.startsWith('/') ? BASE_PATH + path : path;
