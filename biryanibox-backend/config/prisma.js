const { PrismaClient } = require('@prisma/client');

// Pool sizing for vertical / horizontal scaling.
//
// DATABASE_URL points at Supabase's transaction pooler (port 6543), whose
// total connection budget is shared by every API instance. Instead of editing
// the URL by hand when the plan or the instance count changes, two env vars are
// appended when the URL does not already specify them:
//
//   PRISMA_CONNECTION_LIMIT  max connections this process opens (default: 10)
//   PRISMA_POOL_TIMEOUT      seconds to wait for a free connection (default: 10)
//
// Keep instances x connection_limit below the pooler limit — see
// docs/SCALING_RUNBOOK.md for the sizing table.
function datasourceUrl() {
  const raw = process.env.DATABASE_URL;
  if (!raw) return undefined;
  const connectionLimit = process.env.PRISMA_CONNECTION_LIMIT;
  const poolTimeout = process.env.PRISMA_POOL_TIMEOUT;
  if (!connectionLimit && !poolTimeout) return raw;

  try {
    const url = new URL(raw);
    if (connectionLimit && !url.searchParams.has('connection_limit')) {
      url.searchParams.set('connection_limit', String(Math.max(1, Math.floor(Number(connectionLimit) || 10))));
    }
    if (poolTimeout && !url.searchParams.has('pool_timeout')) {
      url.searchParams.set('pool_timeout', String(Math.max(1, Math.floor(Number(poolTimeout) || 10))));
    }
    return url.toString();
  } catch {
    // A malformed URL is left untouched so Prisma reports its own error.
    return raw;
  }
}

// Single PrismaClient instance per process.
// Cached on globalThis so `node --watch` restarts during development do not
// leak connection pools.
const prisma = global.prisma || new PrismaClient({
  ...(process.env.DATABASE_URL ? { datasourceUrl: datasourceUrl() } : {}),
  log: ['warn', 'error'],
});

if (process.env.NODE_ENV !== 'production') global.prisma = prisma;

module.exports = prisma;
