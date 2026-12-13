// Automation → Campaigns and Chat Bots.
// Each pane is a list plus an inline editor panel: no modal, so the form stays
// usable on a phone and never fights the dashboard's z-index.
import { useEffect, useMemo, useState } from 'react';
import {
  Bot, Megaphone, Plus, Send, Trash2, Pencil, X, Users, RefreshCw,
} from 'lucide-react';
import { whatsappAutomationAPI } from '../../services/api';
import {
  Pane, Field, INPUT, SELECT, TEXTAREA, Status, Empty, Loading, Toggle, timeAgo, when, prettyPhone,
  useLoader, useAction, Flash, Busy, useNow, countdown,
} from './ui';

// ── Campaigns ───────────────────────────────────────────────────────────────

const emptyCampaign = { name: '', template_id: '', audience_tag: '', scheduled_at: '' };

/**
 * `scheduled_at` arrives as a UTC ISO string. A datetime-local input speaks wall
 * time, so slicing the ISO would show (and then re-save) the schedule shifted by
 * the browser's offset — every edit would move the send earlier.
 */
const toLocalInput = (value) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (part) => String(part).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

/**
 * The list answers with the campaign's own columns; the detail read answers
 * with the same numbers under the names this screen reads. One reader for both,
 * so the bar in the table and the bar in the panel cannot disagree.
 */
const campaignNumbers = (row) => {
  const total = Number(row?.total ?? row?.recipients ?? 0);
  const sent = Number(row?.sent || 0);
  const delivered = Number(row?.delivered || 0);
  const failed = Number(row?.failed || 0);
  const skipped = Number(row?.skipped || 0);
  const read = Number(row?.read ?? row?.read_count ?? 0);
  const queued = Number(row?.queued || 0);
  const done = sent + failed + skipped;
  return {
    total, sent, delivered, failed, skipped, read, queued, done,
    pct: total ? Math.min(100, Math.round((done / total) * 100)) : 0,
  };
};

const ProgressBar = ({ row }) => {
  const n = campaignNumbers(row);
  if (!n.total) return <span className="gl-muted" style={{ fontSize: 12 }}>Not queued</span>;

  const tone = n.failed && !n.sent
    ? 'var(--gl-error)'
    : n.done >= n.total ? 'var(--gl-success)' : 'var(--gl-accent)';

  return (
    <div style={{ minWidth: 140 }}>
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={n.pct}
        aria-label={`${n.done} of ${n.total} processed`}
        style={{ height: 6, borderRadius: 'var(--gl-r-pill)', background: 'var(--gl-line)', overflow: 'hidden' }}
      >
        <div style={{ width: `${n.pct}%`, height: '100%', background: tone, transition: 'width var(--gl-normal) var(--gl-ease)' }} />
      </div>
      <div className="gl-muted" style={{ fontSize: 11, marginTop: 4 }}>
        {n.done}/{n.total} · {n.delivered} delivered{n.read ? ` · ${n.read} read` : ''}
      </div>
    </div>
  );
};

const RECIPIENT_FILTERS = [
  { value: '', label: 'All' },
  { value: 'failed', label: 'Failed' },
  { value: 'queued', label: 'Waiting' },
  { value: 'sent', label: 'Sent' },
  { value: 'delivered', label: 'Delivered' },
  { value: 'read', label: 'Read' },
  { value: 'skipped', label: 'Skipped' },
];

/**
 * Who got what, and why the rest did not. The row list is the reason the
 * campaign engine exists: before it, a half-failed run could only report a
 * number, never a name.
 */
