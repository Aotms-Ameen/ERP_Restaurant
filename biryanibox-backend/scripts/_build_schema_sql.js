const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const backendDir = path.resolve(__dirname, '..');
const outDir = path.resolve(backendDir, '..', 'db-migration');
fs.mkdirSync(outDir, { recursive: true });

const migRoot = path.join(backendDir, 'prisma', 'migrations');
const dirs = fs.readdirSync(migRoot, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name)
  .sort();

const parts = [];
parts.push('-- AOTMS ERP: full schema migration for the self-hosted Supabase Postgres');
parts.push('-- Generated from prisma/migrations (39 migrations). Run this once in the new Supabase SQL Editor.');
parts.push('SET search_path TO public;');
parts.push('');
parts.push('CREATE TABLE IF NOT EXISTS "_prisma_migrations" (');
parts.push('    "id" VARCHAR(36) PRIMARY KEY NOT NULL,');
parts.push('    "checksum" VARCHAR(64) NOT NULL,');
parts.push('    "finished_at" TIMESTAMPTZ,');
parts.push('    "migration_name" VARCHAR(255) NOT NULL,');
parts.push('    "logs" TEXT,');
parts.push('    "rolled_back_at" TIMESTAMPTZ,');
parts.push('    "started_at" TIMESTAMPTZ NOT NULL DEFAULT now(),');
parts.push('    "applied_steps_count" INTEGER NOT NULL DEFAULT 0');
parts.push(');');
parts.push('');

for (const dir of dirs) {
  const file = path.join(migRoot, dir, 'migration.sql');
  const sql = fs.readFileSync(file, 'utf8');
  const checksum = crypto.createHash('sha256').update(sql, 'utf8').digest('hex');
  parts.push(`-- Migration: ${dir} (sha256 ${checksum})`);
  parts.push(sql.trimEnd());
  parts.push('');
}

parts.push('-- Allow PostgREST service_role to import/read rows through the Supabase REST API.');
parts.push('GRANT USAGE ON SCHEMA public TO service_role;');
parts.push('GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;');
parts.push('GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO service_role;');
parts.push('');
parts.push("NOTIFY pgrst, 'reload schema';");
parts.push('');

const outFile = path.join(outDir, '01_schema.sql');
fs.writeFileSync(outFile, parts.join('\n'), 'utf8');
console.log(`wrote ${outFile} (${fs.statSync(outFile).size} bytes, ${dirs.length} migrations)`);
