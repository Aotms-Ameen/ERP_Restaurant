import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PHRASES } from './phrases.js';
import { hasPhrase, foldPhrase, phraseOf } from './content.js';
import { GENERIC_WHO, WHERE, SEED } from '../seed.js';
import { SURPRISES } from '../seed-v5.js';
import { POOL, HUMAN } from '../seed-v6.js';
import { DEFAULT_DRINKS, DRINK_CATEGORIES, ANIMALS } from '../content.js';

const shipped = JSON.parse(readFileSync(new URL('./shipped-bank.json', import.meta.url)));

const CJK = /[\u4e00-\u9fff]/;
const THAI = /[\u0E00-\u0E7F]/;
const SLOT = /\{(\w+)\}/g;

function slots(s) { return new Set([...(String(s).matchAll(SLOT))].map((m) => m[1])); }

function letters(s) {
  return String(s).replace(SLOT, '').replace(/[0-9\s.,!?'"“”‘’…()\-/:;·—–+&=%*#@]/g, '');
}

function mostlyLatin(s) {
  const L = letters(s);
  if (!L) return false;
  const n = (L.match(/[A-Za-z]/g) || []).length;
  return n / L.length > 0.6;
}

function lists() {
  const out = {};
  out['GENERIC_WHO.label'] = GENERIC_WHO.map((w) => w.label);
  out['GENERIC_WHO.text'] = GENERIC_WHO.map((w) => w.text);
  out.WHERE = [...WHERE];
  for (const lv of Object.keys(SEED.truths)) out[`seed.truths.${lv}`] = SEED.truths[lv].filter((x) => typeof x === 'string');
  for (const lv of Object.keys(SEED.dares)) out[`seed.dares.${lv}`] = SEED.dares[lv].filter((x) => typeof x === 'string');
  const sur = [];
  (function walk(o) {
    if (typeof o === 'string') sur.push(o);
    else if (Array.isArray(o)) o.forEach(walk);
    else if (o && typeof o === 'object') Object.values(o).forEach(walk);
  })(SURPRISES);
  out['seed.surprises'] = sur.filter((s) => s.length > 8 && /[a-zA-Z]/.test(s));
  out['seed.pool'] = Object.values(POOL).flat().map((a) => a.name || a).filter((s) => typeof s === 'string');
  const human = [];
  (function walk(o) {
    if (typeof o === 'string' && o.length > 8) human.push(o);
    else if (Array.isArray(o)) o.forEach(walk);
    else if (o && typeof o === 'object') Object.values(o).forEach(walk);
  })(HUMAN);
  out['seed.human'] = human;
  out['DEFAULT_DRINKS'] = Object.values(DEFAULT_DRINKS).flat();
  out['DRINK_CATEGORIES'] = DRINK_CATEGORIES.map((c) => c.name);
  out['UI_ANIMALS'] = ANIMALS.map((a) => a.name);
  out['shipped.who.label'] = shipped.who.map((w) => w.label);
  out['shipped.who.text'] = shipped.who.map((w) => w.text);
  out['shipped.where'] = shipped.where;
  for (const lv of Object.keys(shipped.what)) {
    for (const typ of Object.keys(shipped.what[lv])) {
      out[`shipped.what.${lv}.${typ}`] = shipped.what[lv][typ];
    }
  }
  out['shipped.drinks'] = Object.values(shipped.drinks || {}).flat();
  out['shipped.surprises'] = (shipped.surprises || []).map((s) => s.text);
  out['shipped.human'] = (shipped.human || []).map((s) => s.text);
  out['shipped.pool'] = (shipped.pool || []).map((s) => s.name);
  return out;
}

function checkList(name, items) {
  const miss = [];
  const bad = [];
  const seen = new Set();
  for (const en of items) {
    const s = String(en ?? '').trim();
    if (!s || seen.has(s)) continue;
    seen.add(s);
    const rec = PHRASES[s] || PHRASES[foldPhrase(s)];
    if (!rec?.zh || !rec?.th || !String(rec.zh).trim() || !String(rec.th).trim()) {
      miss.push(s);
      continue;
    }
    if (rec.zh === s || rec.th === s) bad.push(`equals-en:${s}`);
    if (mostlyLatin(rec.zh) || !CJK.test(rec.zh)) bad.push(`zh-latin:${s}`);
    if (mostlyLatin(rec.th) || !THAI.test(rec.th)) bad.push(`th-latin:${s}`);
    const need = slots(s);
    if (![...need].every((k) => slots(rec.zh).has(k))) bad.push(`zh-slots:${s}`);
    if (![...need].every((k) => slots(rec.th).has(k))) bad.push(`th-slots:${s}`);
  }
  return { name, total: seen.size, miss, bad };
}

test('every seed and shipped content list has natural zh and th (not a copy of the English)', () => {
  const results = Object.entries(lists()).map(([n, items]) => checkList(n, items));
  const failed = results.filter((r) => r.miss.length || r.bad.length);
  if (failed.length) {
    const lines = failed.flatMap((r) => [
      `${r.name}: ${r.miss.length} missing, ${r.bad.length} quality`,
      ...r.miss.slice(0, 8).map((s) => `  MISS ${s}`),
      ...r.bad.slice(0, 8).map((s) => `  BAD ${s}`),
    ]);
    assert.fail(lines.join('\n'));
  }
  const total = results.reduce((a, r) => a + r.total, 0);
  assert.ok(total > 200, `expected a large inventory, got ${total}`);
});

test('phrase lookup uses typographic-quote folding and optional admin row fields', () => {
  assert.equal(hasPhrase("What's the funniest message you've ever sent?"), true);
  const curly = "What’s the funniest message you’ve ever sent?";
  assert.equal(phraseOf(curly, 'zh').includes('訊息') || CJK.test(phraseOf(curly, 'zh')), true);
  assert.equal(phraseOf('brand new custom drink xyz', 'zh'), 'brand new custom drink xyz');
  assert.equal(phraseOf('brand new custom drink xyz', 'zh', { zh: '自訂飲品' }), '自訂飲品');
});