const CampaignDetail = ({ id, onClose }) => {
  const [filter, setFilter] = useState('');
  const detail = useLoader(() => whatsappAutomationAPI.campaigns.get(id), []);
  const people = useLoader(() => whatsappAutomationAPI.campaigns.recipients(id, filter), [filter]);

  const campaign = detail.data;
  const numbers = campaignNumbers(campaign || {});
  const recipients = people.data?.rows || [];
  const sending = campaign?.status === 'sending';

  // Same rhythm as the table: ask again while the runner is working.
  useEffect(() => {
    if (!sending) return undefined;
    const timer = setInterval(() => {
      detail.reload(true);
      people.reload(true);
    }, 3000);
    return () => clearInterval(timer);
  }, [sending, detail.reload, people.reload]);

  const stats = [
    ['Total', numbers.total, false],
    ['Waiting', numbers.queued, false],
    ['Sent', numbers.sent, false],
    ['Delivered', numbers.delivered, false],
    ['Read', numbers.read, false],
    ['Failed', numbers.failed, true],
  ];

  return (
    <div className="gl-panel">
      <div className="gl-panel-head">
        <div>
          <span className="gl-eyebrow">Recipients · {campaign?.template_name || 'campaign'}</span>
          <h4 className="gl-h3" style={{ fontSize: 15 }}>{campaign?.name || 'Campaign'}</h4>
        </div>
        <button type="button" className="gl-btn gl-btn-ghost gl-btn-sm" onClick={onClose}><X size={14} /> Close</button>
      </div>

      {(detail.error || people.error) && (
        <p className="gl-help" style={{ color: 'var(--gl-error)' }}>{detail.error || people.error}</p>
      )}

      <div className="gl-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))' }}>
        {stats.map(([label, value, alarm]) => (
          <div key={label}>
            <span className="gl-eyebrow">{label}</span>
            <div style={{ fontSize: 20, fontWeight: 800, color: alarm && value ? 'var(--gl-error)' : 'var(--gl-ink-strong)' }}>{value}</div>
          </div>
        ))}
      </div>

      <ProgressBar row={campaign || {}} />

      {campaign?.last_error ? (
        <p className="gl-help" style={{ color: 'var(--gl-error)' }}>{campaign.last_error}</p>
      ) : null}

      <div className="gl-row" style={{ gap: 6, flexWrap: 'wrap' }}>
        {RECIPIENT_FILTERS.map((option) => (
          <button
            key={option.value || 'all'}
            type="button"
            className={`gl-btn gl-btn-sm ${filter === option.value ? 'gl-btn-primary' : 'gl-btn-ghost'}`}
            onClick={() => setFilter(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>

      {people.loading && !recipients.length ? <Loading /> : recipients.length === 0 ? (
        <Empty icon={Users} title="Nobody in this group" body="Nothing has been queued yet, or nothing matches this filter." />
      ) : (
        <div className="gl-table-wrap">
          <table className="gl-table">
            <thead>
              <tr>
                <th>Contact</th>
                <th>Status</th>
                <th>Detail</th>
                <th>Last change</th>
              </tr>
            </thead>
            <tbody>
              {recipients.map((row) => (
                <tr key={row._id}>
                  <td>
                    <div style={{ fontWeight: 700, color: 'var(--gl-ink-strong)' }}>{row.name || 'Unnamed'}</div>
                    <div className="gl-muted" style={{ fontSize: 11 }}>{prettyPhone(row.phone)}</div>
                  </td>
                  <td><Status value={row.status} /></td>
                  <td className="gl-muted" style={{ fontSize: 12 }}>
                    {row.error || (row.sent_at ? `Sent ${when(row.sent_at)}` : '—')}
                  </td>
                  <td className="gl-muted" style={{ fontSize: 11 }}>{timeAgo(row.updated_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};


export const CampaignsPane = ({ templates, connected }) => {
  const { data, loading, error, reload } = useLoader(() => whatsappAutomationAPI.campaigns.list());
  const { busy, flash, setFlash, run } = useAction();
  const [draft, setDraft] = useState(null);
  const [confirmSend, setConfirmSend] = useState(null);
  const [openId, setOpenId] = useState(null);

  const rows = data || [];
  const approved = (templates || []).filter((row) => row.status === 'APPROVED');
  const selectable = approved.length ? approved : (templates || []);
  const sendingCount = rows.filter((row) => row.status === 'sending').length;
  const scheduledCount = rows.filter((row) => row.status === 'scheduled').length;
  // A parked campaign is read in seconds; an idle list does not need a tick.
  const now = useNow(scheduledCount ? 1000 : 60000);

  /**
   * The run happens in the server, not in this tab, so the counters move whether
   * or not this screen is open. While anything is sending, ask again: slowly
   * enough to stay quiet, often enough to look alive.
   */
  useEffect(() => {
    if (!sendingCount) return undefined;
    const timer = setInterval(() => reload(true), 3000);
    return () => clearInterval(timer);
  }, [sendingCount, reload]);

  const startNew = () => setDraft({ ...emptyCampaign, template_id: selectable[0]?._id || '' });
  const startEdit = (row) => setDraft({
    id: row._id,
    name: row.name || '',
    template_id: row.template_id || '',
    audience_tag: row.audience_tag || '',
    scheduled_at: toLocalInput(row.scheduled_at),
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

  /**
   * Preview, then queue. The preview is what makes the confirm honest: it says
   * how many contacts the tag selects and whether the template is in a state
   * Meta will accept, before anything is written.
   */
  const send = async (row) => {
    setConfirmSend(null);

    const check = await run(() => whatsappAutomationAPI.campaigns.preview(row._id));
    const info = check?.data;
    if (!info) return;

    if (!info.audience && !info.already_queued) {
      setFlash({
        tone: 'bad',
        text: `No contact matches ${row.audience_tag ? `the tag "${row.audience_tag}"` : 'this audience'}`,
      });
      return;
    }

    const answer = await run(() => whatsappAutomationAPI.campaigns.send(row._id));
    if (!answer) return;

    setFlash({
      tone: info.warning ? 'bad' : 'ok',
      text: info.warning ? `${answer.message} — ${info.warning}` : (answer.message || 'Queued'),
    });
    reload(true);
  };

  const cancel = async (row) => {
    const answer = await run(() => whatsappAutomationAPI.campaigns.cancel(row._id));
    if (answer) {
      setFlash({ tone: 'ok', text: answer.message || 'Campaign stopped' });
      reload(true);
    }
  };

  const retry = async (row) => {
    const answer = await run(() => whatsappAutomationAPI.campaigns.retry(row._id));
    if (answer) {
      setFlash({ tone: 'ok', text: answer.message || 'Retrying' });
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
      description="Send one approved template to a group of contacts. The send is queued and drained in the background, so you can watch it land — and stop it — without holding this screen open."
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

      {openId && <CampaignDetail id={openId} onClose={() => setOpenId(null)} />}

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
                <th>Progress</th>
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
                      {row.status === 'scheduled' && row.scheduled_at
                        ? ` · sends in ${countdown(new Date(row.scheduled_at).getTime() - now)}`
                        : ''}
                    </div>
                  </td>
                  <td className="gl-muted" style={{ fontSize: 12 }}>{row.template_name || '—'}</td>
                  <td><ProgressBar row={row} /></td>
                  <td className="is-num" style={{ color: row.failed ? 'var(--gl-error)' : undefined }}>{row.failed}</td>
                  <td>
                    <Status value={row.status} />
                    {row.status === 'scheduled' && row.scheduled_at && (
                      <div className="gl-muted" style={{ fontSize: 11, marginTop: 2 }}>{when(row.scheduled_at)}</div>
                    )}
                  </td>
                  <td>
                    <div className="gl-row" style={{ gap: 4, justifyContent: 'flex-end' }}>
                      {confirmSend === row._id ? (
                        <>
                          <button type="button" className="gl-btn gl-btn-primary gl-btn-sm" onClick={() => send(row)} disabled={busy}>
                            <Busy busy={busy} /> Confirm
                          </button>
                          <button type="button" className="gl-btn gl-btn-ghost gl-btn-sm" onClick={() => setConfirmSend(null)}>No</button>
                        </>
                      ) : row.status === 'sending' || row.status === 'scheduled' ? (
                        <button
                          type="button"
                          className="gl-btn gl-btn-ghost gl-btn-sm"
                          onClick={() => cancel(row)}
                          disabled={busy}
                          title={row.status === 'scheduled' ? 'Take this campaign off the schedule' : 'Stop this campaign'}
                        >
                          <X size={13} /> {row.status === 'scheduled' ? 'Unschedule' : 'Stop'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="gl-btn gl-btn-ghost gl-btn-sm"
                          onClick={() => setConfirmSend(row._id)}
                          disabled={!row.template_id}
                          title={row.template_id ? 'Queue this campaign now' : 'Attach a template first'}
                        >
                          <Send size={13} /> Send
                        </button>
                      )}
                      {row.status !== 'sending' && (row.failed || 0) > 0 && (
                        <button type="button" className="gl-btn gl-btn-ghost gl-btn-sm" onClick={() => retry(row)} disabled={busy} title="Retry the failed recipients" aria-label={`Retry the failed recipients of ${row.name}`}>
                          <RefreshCw size={13} />
                        </button>
                      )}
                      <button type="button" className="gl-btn gl-btn-ghost gl-btn-sm" onClick={() => setOpenId(row._id)} title="Who received this" aria-label={`Who received ${row.name}`}>
                        <Users size={13} />
                      </button>
                      <button type="button" className="gl-btn gl-btn-ghost gl-btn-sm" onClick={() => startEdit(row)} disabled={row.status === 'sending'} aria-label={`Edit ${row.name}`}><Pencil size={13} /></button>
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
