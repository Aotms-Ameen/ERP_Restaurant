// Automation → Chat Bots.
// Each pane is a list plus an inline editor panel: no modal, so the form stays
// usable on a phone and never fights the dashboard's z-index.
//
// Campaigns used to live here. They were moved to `features/campaigns` when the
// module was ported from AOTMS, so this file now holds the bots alone.
import { useMemo, useState } from 'react';
import { Bot, Plus, Trash2, Pencil, X, Users } from 'lucide-react';
import { whatsappAutomationAPI } from '../../services/api';
import {
  Pane, Field, INPUT, SELECT, TEXTAREA, Status, Empty, Loading, Toggle,
  useLoader, useAction, Flash, Busy,
} from './ui';

// ── Chat bots ───────────────────────────────────────────────────────────────

const emptyBot = { name: '', trigger_type: 'keyword', keyword: '', reply: '', enabled: true };

const TRIGGERS = [
  { value: 'keyword', label: 'Keyword match' },
  { value: 'any', label: 'Any message (fallback)' },
  { value: 'new_contact', label: 'First message from a new contact' },
];

export const ChatBotsPane = () => {
  const { data, loading, error, reload } = useLoader(() => whatsappAutomationAPI.bots.list());
  const { busy, flash, setFlash, run } = useAction();
  const [draft, setDraft] = useState(null);

  const rows = data || [];
  const enabledCount = useMemo(() => rows.filter((row) => row.enabled).length, [rows]);

  const startNew = () => setDraft({ ...emptyBot });
  const startEdit = (row) => setDraft({ ...emptyBot, ...row, id: row._id });

  const save = async () => {
    if (!draft.name.trim() || !draft.reply.trim()) {
      setFlash({ tone: 'bad', text: 'A bot needs a name and a reply' });
      return;
    }
    const payload = {
      name: draft.name.trim(),
      trigger_type: draft.trigger_type,
      keyword: draft.keyword.trim(),
      reply: draft.reply,
      enabled: Boolean(draft.enabled),
    };
    const result = await run(
      () => (draft.id ? whatsappAutomationAPI.bots.update(draft.id, payload) : whatsappAutomationAPI.bots.create(payload)),
      draft.id ? 'Bot updated' : 'Bot created',
    );
    if (result) { setDraft(null); reload(true); }
  };

  const toggle = (row) => run(async () => {
    await whatsappAutomationAPI.bots.update(row._id, { enabled: !row.enabled });
    await reload(true);
  });

  const remove = (row) => run(async () => {
    await whatsappAutomationAPI.bots.remove(row._id);
    await reload(true);
  }, 'Bot deleted');

  return (
    <Pane
      eyebrow="Replies"
      title="Chat bots"
      description="Deterministic replies that run before the AI assistant. A keyword bot answers whenever the message contains its keyword."
      actions={<button type="button" className="gl-btn gl-btn-primary" onClick={startNew}><Plus size={15} /> New bot</button>}
    >
      <Flash flash={flash} onDismiss={() => setFlash(null)} />

      <p className="gl-help">{enabledCount} of {rows.length} bots active. Bots only fire while auto-reply is on and WhatsApp is connected.</p>

      {draft && (
        <div className="gl-panel">
          <div className="gl-panel-head">
            <div>
              <span className="gl-eyebrow">{draft.id ? 'Editing' : 'New bot'}</span>
              <h4 className="gl-h3" style={{ fontSize: 15 }}>{draft.name || 'Untitled bot'}</h4>
            </div>
            <button type="button" className="gl-btn gl-btn-ghost gl-btn-sm" onClick={() => setDraft(null)}><X size={14} /> Close</button>
          </div>

          <div className="gl-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
            <Field label="Bot name">
              <input className={INPUT} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="Opening hours" />
            </Field>
            <Field label="When">
              <select className={SELECT} value={draft.trigger_type} onChange={(e) => setDraft({ ...draft, trigger_type: e.target.value })}>
                {TRIGGERS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
              </select>
            </Field>
            {draft.trigger_type === 'keyword' && (
              <Field label="Keyword" help="Matched case-insensitively anywhere in the message.">
                <input className={INPUT} value={draft.keyword} onChange={(e) => setDraft({ ...draft, keyword: e.target.value })} placeholder="timing" />
              </Field>
            )}
          </div>

          <Field label="Reply">
            <textarea className={TEXTAREA} rows={3} value={draft.reply} onChange={(e) => setDraft({ ...draft, reply: e.target.value })} placeholder="We are open 11:00 to 23:00 every day." />
          </Field>

          <Toggle
            checked={Boolean(draft.enabled)}
            onChange={(next) => setDraft({ ...draft, enabled: next })}
            label="Bot is active"
            help="Turn off to keep the reply without firing it."
          />

          <div className="gl-row" style={{ gap: 8, justifyContent: 'flex-end' }}>
            <button type="button" className="gl-btn gl-btn-secondary" onClick={() => setDraft(null)}>Cancel</button>
            <button type="button" className="gl-btn gl-btn-primary" onClick={save} disabled={busy}><Busy busy={busy} /> Save bot</button>
          </div>
        </div>
      )}

      {loading && !rows.length ? <Loading /> : error ? (
        <Empty icon={Bot} title="Could not load bots" body={error} />
      ) : rows.length === 0 && !draft ? (
        <Empty
          icon={Bot}
          title="No chat bots yet"
          body="A keyword bot is the cheapest way to answer “what are your timings?” instantly."
          action={<button type="button" className="gl-btn gl-btn-primary gl-btn-sm" onClick={startNew}><Plus size={14} /> New bot</button>}
        />
      ) : (
        <div className="gl-stack" style={{ gap: 8 }}>
          {rows.map((row) => (
            <div key={row._id} className="gl-card" style={{ padding: 14 }}>
              <div className="gl-row" style={{ justifyContent: 'space-between', gap: 12, alignItems: 'flex-start' }}>
                <div style={{ minWidth: 0 }}>
                  <div className="gl-row" style={{ gap: 8, flexWrap: 'wrap' }}>
                    <span style={{ fontWeight: 800, color: 'var(--gl-ink-strong)', fontSize: 14 }}>{row.name}</span>
                    <Status value={row.enabled ? 'active' : 'closed'} />
                    {row.trigger_type === 'keyword' && row.keyword && (
                      <span className="gl-badge gl-badge--info">“{row.keyword}”</span>
                    )}
                    {row.trigger_type !== 'keyword' && (
                      <span className="gl-badge gl-badge--neutral">{TRIGGERS.find((t) => t.value === row.trigger_type)?.label || row.trigger_type}</span>
                    )}
                  </div>
                  <p className="gl-muted" style={{ fontSize: 12.5, marginTop: 6, whiteSpace: 'pre-wrap' }}>{row.reply}</p>
                  <p className="gl-muted" style={{ fontSize: 11, marginTop: 6 }}>
                    <Users size={11} style={{ display: 'inline', marginRight: 4 }} />
                    {row.hits} {row.hits === 1 ? 'reply' : 'replies'} sent
                  </p>
                </div>
                <div className="gl-row" style={{ gap: 4, flexShrink: 0 }}>
                  <button type="button" className="gl-btn gl-btn-ghost gl-btn-sm" onClick={() => toggle(row)}>
                    {row.enabled ? 'Pause' : 'Activate'}
                  </button>
                  <button type="button" className="gl-btn gl-btn-ghost gl-btn-sm" onClick={() => startEdit(row)} aria-label={`Edit ${row.name}`}><Pencil size={13} /></button>
                  <button type="button" className="gl-btn gl-btn-ghost gl-btn-sm" onClick={() => remove(row)} aria-label={`Delete ${row.name}`}><Trash2 size={13} style={{ color: 'var(--gl-error)' }} /></button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </Pane>
  );
};
