'use client';
import { useEffect, useState } from 'react';
import { api } from '@/components/api';

export default function HomeBlurbPanel() {
  const [d, setD] = useState({ en: '', zh: '', th: '', isDefault: true, defaultText: '', max: 200 });
  const [msg, setMsg] = useState('');
  useEffect(() => { api('/api/admin/home').then(setD).catch((e) => setMsg(e.message)); }, []);
  async function save(body, ok) {
    setMsg('');
    try { setD(await api('/api/admin/home', { method: 'PUT', body })); setMsg(ok); } catch (e) { setMsg(e.message); }
  }
  return (
    <section className="panel" data-section="home-blurb">
      <h3>Drink Responsibly</h3>
      <p className="count">Home-page heading is always “Drink Responsibly” (translated). The body text is editable. Leave English as the default and the other fields empty to keep automatic translations. Custom English is shown as typed unless you also fill Chinese or Thai.</p>
      <label className="field">English (default “{d.defaultText}”)
        <textarea className="input" name="home-blurb-en" maxLength={d.max || 200} rows={3} value={d.en} onChange={(e) => setD({ ...d, en: e.target.value })} />
      </label>
      <label className="field">中文 (optional)
        <textarea className="input" name="home-blurb-zh" maxLength={d.max || 200} rows={3} value={d.zh || ''} onChange={(e) => setD({ ...d, zh: e.target.value })} />
      </label>
      <label className="field">ไทย (optional)
        <textarea className="input" name="home-blurb-th" maxLength={d.max || 200} rows={3} value={d.th || ''} onChange={(e) => setD({ ...d, th: e.target.value })} />
      </label>
      {msg && <p className={msg.startsWith('Saved') || msg.startsWith('Reset') ? 'ok' : 'error'}>{msg}</p>}
      <div className="row" style={{ marginTop: 12, gap: 8 }}>
        <button className="btn btn-primary" data-act="save-home-blurb" onClick={() => save({ en: d.en, zh: d.zh, th: d.th }, 'Saved ✓')}>Save</button>
        <button className="btn btn-ghost" data-act="reset-home-blurb" onClick={() => save({ reset: true }, 'Reset to defaults ✓')}>Reset to defaults</button>
      </div>
    </section>
  );
}
