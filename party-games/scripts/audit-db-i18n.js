#!/usr/bin/env node
// Audit a bank/surprises/drinks JSON dump (or the shipped snapshot) against the phrase map.
// Usage:
//   node scripts/audit-db-i18n.js
//   node scripts/audit-db-i18n.js /tmp/i18n-audit/bank.json /tmp/i18n-audit/surprises.json /tmp/i18n-audit/drinks.json
import { readFileSync } from 'node:fs';
import { PHRASES } from '../lib/i18n/phrases.js';
import { foldPhrase } from '../lib/i18n/content.js';

const CJK = /[\u4e00-\u9fff]/;
const THAI = /[\u0E00-\u0E7F]/;

function rec(en) {
  return PHRASES[en] || PHRASES[foldPhrase(en)] || null;
}

function check(name, items) {
  const seen = new Set();
  let have = 0, miss = 0, bad = 0;
  const missing = [];
  for (const raw of items) {
    const s = String(raw ?? '').trim();
    if (!s || seen.has(s)) continue;
    seen.add(s);
    const r = rec(s);
    if (!r?.zh || !r?.th) { miss++; missing.push(s); continue; }
    if (r.zh === s || r.th === s || !CJK.test(r.zh) || !THAI.test(r.th)) { bad++; missing.push('quality:' + s); continue; }
    have++;
  }
  const total = have + miss + bad;
  const ok = miss + bad === 0;
  console.log(`${ok ? 'OK' : 'FAIL'}  ${name.padEnd(32)} total=${total} have=${have} miss=${miss} quality=${bad}`);
  for (const s of missing.slice(0, 12)) console.log('   ', s);
  return { name, total, have, miss, bad, ok };
}

const files = process.argv.slice(2);
let bank, surprises, drinks;
if (files[0]) {
  bank = JSON.parse(readFileSync(files[0], 'utf8'));
  surprises = files[1] ? JSON.parse(readFileSync(files[1], 'utf8')) : { surprises: [], human: [], pool: [] };
  drinks = files[2] ? JSON.parse(readFileSync(files[2], 'utf8')) : { drinks: {} };
} else {
  const shipped = JSON.parse(readFileSync(new URL('../lib/i18n/shipped-bank.json', import.meta.url)));
  bank = {
    who: shipped.who,
    where: shipped.where,
    what: shipped.what,
  };
  surprises = { surprises: shipped.surprises, human: shipped.human, pool: shipped.pool };
  drinks = { drinks: shipped.drinks };
}

const results = [];
results.push(check('who.label', (bank.who || []).map((w) => w.label)));
results.push(check('who.text', (bank.who || []).map((w) => w.text)));
results.push(check('where', bank.where || []));
const what = bank.what || {};
for (const lv of Object.keys(what)) {
  const types = what[lv];
  if (types && !Array.isArray(types)) {
    for (const typ of Object.keys(types)) {
      results.push(check(`what.${lv}.${typ}`, types[typ].map((x) => (x && x.text) || x)));
    }
  }
}
const d = drinks.drinks || drinks;
results.push(check('drinks', Object.values(d).flat().map((x) => (typeof x === 'string' ? x : x?.en || ''))));
results.push(check('surprises', (surprises.surprises || []).map((s) => s.text)));
results.push(check('human', (surprises.human || []).map((s) => s.text)));
results.push(check('pool', (surprises.pool || []).map((s) => s.name)));

const fail = results.filter((r) => !r.ok);
process.exit(fail.length ? 1 : 0);
