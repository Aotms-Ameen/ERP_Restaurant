// SERVER-ONLY: gather optional admin-stored zh/th overlays for the public config.
import { q } from '../db.js';
import { getDrinksI18n } from '../settings.js';

function put(map, en, zh, th) {
  const key = String(en || '').trim();
  if (!key) return;
  const rec = { zh: (zh || '').trim(), th: (th || '').trim() };
  if (!rec.zh && !rec.th) return;
  map[key] = rec;
}

export async function getContentI18n() {
  const map = {};
  try {
    const i18n = await getDrinksI18n();
    for (const [en, rec] of Object.entries(i18n || {})) put(map, en, rec?.zh, rec?.th);
  } catch { /* settings table may be mid-migrate */ }
  try {
    const [what, who, where, surprises, human] = await Promise.all([
      q('SELECT text, zh, th FROM bank_what WHERE coalesce(zh,\'\') <> \'\' OR coalesce(th,\'\') <> \'\''),
      q('SELECT label, text, zh_label, th_label, zh, th FROM bank_who'),
      q('SELECT name, zh, th FROM bank_where WHERE coalesce(zh,\'\') <> \'\' OR coalesce(th,\'\') <> \'\''),
      q('SELECT text, zh, th FROM surprise_items WHERE coalesce(zh,\'\') <> \'\' OR coalesce(th,\'\') <> \'\''),
      q('SELECT text, zh, th FROM human_items WHERE coalesce(zh,\'\') <> \'\' OR coalesce(th,\'\') <> \'\''),
    ]);
    for (const r of what.rows) put(map, r.text, r.zh, r.th);
    for (const r of who.rows) {
      put(map, r.label, r.zh_label, r.th_label);
      put(map, r.text, r.zh, r.th);
    }
    for (const r of where.rows) put(map, r.name, r.zh, r.th);
    for (const r of surprises.rows) put(map, r.text, r.zh, r.th);
    for (const r of human.rows) put(map, r.text, r.zh, r.th);
  } catch { /* columns may not exist on a stale replica during rollout */ }
  return map;
}
