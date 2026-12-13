import test from 'node:test';
import assert from 'node:assert/strict';
import en from './en.js';
import zh from './zh.js';
import th from './th.js';
import { t, toggleLang, normalizeLangs, joinBi, translateError, DEFAULT_LANGS } from './index.js';
import { PHRASES } from './phrases.js';
import { hasPhrase, tx, formatHomeBlurb } from './content.js';
import { HOME_BLURB_DEFAULT, isDefaultHomeBlurb, HOME_BLURB_MAX } from './home-blurb.js';

const langs = { en, zh, th };

test('zh and th dictionaries have every English UI key, and no extras', () => {
  const ek = Object.keys(en);
  for (const name of ['zh', 'th']) {
    const d = langs[name];
    const missing = ek.filter((k) => d[k] == null || !String(d[k]).trim());
    const extra = Object.keys(d).filter((k) => en[k] == null);
    assert.deepEqual(missing, [], `${name} missing keys: ${missing.slice(0, 8).join(', ')}`);
    assert.deepEqual(extra, [], `${name} extra keys: ${extra.slice(0, 8).join(', ')}`);
  }
});

test('language chip toggle: add, replace second, never leave zero', () => {
  assert.deepEqual(toggleLang(['en'], 'zh'), ['en', 'zh']);
  assert.deepEqual(toggleLang(['en', 'zh'], 'th'), ['en', 'th']);
  assert.deepEqual(toggleLang(['en', 'zh'], 'zh'), ['en']);
  assert.deepEqual(toggleLang(['en'], 'en'), ['en']);
  assert.deepEqual(toggleLang(['zh', 'th'], 'en'), ['zh', 'en']);
  assert.deepEqual(normalizeLangs(['xx', 'en', 'zh', 'th']), ['en', 'zh']);
  assert.deepEqual(normalizeLangs(null), ['en']);
});

test('t() joins bilingual strings with a slash, in tap order', () => {
  assert.equal(t('drama.goal', ['en']), 'GOAL!');
  assert.equal(t('drama.goal', ['zh']), '入門！');
  assert.equal(t('drama.goal', ['en', 'zh']), 'GOAL! / 入門！');
  assert.equal(t('drama.goal', ['zh', 'th']).includes(' / '), true);
  assert.equal(t('home.drinkTitle', ['en']), 'Drink Responsibly');
  assert.match(t('home.blurb', ['zh']), /派對/);
  assert.equal(t('game.gate', ['zh']), '射龍門');
});

test('translateError maps known player-facing English errors', () => {
  assert.match(translateError('Pick Male or Female for every player.', ['zh']), /男/);
  assert.match(translateError('Add at least 2 player names.', ['zh']), /2/);
  assert.equal(translateError('Some unknown custom error', ['zh']), 'Some unknown custom error');
});

test('content phrases: every phrase has zh and th; unknown text stays as typed', () => {
  const missing = [];
  for (const [enText, rec] of Object.entries(PHRASES)) {
    if (!rec?.zh || !String(rec.zh).trim()) missing.push(`zh:${enText}`);
    if (!rec?.th || !String(rec.th).trim()) missing.push(`th:${enText}`);
  }
  assert.equal(missing.length, 0, `incomplete phrases: ${missing.slice(0, 6).join(' | ')}`);
  assert.equal(tx('This custom admin drink is unique xyz', ['zh', 'th']), 'This custom admin drink is unique xyz');
  assert.equal(hasPhrase('Everyone'), true);
});

test('home blurb: default is translated; custom English is shown as typed unless zh/th filled', () => {
  assert.equal(isDefaultHomeBlurb({}), true);
  assert.equal(isDefaultHomeBlurb({ en: HOME_BLURB_DEFAULT, zh: '', th: '' }), true);
  assert.equal(HOME_BLURB_MAX >= 120, true);
  const custom = { en: 'Custom house line!', zh: '', th: '', isDefault: false };
  assert.equal(formatHomeBlurb(custom, ['zh']), 'Custom house line!');
  assert.equal(formatHomeBlurb({ ...custom, zh: '自訂中文' }, ['zh', 'en']), '自訂中文 / Custom house line!');
  assert.equal(formatHomeBlurb({ isDefault: true }, ['en']), t('home.blurb', ['en']));
});
