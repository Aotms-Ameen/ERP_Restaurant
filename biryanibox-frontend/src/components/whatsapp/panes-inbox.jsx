// Automation → Inbox, AI Assistant, Analytics.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft, Bot, CheckCheck, Inbox, MessageSquare, Send, Sparkles, User, BarChart3, RefreshCw,
} from 'lucide-react';
import { whatsappAutomationAPI } from '../../services/api';
import {
  Pane, Field, INPUT, SELECT, TEXTAREA, Status, Empty, Loading, Toggle, Kpi,
  useLoader, useAction, Flash, Busy, timeAgo, when, prettyPhone,
} from './ui';

// ── Inbox ───────────────────────────────────────────────────────────────────

const FILTERS = [
  { value: '', label: 'All' },
  { value: 'open', label: 'Open' },
  { value: 'closed', label: 'Closed' },
];

/** One bubble. Failed sends keep their reason instead of a delivery tick. */
const Bubble = ({ message }) => {
  const outbound = message.direction === 'out';
  return (
    <div style={{ display: 'flex', justifyContent: outbound ? 'flex-end' : 'flex-start', marginBottom: 8 }}>
      <div
        style={{
          maxWidth: '82%', padding: '8px 12px', borderRadius: 14,
          background: outbound ? 'var(--gl-accent-soft)' : '#fff',
          border: `1px solid ${outbound ? 'var(--gl-accent-line)' : 'var(--gl-line)'}`,
          fontSize: 13, lineHeight: 1.5, color: 'var(--gl-ink-strong)', whiteSpace: 'pre-wrap', wordBreak: 'break-word',
        }}
      >
        {message.message_type === 'ai' && (
          <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--gl-accent-hover)', marginBottom: 4 }}>
            <Sparkles size={10} style={{ display: 'inline', marginRight: 3 }} /> Assistant
          </div>
        )}
        {message.body}
        <div className="gl-row" style={{ gap: 6, justifyContent: 'flex-end', marginTop: 4 }}>
          <span style={{ fontSize: 10, color: 'var(--gl-ink-faint)' }}>{when(message.created_at)}</span>
          {outbound && (
            message.status === 'failed'
              ? <span style={{ fontSize: 10, fontWeight: 700, color: 'var(--gl-error)' }}>not delivered</span>
              : <span className="gl-row" style={{ gap: 3, fontSize: 10, color: 'var(--gl-ink-faint)' }}>
                  <CheckCheck size={11} /> {message.status}
                </span>
          )}
        </div>
        {message.error && (
          <p style={{ fontSize: 10.5, color: '#b91c1c', marginTop: 4 }}>{message.error}</p>
        )}
      </div>
    </div>
  );
};

