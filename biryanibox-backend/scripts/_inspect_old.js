const fs = require('fs');
const raw = fs.readFileSync(process.argv[2], 'utf8');
const env = {};
for (const line of raw.split(/\r?\n/)) {
  const m = line.match(/^([^#=][^=]*)=(.*)$/);
  if (m) env[m[1].trim()] = m[2].trim().replace(/^"|"$/g, '');
}
process.env.DATABASE_URL = env.DIRECT_URL || env.DATABASE_URL;
process.env.DIRECT_URL = env.DIRECT_URL || env.DATABASE_URL;
const { PrismaClient } = require('@prisma/client');

(async () => {
  const prisma = new PrismaClient({ datasources: { db: { url: process.env.DIRECT_URL } } });
  try {
    const cols = await prisma.$queryRawUnsafe(`
      select data_type, count(*)::int as c
      from information_schema.columns
      where table_schema='public'
      group by data_type order by data_type`);
    console.log('--- column types ---');
    console.log(cols.map((r) => `${r.data_type}: ${r.c}`).join('\n'));

    const udt = await prisma.$queryRawUnsafe(`
      select c.table_name, c.column_name, c.data_type, c.udt_name
      from information_schema.columns c
      where c.table_schema='public' and c.data_type in ('ARRAY','USER-DEFINED','bytea')
      order by 1,2`);
    console.log('--- special columns ---');
    console.log(udt.length ? udt.map((r) => `${r.table_name}.${r.column_name}: ${r.data_type}(${r.udt_name})`).join('\n') : '(none)');

    const seqs = await prisma.$queryRawUnsafe(`
      select table_name, column_name, column_default
      from information_schema.columns
      where table_schema='public' and column_default like 'nextval%'
      order by 1,2`);
    console.log('--- serial/sequence columns ---');
    console.log(seqs.length ? seqs.map((r) => `${r.table_name}.${r.column_name} ${r.column_default}`).join('\n') : '(none)');

    const fks = await prisma.$queryRawUnsafe(`
      select conrelid::regclass::text as child, confrelid::regclass::text as parent
      from pg_constraint
      where contype='f' and connamespace='public'::regnamespace
      order by 1,2`);
    console.log('--- FK edges ---');
    console.log(fks.map((r) => `${r.child} -> ${r.parent}`).join('\n'));

    const migCols = await prisma.$queryRawUnsafe(`
      select column_name, data_type, character_maximum_length, is_nullable, column_default
      from information_schema.columns
      where table_schema='public' and table_name='_prisma_migrations'
      order by ordinal_position`);
    console.log('--- _prisma_migrations columns ---');
    console.log(migCols.map((r) => JSON.stringify(r)).join('\n'));

    const oldHost = env.SUPABASE_URL.replace(/^https?:\/\//, '').replace(/\/+$/, '');
    const tables = await prisma.$queryRawUnsafe(`select table_name from information_schema.tables where table_schema='public' and table_type='BASE TABLE' order by table_name`);
    const textCols = await prisma.$queryRawUnsafe(`
      select table_name, column_name, data_type
      from information_schema.columns
      where table_schema='public' and data_type in ('character varying','text','json','jsonb')
      order by table_name, column_name`);
    console.log('--- references to old supabase host ---');
    const hits = [];
    for (const { table_name, column_name, data_type } of textCols) {
      if (table_name === '_prisma_migrations') continue;
      const q = `select count(*)::int as c from "public"."${table_name}" where "${column_name}"::text like $1`;
      const r = await prisma.$queryRawUnsafe(q, `%${oldHost}%`);
      if (r[0].c) hits.push(`${table_name}.${column_name} (${data_type}): ${r[0].c}`);
    }
    console.log(hits.length ? hits.join('\n') : '(none)');
  } catch (e) {
    console.error('ERR', e.message || e);
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
})();
