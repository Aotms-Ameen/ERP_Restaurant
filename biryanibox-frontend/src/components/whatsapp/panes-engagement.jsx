// Automation → Templates, Campaigns, Chat Bots.
// Each pane is a list plus an inline editor panel: no modal, so the form stays
// usable on a phone and never fights the dashboard's z-index.
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot, Megaphone, Plus, Send, Trash2, Pencil, X, MessageSquare, Users, RefreshCw,
} from 'lucide-react';
import { whatsappAutomationAPI } from '../../services/api';
import {
  Pane, Field, INPUT, SELECT, TEXTAREA, Status, Empty, Loading, Toggle, timeAgo,
  useLoader, useAction, Flash, Busy,
} from './ui';

// ── Templates ───────────────────────────────────────────────────────────────

const emptyTemplate = { name: '', category: 'MARKETING', language: 'en', header: '', body: '', footer: '', variables: '', status: 'draft' };

const countPlaceholders = (body) => (String(body).match(/\{\{\s*\d+\s*\}\}/g) || []).length;

export const TemplatesPane = ({ connected }) => {
  const { data, loading, error, reload } = useLoader(() => whatsappAutomationAPI.templates.list());
  const { busy, flash, setFlash, run } = useAction();
  const [draft, setDraft] = useState(null);

  const rows = data || [];

  /**
   * Templates are authored in Meta's own panel, so an empty library on a
   * connected number means "not pulled yet", not "none exist". The button
   * below pulls on demand; the effect after it pulls once on open.
   */
  const sync = async () => {
    const answer = await run(async () => {
      const response = await whatsappAutomationAPI.templates.sync();
      await reload(true);
      return response;
    });
    if (answer?.message) setFlash({ tone: 'ok', text: answer.message });
  };

  const pulled = useRef(false);
  useEffect(() => {
    if (!connected || pulled.current || loading || error || rows.length > 0) return;
    pulled.current = true;
    sync();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connected, loading, error, rows.length]);

  const startNew = () => setDraft({ ...emptyTemplate });
  const startEdit = (row) => setDraft({
    id: row._id,
    name: row.name || '',
    category: row.category || 'MARKETING',
    language: row.language || 'en',
    header: row.header || '',
    body: row.body || '',
    footer: row.footer || '',
    variables: (row.variables || []).join(', '),
    status: row.status || 'draft',
  });

  const save = async () => {
    const payload = {
      name: draft.name.trim(),
      category: draft.category,
      language: draft.language.trim() || 'en',
      header: draft.header,
      body: draft.body,
      footer: draft.footer,
      // `{{1}}` etc. are filled by position at send time, so only the names the
      // operator typed are kept — blank entries would send empty strings.
      variables: draft.variables.split(',').map((part) => part.trim()).filter(Boolean),
      status: draft.status,
    };
    if (!payload.name || !payload.body) {
      setFlash({ tone: 'bad', text: 'A template needs a name and a body' });
      return;
    }
    const result = await run(
      () => (draft.id ? whatsappAutomationAPI.templates.update(draft.id, payload) : whatsappAutomationAPI.templates.create(payload)),
      draft.id ? 'Template updated' : 'Template saved',
    );
    if (result) { setDraft(null); reload(true); }
  };

  const remove = (row) => run(async () => {
    await whatsappAutomationAPI.templates.remove(row._id);
    setDraft(null);
    await reload(true);
  }, 'Template deleted');

  const placeholders = draft ? countPlaceholders(draft.body) : 0;

  return (
    <Pane
      eyebrow="Message library"
      title="Templates"
      description="Reusable WhatsApp messages. Meta reviews a template before it can be sent to customers, so the library here is pulled from your WhatsApp account."
      actions={
        <div className="gl-row" style={{ gap: 8 }}>
          <button
            type="button"
            className="gl-btn gl-btn-secondary"
            onClick={sync}
            disabled={busy || !connected}
            title={connected ? 'Pull the templates saved in your WhatsApp account' : 'Connect the WhatsApp number first'}
          >
            {busy ? <Busy busy /> : <RefreshCw size={15} />} Sync from Meta
          </button>
          <button type="button" className="gl-btn gl-btn-primary" onClick={startNew}><Plus size={15} /> New template</button>
        </div>
      }
    >
      <Flash flash={flash} onDismiss={() => setFlash(null)} />

      {draft && (
        <div className="gl-panel">
          <div className="gl-panel-head">
            <div>
              <span className="gl-eyebrow">{draft.id ? 'Editing' : 'New template'}</span>
              <h4 className="gl-h3" style={{ fontSize: 15 }}>{draft.name || 'Untitled template'}</h4>
            </div>
            <button type="button" className="gl-btn gl-btn-ghost gl-btn-sm" onClick={() => setDraft(null)}><X size={14} /> Close</button>
          </div>

          <div className="gl-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))' }}>
            <Field label="Template name" help="Lowercase with underscores, e.g. weekend_offer">
              <input className={INPUT} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="weekend_offer" />
            </Field>
            <Field label="Category">
              <select className={SELECT} value={draft.category} onChange={(e) => setDraft({ ...draft, category: e.target.value })}>
                <option value="MARKETING">Marketing</option>
                <option value="UTILITY">Utility</option>
                <option value="AUTHENTICATION">Authentication</option>
              </select>
            </Field>
            <Field label="Language">
              <input className={INPUT} value={draft.language} onChange={(e) => setDraft({ ...draft, language: e.target.value })} placeholder="en" />
            </Field>
            <Field label="Status">
              <select className={SELECT} value={draft.status} onChange={(e) => setDraft({ ...draft, status: e.target.value })}>
                <option value="draft">Draft</option>
                <option value="pending">Pending review</option>
                <option value="approved">Approved</option>
                <option value="rejected">Rejected</option>
              </select>
            </Field>
          </div>

          <Field label="Header (optional)">
            <input className={INPUT} value={draft.header} onChange={(e) => setDraft({ ...draft, header: e.target.value })} placeholder="Biryani Box" />
          </Field>

          <Field label="Body" help={placeholders ? `${placeholders} placeholder${placeholders > 1 ? 's' : ''} detected — list a name for each below.` : 'Use {{1}}, {{2}} for values filled at send time.'}>
            <textarea className={TEXTAREA} rows={4} value={draft.body} onChange={(e) => setDraft({ ...draft, body: e.target.value })} placeholder={'Hi {{1}}, our weekend biryani offer is live.'} />
          </Field>

          <div className="gl-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))' }}>
            <Field label="Variables" help="Comma separated, in placeholder order. 'name' is filled with the contact's name.">
              <input className={INPUT} value={draft.variables} onChange={(e) => setDraft({ ...draft, variables: e.target.value })} placeholder="name, order_id" />
            </Field>
            <Field label="Footer (optional)">
              <input className={INPUT} value={draft.footer} onChange={(e) => setDraft({ ...draft, footer: e.target.value })} placeholder="Reply STOP to opt out" />
            </Field>
          </div>

          <div className="gl-row" style={{ gap: 8, justifyContent: 'flex-end' }}>
            <button type="button" className="gl-btn gl-btn-secondary" onClick={() => setDraft(null)}>Cancel</button>
            <button type="button" className="gl-btn gl-btn-primary" onClick={save} disabled={busy}>
              <Busy busy={busy} /> Save template
            </button>
          </div>
        </div>
      )}

      {loading && !rows.length ? <Loading /> : error ? (
        <Empty icon={MessageSquare} title="Could not load templates" body={error} />
      ) : rows.length === 0 && !draft ? (
        <Empty
          icon={MessageSquare}
          title={connected ? 'No templates yet' : 'Connect WhatsApp to load templates'}
          body={connected
            ? 'Templates are written in Meta’s own panel. Press Sync from Meta and they appear here, without retyping them.'
            : 'Save your first template, then attach it to a campaign.'}
          action={
            <div className="gl-row" style={{ gap: 8, justifyContent: 'center' }}>
              {connected && (
                <button type="button" className="gl-btn gl-btn-primary gl-btn-sm" onClick={sync} disabled={busy}>
                  {busy ? <Busy busy /> : <RefreshCw size={14} />} Sync from Meta
                </button>
              )}
              <button type="button" className="gl-btn gl-btn-secondary gl-btn-sm" onClick={startNew}><Plus size={14} /> New template</button>
            </div>
          }
        />
      ) : (
        <div className="gl-table-wrap">
          <table className="gl-table">
            <thead>
              <tr>
                <th>Template</th>
                <th>Category</th>
                <th>Language</th>
                <th>Status</th>
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row._id}>
                  <td>
                    <div style={{ fontWeight: 700, color: 'var(--gl-ink-strong)' }}>{row.name}</div>
                    <div className="gl-muted" style={{ fontSize: 11, marginTop: 2, maxWidth: 420, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {row.body}
                    </div>
                  </td>
                  <td className="gl-muted" style={{ fontSize: 12 }}>{row.category}</td>
                  <td className="gl-mono" style={{ fontSize: 12 }}>{row.language}</td>
                  <td><Status value={row.status} /></td>
                  <td>
                    <div className="gl-row" style={{ gap: 4, justifyContent: 'flex-end' }}>
                      <button type="button" className="gl-btn gl-btn-ghost gl-btn-sm" onClick={() => startEdit(row)} aria-label={`Edit ${row.name}`}><Pencil size={13} /></button>
                      <button type="button" className="gl-btn gl-btn-ghost gl-btn-sm" onClick={() => remove(row)} aria-label={`Delete ${row.name}`}><Trash2 size={13} style={{ color: 'var(--gl-error)' }} /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Pane>
  );
};

// ── Campaigns ───────────────────────────────────────────────────────────────

const emptyCampaign = { name: '', template_id: '', audience_tag: '', scheduled_at: '' };

export const CampaignsPane = ({ templates, connected }) => {
  const { data, loading, error, reload } = useLoader(() => whatsappAutomationAPI.campaigns.list());
  const { busy, flash, setFlash, run } = useAction();
  const [draft, setDraft] = useState(null);
  const [confirmSend, setConfirmSend] = useState(null);

  const rows = data || [];
  const approved = (templates || []).filter((row) => row.status === 'approved');
  const selectable = approved.length ? approved : (templates || []);

  const startNew = () => setDraft({ ...emptyCampaign, template_id: selectable[0]?._id || '' });
  const startEdit = (row) => setDraft({
    id: row._id,
    name: row.name || '',
    template_id: row.template_id || '',
    audience_tag: row.audience_tag || '',
    scheduled_at: row.scheduled_at ? String(row.scheduled_at).slice(0, 16) : '',
  });

  const save = async () => {
    if (!draft.name.trim()) { setFlash({ tone: 'bad', text: 'Give the campaign a name' }); return; }
    const payload = {
      name: draft.name.trim(),
      template_id: draft.template_id || null,
      audience_tag: draft.audience_tag.trim(),
      scheduled_at: draft.scheduled_at ? new Date(draft.scheduled_at).toISOString() : null,
    };
    const result = await run(
      () => (draft.id ? whatsappAutomationAPI.campaigns.update(draft.id, payload) : whatsappAutomationAPI.campaigns.create(payload)),
      draft.id ? 'Campaign updated' : 'Campaign created',
    );
    if (result) { setDraft(null); reload(true); }
  };

  const send = async (row) => {
    const result = await run(() => whatsappAutomationAPI.campaigns.send(row._id));
    setConfirmSend(null);
    if (result) {
      const failed = result.failed || 0;
      setFlash({ tone: failed ? 'bad' : 'ok', text: `${result.recipients} recipients · ${result.delivered} delivered${failed ? ` · ${failed} failed — ${result.error || ''}` : ''}` });
      reload(true);
    }
  };

  const remove = (row) => run(async () => {
    await whatsappAutomationAPI.campaigns.remove(row._id);
    await reload(true);
  }, 'Campaign deleted');

  return (
    <Pane
      eyebrow="Outbound"
      title="Campaigns"
      description="Send one approved template to a group of contacts. Delivery counts come from Meta's own answer, so a half-failed run says so."
      actions={<button type="button" className="gl-btn gl-btn-primary" onClick={startNew}><Plus size={15} /> New campaign</button>}
    >
      <Flash flash={flash} onDismiss={() => setFlash(null)} />

      {!connected && (
        <p className="gl-help" style={{ color: '#b45309' }}>
          WhatsApp is not connected — campaigns can be prepared now and sent after the number is verified.
        </p>
      )}

      {draft && (
        <div className="gl-panel">
          <div className="gl-panel-head">
            <div>
              <span className="gl-eyebrow">{draft.id ? 'Editing' : 'New campaign'}</span>
              <h4 className="gl-h3" style={{ fontSize: 15 }}>{draft.name || 'Untitled campaign'}</h4>
            </div>
            <button type="button" className="gl-btn gl-btn-ghost gl-btn-sm" onClick={() => setDraft(null)}><X size={14} /> Close</button>
          </div>

          <div className="gl-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
            <Field label="Campaign name">
              <input className={INPUT} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="Diwali offer" />
            </Field>
            <Field label="Template" help={selectable.length ? undefined : 'Save a template first.'}>
              <select className={SELECT} value={draft.template_id} onChange={(e) => setDraft({ ...draft, template_id: e.target.value })}>
                <option value="">— none —</option>
                {selectable.map((row) => (
                  <option key={row._id} value={row._id}>{row.name} · {row.status}</option>
                ))}
              </select>
            </Field>
            <Field label="Audience tag" help="Leave blank to reach every saved contact.">
              <input className={INPUT} value={draft.audience_tag} onChange={(e) => setDraft({ ...draft, audience_tag: e.target.value })} placeholder="vip" />
            </Field>
            <Field label="Schedule (optional)">
              <input className={INPUT} type="datetime-local" value={draft.scheduled_at} onChange={(e) => setDraft({ ...draft, scheduled_at: e.target.value })} />
            </Field>
          </div>

          <div className="gl-row" style={{ gap: 8, justifyContent: 'flex-end' }}>
            <button type="button" className="gl-btn gl-btn-secondary" onClick={() => setDraft(null)}>Cancel</button>
            <button type="button" className="gl-btn gl-btn-primary" onClick={save} disabled={busy}><Busy busy={busy} /> Save campaign</button>
          </div>
        </div>
      )}

      {loading && !rows.length ? <Loading /> : error ? (
        <Empty icon={Megaphone} title="Could not load campaigns" body={error} />
      ) : rows.length === 0 && !draft ? (
        <Empty
          icon={Megaphone}
          title="No campaigns yet"
          body="Create one, attach a template and send it to your contact list."
          action={<button type="button" className="gl-btn gl-btn-primary gl-btn-sm" onClick={startNew}><Plus size={14} /> New campaign</button>}
        />
      ) : (
        <div className="gl-table-wrap">
          <table className="gl-table">
            <thead>
              <tr>
                <th>Campaign</th>
                <th>Template</th>
                <th className="is-num">Delivered</th>
                <th className="is-num">Failed</th>
                <th>Status</th>
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row._id}>
                  <td>
                    <div style={{ fontWeight: 700, color: 'var(--gl-ink-strong)' }}>{row.name}</div>
                    <div className="gl-muted" style={{ fontSize: 11, marginTop: 2 }}>
                      {row.audience_tag ? `Tag: ${row.audience_tag}` : 'All contacts'} · {timeAgo(row.created_at)}
                    </div>
                  </td>
                  <td className="gl-muted" style={{ fontSize: 12 }}>{row.template_name || '—'}</td>
                  <td className="is-num">{row.delivered}{row.recipients ? ` / ${row.recipients}` : ''}</td>
                  <td className="is-num" style={{ color: row.failed ? 'var(--gl-error)' : undefined }}>{row.failed}</td>
                  <td><Status value={row.status} /></td>
                  <td>
                    <div className="gl-row" style={{ gap: 4, justifyContent: 'flex-end' }}>
                      {confirmSend === row._id ? (
                        <>
                          <button type="button" className="gl-btn gl-btn-primary gl-btn-sm" onClick={() => send(row)} disabled={busy}>
                            <Busy busy={busy} /> Confirm
                          </button>
                          <button type="button" className="gl-btn gl-btn-ghost gl-btn-sm" onClick={() => setConfirmSend(null)}>No</button>
                        </>
                      ) : (
                        <button
                          type="button"
                          className="gl-btn gl-btn-ghost gl-btn-sm"
                          onClick={() => setConfirmSend(row._id)}
                          disabled={!row.template_id}
                          title={row.template_id ? 'Send this campaign now' : 'Attach a template first'}
                        >
                          <Send size={13} /> Send
                        </button>
                      )}
                      <button type="button" className="gl-btn gl-btn-ghost gl-btn-sm" onClick={() => startEdit(row)} aria-label={`Edit ${row.name}`}><Pencil size={13} /></button>
                      <button type="button" className="gl-btn gl-btn-ghost gl-btn-sm" onClick={() => remove(row)} aria-label={`Delete ${row.name}`}><Trash2 size={13} style={{ color: 'var(--gl-error)' }} /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Pane>
  );
};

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
