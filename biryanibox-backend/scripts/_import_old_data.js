const fs = require('fs');

function parseEnvFile(file) {
  const env = {};
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^([^#=][^=]*)=(.*)$/);
    if (m) env[m[1].trim()] = m[2].trim().replace(/^"|"$/g, '');
  }
  return env;
}

const oldEnv = parseEnvFile(process.argv[2]);
const newEnv = parseEnvFile(process.argv[3]);
const oldUrl = (oldEnv.DIRECT_URL || oldEnv.DATABASE_URL).trim();
const oldBase = oldEnv.SUPABASE_URL.trim().replace(/\/+$/, '');
const newBase = newEnv.SUPABASE_URL.trim().replace(/\/+$/, '');
const restBase = `${newBase}/rest/v1`;
const newKey = newEnv.SUPABASE_SECRET_KEY.trim();

process.env.DATABASE_URL = oldUrl;
process.env.DIRECT_URL = oldUrl;
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient({ datasources: { db: { url: oldUrl } } });

const headers = {
  apikey: newKey,
  Authorization: `Bearer ${newKey}`,
  'Content-Type': 'application/json',
};

function rewriteString(value) {
  if (typeof value !== 'string') return value;
  return value.split(oldBase).join(newBase);
}

function rewriteDeep(value) {
  if (typeof value === 'string') return rewriteString(value);
  if (Array.isArray(value)) return value.map(rewriteDeep);
  if (value && typeof value === 'object') {
    if (value instanceof Date) return value;
    const out = {};
    for (const [k, v] of Object.entries(value)) out[k] = rewriteDeep(v);
    return out;
  }
  return value;
}

function serializeValue(value, dataType, udtName) {
  if (value === null || value === undefined) return null;
  if (dataType === 'ARRAY') {
    if (!Array.isArray(value)) return rewriteDeep(value);
    return value.map((item) => {
      if (item === null || item === undefined) return null;
      if (typeof item === 'string') return rewriteString(item);
      return item;
    });
  }
  if (value instanceof Date) {
    const iso = value.toISOString();
    return dataType === 'timestamp without time zone' ? iso.replace(/Z$/, '') : iso;
  }
  if (typeof value === 'bigint') return value.toString();
  if (typeof value === 'string') return rewriteString(value);
  if (Array.isArray(value)) return rewriteDeep(value);
  if (typeof value === 'object') {
    if (typeof value.toJSON === 'function' && value.constructor && value.constructor.name === 'Decimal') {
      return value.toString();
    }
    if (dataType === 'jsonb' || dataType === 'json') return rewriteDeep(value);
    return rewriteDeep(value);
  }
  return value;
}

async function ensureSchemaPresent(tables) {
  const missing = [];
  for (const table of tables) {
    const res = await fetch(`${restBase}/${table}?select=*&limit=0`, { headers });
    if (res.status === 404) missing.push(table);
    else if (!res.ok) throw new Error(`probe ${table}: HTTP ${res.status} ${(await res.text()).slice(0, 300)}`);
  }
  if (missing.length) throw new Error(`Target schema is missing tables: ${missing.slice(0, 10).join(', ')}${missing.length > 10 ? '...' : ''}. Run db-migration/01_schema.sql in Supabase Studio first.`);
}

async function getTargetCount(table) {
  const res = await fetch(`${restBase}/${table}?select=*&limit=1`, {
    headers: { ...headers, Prefer: 'count=exact' },
  });
  if (!res.ok) return -1;
  const range = res.headers.get('content-range') || '';
  const m = range.match(/\/(\d+|\*)$/);
  return m && m[1] !== '*' ? Number(m[1]) : -1;
}

async function main() {
  console.log(`Source: ${oldBase}  ->  Target: ${newBase}`);
  const tableRows = await prisma.$queryRawUnsafe(
    "select table_name from information_schema.tables where table_schema='public' and table_type='BASE TABLE' order by table_name"
  );
  const tables = tableRows.map((r) => r.table_name);

  const colRows = await prisma.$queryRawUnsafe(
    "select table_name, column_name, data_type, udt_name from information_schema.columns where table_schema='public' order by table_name, ordinal_position"
  );
  const colTypes = {};
  for (const row of colRows) {
    if (!colTypes[row.table_name]) colTypes[row.table_name] = {};
    colTypes[row.table_name][row.column_name] = { dataType: row.data_type, udtName: row.udt_name };
  }

  await ensureSchemaPresent(tables);

  const nonEmpty = [];
  const oldCounts = {};
  for (const table of tables) {
    const c = await prisma.$queryRawUnsafe(`select count(*)::int as c from "public"."${table}"`);
    oldCounts[table] = c[0].c;
    const tc = await getTargetCount(table);
    if (tc !== 0) nonEmpty.push(`${table}: target rows=${tc} (old=${c[0].c})`);
  }
  if (nonEmpty.length) {
    throw new Error(`Target tables are not empty, refusing to double-insert:\n${nonEmpty.join('\n')}`);
  }

  // Topological order: parents before children (FK edges from old DB).
  const fkRows = await prisma.$queryRawUnsafe(
    "select conrelid::regclass::text as child, confrelid::regclass::text as parent from pg_constraint where contype='f' and connamespace='public'::regnamespace"
  );
  const deps = {};
  for (const t of tables) deps[t] = new Set();
  for (const { child, parent } of fkRows) {
    const c = child.replace(/^public\./, '').replace(/"/g, '');
    const p = parent.replace(/^public\./, '').replace(/"/g, '');
    if (deps[c] && deps[p]) deps[c].add(p);
  }
  const ordered = [];
  const done = new Set();
  const remaining = new Set(tables);
  while (remaining.size) {
    const ready = [...remaining].filter((t) => [...deps[t]].every((p) => done.has(p))).sort();
    if (!ready.length) throw new Error(`FK cycle detected among: ${[...remaining].join(', ')}`);
    for (const t of ready) {
      ordered.push(t);
      done.add(t);
      remaining.delete(t);
    }
  }

  let insertedTotal = 0;
  for (const table of ordered) {
    const rows = await prisma.$queryRawUnsafe(`select * from "public"."${table}"`);
    if (!rows.length) {
      console.log(`${table}: 0 rows (skip)`);
      continue;
    }
    const types = colTypes[table] || {};
    const payload = rows.map((row) => {
      const obj = {};
      for (const [col, val] of Object.entries(row)) {
        const info = types[col] || { dataType: '', udtName: '' };
        obj[col] = serializeValue(val, info.dataType, info.udtName);
      }
      return obj;
    });

    const batchSize = 100;
    for (let i = 0; i < payload.length; i += batchSize) {
      const batch = payload.slice(i, i + batchSize);
      const res = await fetch(`${restBase}/${table}`, {
        method: 'POST',
        headers: { ...headers, Prefer: 'return=minimal' },
        body: JSON.stringify(batch),
      });
      if (!res.ok) {
        const text = (await res.text()).slice(0, 1200);
        throw new Error(`insert ${table} [${i}..${i + batch.length - 1}]: HTTP ${res.status} ${text}`);
      }
    }
    insertedTotal += payload.length;
    console.log(`${table}: inserted ${payload.length}/${oldCounts[table]}`);
  }

  console.log(`\nInserted rows: ${insertedTotal}. Verifying counts...`);
  let mismatches = 0;
  for (const table of tables) {
    const tc = await getTargetCount(table);
    if (tc !== oldCounts[table]) {
      mismatches += 1;
      console.log(`MISMATCH ${table}: target=${tc} old=${oldCounts[table]}`);
    }
  }
  if (mismatches) throw new Error(`${mismatches} table count mismatches`);
  console.log(`All ${tables.length} tables verified: target row counts match source.`);
}

main()
  .catch((e) => {
    console.error('ERR', e.message || e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
