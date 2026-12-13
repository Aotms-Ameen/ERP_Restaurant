const { PrismaClient } = require('@prisma/client');

// Single PrismaClient instance per process.
// Cached on globalThis so `node --watch` restarts during development do not
// leak connection pools.
const prisma = global.prisma || new PrismaClient({
  log: process.env.NODE_ENV === 'production' ? ['warn', 'error'] : ['warn', 'error'],
});

if (process.env.NODE_ENV !== 'production') global.prisma = prisma;

module.exports = prisma;
