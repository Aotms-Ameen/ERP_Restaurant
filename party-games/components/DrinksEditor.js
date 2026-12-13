'use client';
import { useEffect, useState } from 'react';
import { api } from './api';
import { DRINK_CATEGORIES } from '@/lib/content';

// Global chicken-out drink options (apply to all games).
export default function DrinksEditor() {
  const [drinks, setDrinks] = useState(null);
  const [i18nLines, setI18nLines] = useState({}); // cat -> {zh: text, th: text} same line order as drinks
  const [msg, setMsg] = useState('');
  useEffect(() => {
    api('/api/drinks').then((d) => {
      const lines = Object.fromEntries(Object.entries(d.drinks).map(([k, v]) => [k, v.join('\n')]));
      setDrinks(lines);
      const map = d.i18n || {};
      const next = {};
      for (const [k, v] of Object.entries(d.drinks)) {
        next[k] = {
          zh: v.map((en) => map[en]?.zh || '').join('\n'),
          th: v.map((en) => map[en]?.th || '').join('\n'),
        };
      }
      setI18nLines(next);
    }).catch(() => {});
  }, []);
  if (!drinks) return null;
  async function save() {
    setMsg('');
    try {
      const body = Object.fromEntries(DRINK_CATEGORIES.map((c) => [c.id, (drinks[c.id] || '').split('\n')]));
      const i18n = {};
      for (const c of DRINK_CATEGORIES) {
        const ens = (body[c.id] || []).map((x) => x.trim()).filter(Boolean);
        const zhs = (i18nLines[c.id]?.zh || '').split('\n');
        const ths = (i18nLines[c.id]?.th || '').split('\n');
        ens.forEach((en, i) => {
          const zh = (zhs[i] || '').trim();
          const th = (ths[i] || '').trim();
          if (zh || th) i18n[en] = { zh, th };
        });
      }
      body.i18n = i18n;
      await api('/api/drinks', { method: 'PUT', body });
      setMsg('Saved ✓ (applies to all games)');
    } catch (e) { setMsg(e.message); }
  }
  return (
    <details className="panel" data-section="drinks">
      <summary style={{ fontWeight: 800 }}>🐔 Chicken-out drinks (global)</summary>
      <p className="count">One option per line. A random option from the picked category is shown when someone chickens out.</p>
      {DRINK_CATEGORIES.map((c) => (
        <label className="field" key={c.id}>{c.emoji} {c.name}
          <textarea className="input" name={`drinks-${c.id}`} value={drinks[c.id] || ''} onChange={(e) => setDrinks({ ...drinks, [c.id]: e.target.value })} />
          <textarea className="input" name={`drinks-${c.id}-zh`} placeholder="中文 (optional, same line order)" value={i18nLines[c.id]?.zh || ''} onChange={(e) => setI18nLines({ ...i18nLines, [c.id]: { ...(i18nLines[c.id] || {}), zh: e.target.value } })} />
          <textarea className="input" name={`drinks-${c.id}-th`} placeholder="ไทย (optional, same line order)" value={i18nLines[c.id]?.th || ''} onChange={(e) => setI18nLines({ ...i18nLines, [c.id]: { ...(i18nLines[c.id] || {}), th: e.target.value } })} />
        </label>
      ))}
      <button className="btn btn-primary" style={{ marginTop: 10 }} data-act="save-drinks" onClick={save}>Save drinks</button>
      {msg && <p className="count" data-drinks-msg>{msg}</p>}
    </details>
  );
}