export const InboxPane = ({ connected }) => {
  const [filter, setFilter] = useState('open');
  const { data, loading, error, reload } = useLoader(() => whatsappAutomationAPI.inbox.list(filter), [filter]);
  const [activeId, setActiveId] = useState(null);
  const [thread, setThread] = useState(null);
  const [threadLoading, setThreadLoading] = useState(false);
  const [text, setText] = useState('');
  const { busy, flash, setFlash, run } = useAction();
  const scroller = useRef(null);

  const rows = data || [];

  const openThread = useCallback(async (id) => {
    setActiveId(id);
    setThreadLoading(true);
    try {
      const answer = await whatsappAutomationAPI.inbox.get(id);
      setThread(answer.data);
      // Opening a thread is reading it.
      if (answer.data?.unread) {
        whatsappAutomationAPI.inbox.markRead(id).catch(() => {});
        reload(true);
      }
    } catch (err) {
      setFlash({ tone: 'bad', text: err.message });
    } finally {
      setThreadLoading(false);
    }
  }, [reload, setFlash]);

  useEffect(() => {
    if (scroller.current) scroller.current.scrollTop = scroller.current.scrollHeight;
  }, [thread]);

  const send = async () => {
    const body = text.trim();
    if (!body) return;
    const result = await run(() => whatsappAutomationAPI.inbox.reply(activeId, body));
    if (result) {
      setText('');
      if (result.delivered === false) setFlash({ tone: 'bad', text: `Saved, but Meta refused it: ${result.error}` });
      openThread(activeId);
      reload(true);
    }
  };

  const askAssistant = async () => {
    const result = await run(() => whatsappAutomationAPI.inbox.aiReply(activeId));
    if (result) {
      if (result.delivered === false) setFlash({ tone: 'bad', text: `Draft saved, not delivered: ${result.error}` });
      else setFlash({ tone: 'ok', text: `Reply written by ${result.provider}` });
      openThread(activeId);
      reload(true);
    }
  };

  const setStatus = async (status) => {
    const result = await run(() => whatsappAutomationAPI.inbox.update(activeId, { status }));
    if (result) openThread(activeId);
  };

  return (
    <Pane
      eyebrow="Conversations"
      title="Inbox"
      description="Every WhatsApp conversation with this restaurant. Replies are sent through your connected number; a send Meta refuses is kept with its reason."
      actions={<button type="button" className="gl-btn gl-btn-secondary gl-btn-sm" onClick={() => reload()}><RefreshCw size={13} /> Refresh</button>}
    >
      <Flash flash={flash} onDismiss={() => setFlash(null)} />

      <div className="gl-row" style={{ gap: 6, flexWrap: 'wrap' }}>
        {FILTERS.map((option) => (
          <button
            key={option.value}
            type="button"
            className={`gl-chip ${filter === option.value ? 'gl-chip--interactive is-active' : 'gl-chip--interactive'}`}
            onClick={() => { setFilter(option.value); setActiveId(null); setThread(null); }}
            aria-pressed={filter === option.value}
          >
            {option.label}
          </button>
        ))}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 320px) minmax(0, 1fr)', gap: 12, alignItems: 'start' }} className="wa-inbox-grid">
        {/* Conversation list */}
        <div className="gl-panel" style={{ padding: 0, overflow: 'hidden', display: activeId ? 'none' : 'block' }}>
          {loading && !rows.length ? <div style={{ padding: 12 }}><Loading /></div>
            : error ? <div style={{ padding: 12 }}><Empty icon={Inbox} title="Could not load the inbox" body={error} /></div>
            : rows.length === 0 ? (
              <div style={{ padding: 12 }}>
                <Empty icon={Inbox} title="No conversations" body="Inbound messages appear here as soon as Meta delivers them to the webhook." />
              </div>
            ) : (
              <div style={{ maxHeight: 560, overflowY: 'auto' }}>
                {rows.map((row) => (
                  <button
                    key={row._id}
                    type="button"
                    onClick={() => openThread(row._id)}
                    style={{
                      display: 'block', width: '100%', textAlign: 'left', padding: '10px 12px',
                      borderBottom: '1px solid var(--gl-line)',
                      background: activeId === row._id ? 'var(--gl-accent-soft)' : 'transparent',
                      cursor: 'pointer',
                    }}
                  >
                    <div className="gl-row" style={{ justifyContent: 'space-between', gap: 8 }}>
                      <span style={{ fontWeight: 700, fontSize: 13, color: 'var(--gl-ink-strong)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {row.contact?.name || prettyPhone(row.contact?.phone)}
                      </span>
                      <span className="gl-muted" style={{ fontSize: 10.5, flexShrink: 0 }}>{timeAgo(row.last_message_at)}</span>
                    </div>
                    <div className="gl-row" style={{ justifyContent: 'space-between', gap: 8, marginTop: 3 }}>
                      <span className="gl-muted" style={{ fontSize: 11.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {row.last_message?.direction === 'out' ? 'You: ' : ''}{row.last_message?.body || 'No messages yet'}
                      </span>
                      {row.unread > 0 && (
                        <span style={{ background: 'var(--gl-accent)', color: '#fff', fontSize: 9, fontWeight: 800, borderRadius: 999, padding: '1px 6px', flexShrink: 0 }}>
                          {row.unread}
                        </span>
                      )}
                    </div>
                  </button>
                ))}
              </div>
            )}
        </div>

        {/* Thread */}
        <div className="gl-panel" style={{ padding: 0, overflow: 'hidden' }}>
          {!activeId ? (
            <div style={{ padding: 24 }}>
              <Empty icon={MessageSquare} title="Pick a conversation" body="Choose a contact on the left to read the thread and reply." />
            </div>
          ) : threadLoading && !thread ? (
            <div style={{ padding: 12 }}><Loading rows={5} /></div>
          ) : thread ? (
            <>
              <div className="gl-panel-head" style={{ borderBottom: '1px solid var(--gl-line)' }}>
                <div style={{ minWidth: 0 }}>
                  <div className="gl-row" style={{ gap: 8 }}>
                    <span style={{ fontWeight: 800, fontSize: 14, color: 'var(--gl-ink-strong)' }}>
                      {thread.contact?.name || 'Unknown contact'}
                    </span>
                    <Status value={thread.status} />
                  </div>
                  <span className="gl-mono" style={{ fontSize: 11, color: 'var(--gl-ink-muted)' }}>{prettyPhone(thread.contact?.phone)}</span>
                </div>
                <div className="gl-row" style={{ gap: 4 }}>
                  <button type="button" className="gl-btn gl-btn-ghost gl-btn-sm wa-back" onClick={() => { setActiveId(null); setThread(null); }}>
                    <ArrowLeft size={13} /> Back
                  </button>
                  <button
                    type="button"
                    className="gl-btn gl-btn-ghost gl-btn-sm"
                    onClick={() => setStatus(thread.status === 'open' ? 'closed' : 'open')}
                  >
                    {thread.status === 'open' ? 'Close' : 'Reopen'}
                  </button>
                </div>
              </div>

              <div ref={scroller} style={{ padding: 14, maxHeight: 400, overflowY: 'auto', background: 'var(--gl-surface-sunken)' }}>
                {(thread.messages || []).map((message) => <Bubble key={message._id} message={message} />)}
                {(!thread.messages || thread.messages.length === 0) && (
                  <p className="gl-muted" style={{ fontSize: 12, textAlign: 'center' }}>No messages in this thread yet.</p>
                )}
              </div>

              <div style={{ padding: 12, borderTop: '1px solid var(--gl-line)' }}>
                {!connected && (
                  <p className="gl-help" style={{ color: '#b45309', marginBottom: 6 }}>
                    WhatsApp is not connected — replies are saved but will not be delivered.
                  </p>
                )}
                <textarea
                  className={TEXTAREA}
                  rows={2}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}
                  placeholder="Type a reply — Enter sends, Shift+Enter adds a line"
                />
                <div className="gl-row" style={{ justifyContent: 'space-between', gap: 8, marginTop: 8 }}>
                  <button type="button" className="gl-btn gl-btn-secondary gl-btn-sm" onClick={askAssistant} disabled={busy}>
                    <Sparkles size={13} /> Suggest with assistant
                  </button>
                  <button type="button" className="gl-btn gl-btn-primary gl-btn-sm" onClick={send} disabled={busy || !text.trim()}>
                    <Busy busy={busy} /> <Send size={13} /> Send
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div style={{ padding: 24 }}><Empty icon={MessageSquare} title="Conversation not found" body="It may have been deleted from another screen." /></div>
          )}
        </div>
      </div>

      {/* The two-column inbox collapses on phones; the thread takes the width. */}
      <style>{`
        @media (max-width: 767px) {
          .wa-inbox-grid { grid-template-columns: minmax(0, 1fr) !important; }
          .wa-inbox-grid > div:first-child { display: ${activeId ? 'none' : 'block'} !important; }
          .wa-inbox-grid > div:last-child { display: ${activeId ? 'block' : 'none'} !important; }
          .wa-back { display: inline-flex !important; }
        }
        @media (min-width: 768px) { .wa-back { display: none !important; } }
      `}</style>
    </Pane>
  );
};

// ── AI assistant ────────────────────────────────────────────────────────────

export const AssistantPane = () => {
  const { data, loading, error, reload } = useLoader(() => whatsappAutomationAPI.getAi());
  const { busy, flash, setFlash, run } = useAction();
  const [draft, setDraft] = useState(null);
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState(null);
  const [asking, setAsking] = useState(false);

  useEffect(() => {
    if (!data?.settings) return;
    setDraft({
      ai_enabled: Boolean(data.settings.ai_enabled),
      auto_reply: Boolean(data.settings.auto_reply),
      business_hours_only: Boolean(data.settings.business_hours_only),
      ai_tone: data.settings.ai_tone || 'friendly',
      greeting: data.settings.greeting || '',
      knowledge: data.settings.knowledge || '',
    });
  }, [data]);

  const save = async () => {
    const result = await run(() => whatsappAutomationAPI.updateSettings(draft), 'Assistant settings saved');
    if (result) reload(true);
  };

  const test = async () => {
    if (!question.trim()) return;
    setAsking(true);
    setAnswer(null);
    try {
      const result = await whatsappAutomationAPI.testAi(question.trim());
      setAnswer(result.data);
    } catch (err) {
      setFlash({ tone: 'bad', text: err.message });
    } finally {
      setAsking(false);
    }
  };

  if (loading && !draft) return <Loading rows={4} />;
  if (error) return <Empty icon={Bot} title="Could not load the assistant" body={error} />;
  if (!draft) return null;

  return (
    <Pane
      eyebrow="Replies"
      title="AI assistant"
      description="Answers routine questions from the facts you write below. With no model key on the server it answers from those facts alone — it never invents a price or an offer."
    >
      <Flash flash={flash} onDismiss={() => setFlash(null)} />

      <div className="gl-row" style={{ gap: 8, flexWrap: 'wrap' }}>
        <span className={`gl-badge gl-badge--${data.configured ? 'success' : 'warning'}`}>
          {data.configured ? `Model: ${data.provider}` : 'Knowledge base only'}
        </span>
        <span className="gl-badge gl-badge--neutral">{data.ai_messages_sent} AI replies sent</span>
        <span className="gl-badge gl-badge--neutral">{data.knowledge_chars} characters of business facts</span>
      </div>

      {!data.configured && (
        <p className="gl-help">
          No OPENAI_API_KEY or OPENROUTER_API_KEY is set on the server, so replies are built from the facts below.
          Add either key to the backend .env to let a model phrase the answers.
        </p>
      )}

      <div className="gl-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))' }}>
        <Toggle
          checked={draft.ai_enabled}
          onChange={(next) => setDraft({ ...draft, ai_enabled: next })}
          label="Assistant answers customers"
          help="When a keyword bot has no match, the assistant writes the reply."
        />
        <Toggle
          checked={draft.auto_reply}
          onChange={(next) => setDraft({ ...draft, auto_reply: next })}
          label="Auto-reply with chat bot rules"
          help="Keyword bots fire even when the assistant is off."
        />
        <Toggle
          checked={draft.business_hours_only}
          onChange={(next) => setDraft({ ...draft, business_hours_only: next })}
          label="Outside hours, promise a callback"
          help="Tell customers the team will reply when the restaurant opens."
        />
      </div>

      <div className="gl-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
        <Field label="Tone">
          <select className={SELECT} value={draft.ai_tone} onChange={(e) => setDraft({ ...draft, ai_tone: e.target.value })}>
            <option value="friendly">Friendly</option>
            <option value="concise">Concise</option>
            <option value="formal">Formal</option>
          </select>
        </Field>
        <Field label="Greeting" help="Prepended to the first reply of a conversation.">
          <input className={INPUT} value={draft.greeting} onChange={(e) => setDraft({ ...draft, greeting: e.target.value })} placeholder="Welcome to Biryani Box!" />
        </Field>
      </div>

      <Field
        label="Business facts"
        help="One fact per line: timings, delivery areas, parking, payment modes, signature dishes. The assistant is only allowed to use these."
      >
        <textarea
          className={TEXTAREA}
          rows={6}
          value={draft.knowledge}
          onChange={(e) => setDraft({ ...draft, knowledge: e.target.value })}
          placeholder={'Open 11:00 to 23:00 every day.\nWe deliver within 6 km of Anna Nagar.\nUPI, cards and cash accepted.\nMutton biryani is the house speciality.'}
        />
      </Field>

      <div className="gl-row" style={{ justifyContent: 'flex-end', gap: 8 }}>
        <button type="button" className="gl-btn gl-btn-primary" onClick={save} disabled={busy}><Busy busy={busy} /> Save settings</button>
      </div>

      <div className="gl-panel">
        <div className="gl-panel-head">
          <div>
            <span className="gl-eyebrow">Try it</span>
            <h4 className="gl-h3" style={{ fontSize: 15 }}>Ask what a customer would ask</h4>
          </div>
        </div>
        <div className="gl-row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <input
            className={INPUT}
            style={{ flex: 1, minWidth: 200 }}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') test(); }}
            placeholder="Do you deliver to Anna Nagar?"
          />
          <button type="button" className="gl-btn gl-btn-secondary" onClick={test} disabled={asking || !question.trim()}>
            {asking ? <Busy busy /> : <Sparkles size={14} />} Ask
          </button>
        </div>

        {answer && (
          <div style={{ marginTop: 12, padding: 12, borderRadius: 'var(--gl-r-md)', background: 'var(--gl-surface-sunken)', border: '1px solid var(--gl-line)' }}>
            <div className="gl-row" style={{ gap: 8, marginBottom: 6 }}>
              <span className={`gl-badge gl-badge--${answer.degraded ? 'warning' : 'success'}`}>
                {answer.configured ? answer.provider : 'knowledge base'}
              </span>
              {answer.degraded && <span className="gl-help">The model did not answer — this came from your facts instead.</span>}
            </div>
            <p style={{ fontSize: 13, lineHeight: 1.6, color: 'var(--gl-ink-strong)', whiteSpace: 'pre-wrap' }}>{answer.reply}</p>
            {answer.detail && <p className="gl-help" style={{ marginTop: 6 }}>{answer.detail}</p>}
          </div>
        )}
      </div>
    </Pane>
  );
};

// ── Analytics ───────────────────────────────────────────────────────────────

const WINDOWS = [7, 30, 90];

export const AnalyticsPane = () => {
  const [days, setDays] = useState(30);
  const { data, loading, error, reload } = useLoader(() => whatsappAutomationAPI.analytics(days), [days]);

  const totals = data?.totals;
  const series = useMemo(() => data?.series || [], [data]);
  const peak = useMemo(
    () => series.reduce((max, point) => Math.max(max, point.inbound, point.outbound), 0) || 1,
    [series],
  );

  const bars = useMemo(() => {
    const counts = data?.status_breakdown || {};
    const total = Object.values(counts).reduce((sum, value) => sum + value, 0) || 1;
    return Object.entries(counts).map(([status, count]) => ({ status, count, pct: Math.round((count / total) * 100) }));
  }, [data]);

  if (loading && !data) return <Loading rows={5} />;
  if (error) return <Empty icon={BarChart3} title="Could not load analytics" body={error} />;

  return (
    <Pane
      eyebrow="Numbers"
      title="Analytics"
      description="WhatsApp traffic for this restaurant. Counts come from messages stored by the webhook and receipts Meta sends back."
      actions={
        <div className="gl-row" style={{ gap: 4 }}>
          {WINDOWS.map((value) => (
            <button
              key={value}
              type="button"
              className={`gl-chip gl-chip--interactive ${days === value ? 'is-active' : ''}`}
              onClick={() => setDays(value)}
              aria-pressed={days === value}
            >
              {value}d
            </button>
          ))}
          <button type="button" className="gl-btn gl-btn-ghost gl-btn-sm" onClick={() => reload()} aria-label="Refresh analytics"><RefreshCw size={13} /></button>
        </div>
      }
    >
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
        <Kpi label="Received" value={totals?.inbound ?? 0} icon={Inbox} ink="var(--gl-info)" soft="var(--gl-info-soft)" />
        <Kpi label="Sent" value={totals?.outbound ?? 0} icon={Send} ink="var(--gl-accent-hover)" soft="var(--gl-accent-soft)" />
        <Kpi label="Delivered" value={`${totals?.delivery_rate ?? 0}%`} icon={CheckCheck} ink="#15803d" soft="var(--gl-success-soft)" />
        <Kpi label="Open chats" value={totals?.open_conversations ?? 0} icon={MessageSquare} ink="var(--gl-ink-strong)" soft="var(--gl-surface-sunken)" />
        <Kpi label="Unread" value={totals?.unread ?? 0} icon={Bot} ink="#b45309" soft="var(--gl-warning-soft)" />
        <Kpi label="Contacts" value={totals?.contacts ?? 0} icon={User} ink="var(--gl-ink-strong)" soft="var(--gl-surface-sunken)" />
      </div>

      <div className="gl-panel">
        <div className="gl-panel-head">
          <div>
            <span className="gl-eyebrow">Last {data?.window_days || days} days</span>
            <h4 className="gl-h3" style={{ fontSize: 15 }}>Messages per day</h4>
          </div>
          <div className="gl-row" style={{ gap: 12 }}>
            <span className="gl-row" style={{ gap: 4, fontSize: 11 }}><span style={{ width: 8, height: 8, borderRadius: 2, background: 'var(--gl-info)' }} /> Received</span>
            <span className="gl-row" style={{ gap: 4, fontSize: 11 }}><span style={{ width: 8, height: 8, borderRadius: 2, background: 'var(--gl-accent)' }} /> Sent</span>
          </div>
        </div>

        {series.every((point) => point.inbound === 0 && point.outbound === 0) ? (
          <Empty icon={BarChart3} title="No traffic in this window" body="Send or receive a message and the chart fills in." />
        ) : (
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: 3, height: 150 }}>
            {series.map((point) => (
              <div
                key={point.day}
                style={{ flex: 1, height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', gap: 2 }}
                title={`${point.day} · ${point.inbound} received · ${point.outbound} sent`}
              >
                <div style={{ height: `${(point.outbound / peak) * 100}%`, background: 'var(--gl-accent)', borderRadius: '2px 2px 0 0', minHeight: point.outbound ? 2 : 0 }} />
                <div style={{ height: `${(point.inbound / peak) * 100}%`, background: 'var(--gl-info)', borderRadius: '2px 2px 0 0', minHeight: point.inbound ? 2 : 0 }} />
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="gl-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))' }}>
        <div className="gl-panel">
          <div className="gl-panel-head">
            <div>
              <span className="gl-eyebrow">Outbound</span>
              <h4 className="gl-h3" style={{ fontSize: 15 }}>Delivery status</h4>
            </div>
          </div>
          {bars.length === 0 ? (
            <p className="gl-muted" style={{ fontSize: 12 }}>Nothing sent in this window yet.</p>
          ) : (
            <div className="gl-stack" style={{ gap: 10 }}>
              {bars.map(({ status, count, pct }) => (
                <div key={status}>
                  <div className="gl-row" style={{ justifyContent: 'space-between', marginBottom: 4 }}>
                    <span style={{ fontSize: 12, fontWeight: 700, textTransform: 'capitalize', color: 'var(--gl-ink-strong)' }}>{status}</span>
                    <span className="gl-muted" style={{ fontSize: 11 }}>{count} · {pct}%</span>
                  </div>
                  <div style={{ height: 6, borderRadius: 999, background: 'var(--gl-surface-sunken)' }}>
                    <div style={{ height: '100%', width: `${pct}%`, borderRadius: 999, background: status === 'failed' ? 'var(--gl-error)' : 'var(--gl-accent)' }} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="gl-panel">
          <div className="gl-panel-head">
            <div>
              <span className="gl-eyebrow">Campaigns</span>
              <h4 className="gl-h3" style={{ fontSize: 15 }}>Outbound batches</h4>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Kpi label="Total" value={data?.campaigns?.total ?? 0} />
            <Kpi label="Sent" value={data?.campaigns?.sent ?? 0} ink="#15803d" soft="var(--gl-success-soft)" />
            <Kpi label="Delivered" value={data?.campaigns?.delivered ?? 0} ink="var(--gl-accent-hover)" soft="var(--gl-accent-soft)" />
            <Kpi label="Failed" value={data?.campaigns?.failed ?? 0} ink="#b91c1c" soft="var(--gl-error-soft)" />
          </div>
        </div>

        <div className="gl-panel">
          <div className="gl-panel-head">
            <div>
              <span className="gl-eyebrow">Automation</span>
              <h4 className="gl-h3" style={{ fontSize: 15 }}>Bots & templates</h4>
            </div>
          </div>
          <div className="gl-stack" style={{ gap: 8 }}>
            {(data?.templates_by_status || []).map((row) => (
              <div key={row.status} className="gl-row" style={{ justifyContent: 'space-between' }}>
                <Status value={row.status} />
                <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--gl-ink-strong)' }}>{row.count}</span>
              </div>
            ))}
            {(!data?.templates_by_status || data.templates_by_status.length === 0) && (
              <p className="gl-muted" style={{ fontSize: 12 }}>No templates saved yet.</p>
            )}
            {(data?.top_bots || []).length > 0 && <div style={{ height: 1, background: 'var(--gl-line)', margin: '4px 0' }} />}
            {(data?.top_bots || []).map((bot) => (
              <div key={bot.name} className="gl-row" style={{ justifyContent: 'space-between' }}>
                <span style={{ fontSize: 12, color: 'var(--gl-ink-strong)', fontWeight: 600 }}>{bot.name}</span>
                <span className="gl-muted" style={{ fontSize: 11 }}>{bot.hits} hits</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </Pane>
  );
};
