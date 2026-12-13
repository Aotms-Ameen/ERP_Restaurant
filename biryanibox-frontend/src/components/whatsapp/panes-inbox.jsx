// Automation → Inbox, AI Assistant, Analytics.
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft, Bot, Check, CheckCheck, FileText, Image as ImageIcon, Inbox, MessageSquare, Paperclip, Send, Sparkles, User, BarChart3, RefreshCw, Search, X,
} from 'lucide-react';
import { whatsappAutomationAPI } from '../../services/api';
import {
  Pane, Field, INPUT, SELECT, TEXTAREA, Status, Empty, Loading, Toggle, Kpi,
  useLoader, useAction, Flash, Busy, timeAgo, when, prettyPhone,
} from './ui';

// ── Inbox ───────────────────────────────────────────────────────────────────

const FILTERS = [
  { value: '', label: 'All' },
  { value: 'unread', label: 'Unread' },
  { value: 'read', label: 'Read' },
];

/**
 * What the conversation list says for a message whose body is empty because it
 * was a file. The stored body is the caption alone, so the list needs its own
 * word for the kind.
 */
const KIND_LABELS = {
  image: 'Photo',
  video: 'Video',
  audio: 'Voice message',
  document: 'Document',
  sticker: 'Sticker',
  location: 'Location',
  contacts: 'Contact card',
  reaction: 'Reaction',
};

/** True when there are bytes behind this bubble that can be opened. */
const hasAttachment = (message) => Boolean(message.media_id || message.media_path);

/**
 * A file inside a bubble. The address is minted per view and expires in
 * minutes, so it is asked for once when the bubble appears and never reused:
 * the token that would let anyone fetch it directly stays on the server.
 */
const MediaAttachment = ({ message }) => {
  const [link, setLink] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    whatsappAutomationAPI.inbox.media(message._id)
      .then((answer) => { if (alive) setLink(answer.data); })
      .catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, [message._id]);

  if (failed) return <span className="wa-media wa-media--down">The attachment could not be opened.</span>;
  if (!link?.url) return <span className="wa-media wa-media--loading">Opening the attachment…</span>;

  if (link.kind === 'image' || link.kind === 'sticker') {
    return <img className="wa-media wa-media--image" src={link.url} alt={link.name || 'Attachment'} loading="lazy" />;
  }
  if (link.kind === 'video') {
    return <video className="wa-media wa-media--video" src={link.url} controls preload="metadata" />;
  }
  if (link.kind === 'audio') {
    return <audio className="wa-media wa-media--audio" src={link.url} controls preload="metadata" />;
  }

  return (
    <a className="wa-media wa-media--file" href={link.url} target="_blank" rel="noreferrer">
      <FileText size={13} />
      <span>{link.name || 'Open the file'}</span>
    </a>
  );
};

/** One bubble. Failed sends keep their reason instead of a delivery tick. */
const Bubble = ({ message }) => {
  const outbound = message.direction === 'out';
  return (
    <div style={{ display: 'flex', justifyContent: outbound ? 'flex-end' : 'flex-start', marginBottom: 8 }}>
      <div
        className="wa-bubble"
        style={{
          background: outbound ? 'var(--gl-accent-soft)' : 'var(--gl-surface)',
          border: `1px solid ${outbound ? 'var(--gl-accent-line)' : 'var(--gl-line)'}`,
          boxShadow: 'var(--gl-shadow-1)',
        }}
      >
        {message.message_type === 'ai' && (
          <div style={{ fontSize: 9.5, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--gl-accent-hover)', marginBottom: 4 }}>
            <Sparkles size={10} style={{ display: 'inline', marginRight: 3 }} /> Assistant
          </div>
        )}
        {/* A file opens in place of the word for it; anything this deployment
            cannot reach falls back to a quiet label rather than a broken box. */}
        {hasAttachment(message) ? (
          <MediaAttachment message={message} />
        ) : (
          message.message_type === 'media' && (
            <div className="gl-row" style={{ gap: 5, marginBottom: 3, color: 'var(--gl-ink-muted)', flexWrap: 'nowrap' }}>
              <Paperclip size={11} />
              <span style={{ fontSize: 9.5, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase' }}>attachment</span>
            </div>
          )
        )}
        {message.body}
        <div className="gl-row" style={{ gap: 6, justifyContent: 'flex-end', flexWrap: 'nowrap', marginTop: 4 }}>
          <span style={{ fontSize: 9.5, color: 'var(--gl-ink-faint)' }}>{when(message.created_at)}</span>
          {outbound && (
            message.status === 'failed'
              ? <span style={{ fontSize: 9.5, fontWeight: 800, color: 'var(--gl-error)' }}>not delivered</span>
              : <span
                  className="gl-row"
                  title={`The customer's phone reports: ${message.status}`}
                  style={{
                    gap: 3,
                    flexWrap: 'nowrap',
                    fontSize: 9.5,
                    textTransform: 'capitalize',
                    color: message.status === 'read' ? 'var(--gl-info)' : 'var(--gl-ink-faint)',
                  }}
                >
                  {message.status === 'sent' ? <Check size={12} /> : <CheckCheck size={12} />} {message.status}
                </span>
          )}
        </div>
        {message.error && (
          <p style={{ fontSize: 10.5, color: 'var(--gl-error)', marginTop: 4 }}>{message.error}</p>
        )}
      </div>
    </div>
  );
};

/** Two letters for the avatar; empty when the contact has no name yet. */
const initials = (value) => String(value || '')
  .trim()
  .split(/\s+/)
  .filter(Boolean)
  .slice(0, 2)
  .map((word) => word[0])
  .join('')
  .toUpperCase();

const dayKey = (value) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toISOString().slice(0, 10);
};

/** Today / Yesterday / the date, so a thread that spans days stays readable. */
const dayLabel = (value) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  if (dayKey(value) === dayKey(new Date())) return 'Today';
  if (dayKey(value) === dayKey(new Date(Date.now() - 86400000))) return 'Yesterday';
  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
};

/**
 * One row of the contact column: who wrote, what they last said, their number,
 * and how many of their messages nobody has read. Everything the operator
 * scans before opening a thread, and nothing that needs the thread to be
 * loaded first.
 */
const ConversationRow = ({ row, active, onOpen }) => {
  const letters = initials(row.contact?.name);

  return (
    <button
      type="button"
      onClick={onOpen}
      aria-current={active ? 'true' : undefined}
      className={`wa-conv ${active ? 'is-active' : ''}`}
    >
      <span className="gl-row" style={{ gap: 10, flexWrap: 'nowrap', alignItems: 'flex-start' }}>
        <span className={`wa-avatar ${row.unread > 0 ? 'wa-avatar--accent' : ''}`}>
          {letters || <User size={14} />}
        </span>
        <span style={{ minWidth: 0, flex: 1 }}>
          <span className="gl-row" style={{ gap: 8, justifyContent: 'space-between', flexWrap: 'nowrap' }}>
            <span style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--gl-ink-strong)', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {row.contact?.name || prettyPhone(row.contact?.phone)}
            </span>
            <span style={{ fontSize: 9.5, color: 'var(--gl-ink-faint)', flexShrink: 0 }}>{timeAgo(row.last_message_at)}</span>
          </span>
          <span style={{ display: 'block', fontSize: 11.5, color: 'var(--gl-ink-muted)', marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {row.last_message?.direction === 'out' ? 'You: ' : ''}{row.last_message?.body || KIND_LABELS[row.last_message?.kind] || 'No messages yet'}
          </span>
          <span className="gl-row" style={{ gap: 6, marginTop: 4, flexWrap: 'nowrap' }}>
            <span className="gl-mono" style={{ fontSize: 10 }}>{prettyPhone(row.contact?.phone)}</span>
            {row.status === 'closed' && (
              <span style={{ fontSize: 9, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'var(--gl-ink-faint)' }}>closed</span>
            )}
            {row.unread > 0 && <span className="wa-unread" style={{ marginLeft: 'auto' }}>{row.unread}</span>}
          </span>
        </span>
      </span>
    </button>
  );
};

/** Meta's own ceiling for pictures, video and voice notes. */
const MAX_FILE_BYTES = 16 * 1024 * 1024;

/** A filename the picker chose, described the way a person reads it. */
const fileSize = (bytes) => {
  const value = Number(bytes) || 0;
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${Math.round(value / 1024)} KB`;
  return `${(value / (1024 * 1024)).toFixed(1)} MB`;
};

export const InboxPane = ({ connected }) => {
  // The inbox opens on everything: filtering to "open" first hid closed
  // threads the operator had deliberately reopened on another device.
  const [filter, setFilter] = useState('');
  const [search, setSearch] = useState('');
  // One fetch for the whole list; the chips now ask about read state, which the
  // API does not filter on, and a page is at most 200 rows anyway.
  const { data, loading, error, reload } = useLoader(() => whatsappAutomationAPI.inbox.list(''), []);
  const [activeId, setActiveId] = useState(null);
  const [thread, setThread] = useState(null);
  const [threadLoading, setThreadLoading] = useState(false);
  const [text, setText] = useState('');
  const [typingSent, setTypingSent] = useState(false);
  const { busy, flash, setFlash, run } = useAction();
  const scroller = useRef(null);
  const area = useRef(null);
  const picker = useRef(null);
  // The file waiting to go out with the draft, if one was chosen.
  const [attachment, setAttachment] = useState(null);
  /** When we last told Meta an operator was typing; it drops the bubble on its own. */
  const announced = useRef(0);

  const rows = useMemo(() => data || [], [data]);

  // The list is one page of at most 200 rows, so searching and filtering it
  // here answers before a round trip would.
  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();

    return rows.filter((row) => {
      const count = Number(row.unread) || 0;
      if (filter === 'unread' && count === 0) return false;
      if (filter === 'read' && count > 0) return false;
      if (!term) return true;

      return String(row.contact?.name || '').toLowerCase().includes(term)
        || String(row.contact?.phone || '').includes(term)
        || String(row.last_message?.body || '').toLowerCase().includes(term);
    });
  }, [rows, search, filter]);

  /**
   * "typing…" in the customer's chat, throttled to one announcement every 20
   * seconds because Meta keeps the bubble up for about 25. The read receipt
   * that precedes it is posted by the API when the thread opens.
   */
  const announceTyping = () => {
    if (!activeId) return;

    const now = Date.now();
    if (now - announced.current < 20000) return;
    announced.current = now;

    whatsappAutomationAPI.inbox.typing(activeId)
      .then(() => setTypingSent(true))
      .catch(() => {});
  };

  // The "customer sees typing…" line is an acknowledgement, not a state.
  useEffect(() => {
    if (!typingSent) return undefined;
    const timer = setTimeout(() => setTypingSent(false), 4000);
    return () => clearTimeout(timer);
  }, [typingSent]);

  const unread = useMemo(
    () => rows.reduce((sum, row) => sum + (Number(row.unread) || 0), 0),
    [rows],
  );

  const openThread = useCallback(async (id) => {
    setActiveId(id);
    setThread(null);
    setThreadLoading(true);
    // A new thread has not been announced as typing yet.
    announced.current = 0;
    setTypingSent(false);
    // A file belongs to one thread: switching cuts it loose rather than
    // attaching it to whoever gets opened next.
    setAttachment(null);
    if (picker.current) picker.current.value = '';
    try {
      const answer = await whatsappAutomationAPI.inbox.get(id);
      setThread(answer.data);
      // Opening a thread is reading it: the badge clears here and the receipt
      // that turns the customer's ticks blue is posted by the same call.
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

  const closeThread = () => { setActiveId(null); setThread(null); };

  // A thread opens at its newest message, the way a chat app does.
  useEffect(() => {
    const node = scroller.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [thread]);

  // The field grows with the draft instead of hiding the second line behind a
  // scrollbar; 132px is where it stops growing and starts scrolling.
  useEffect(() => {
    const node = area.current;
    if (!node) return;
    node.style.height = 'auto';
    node.style.height = `${Math.min(node.scrollHeight, 132)}px`;
  }, [text, activeId]);

  const send = async () => {
    const body = text.trim();
    if (!body && !attachment) return;

    // A file is sent as media, with whatever was typed as its caption; text
    // alone goes down the reply path.
    const answer = attachment
      ? await run(() => whatsappAutomationAPI.inbox.sendMedia(activeId, attachment, body))
      : await run(() => whatsappAutomationAPI.inbox.reply(activeId, body));

    if (!answer) return;

    // The route answers { success, data } and `run` hands back the whole body,
    // so the delivery verdict sits one level down.
    const result = answer.data || {};

    setText('');
    setAttachment(null);
    if (picker.current) picker.current.value = '';
    if (result.delivered === false) setFlash({ tone: 'bad', text: `Saved, but Meta refused it: ${result.error}` });
    openThread(activeId);
    reload(true);
  };

  /** The picker's answer: one file, held until Send, never uploaded on choose. */
  const pick = (event) => {
    const chosen = event.target.files?.[0] || null;
    if (chosen && chosen.size > MAX_FILE_BYTES) {
      setFlash({ tone: 'bad', text: 'Files are limited to 16 MB.' });
      event.target.value = '';
      return;
    }
    setAttachment(chosen);
    area.current?.focus();
  };

  const askAssistant = async () => {
    const answer = await run(() => whatsappAutomationAPI.inbox.aiReply(activeId));
    if (answer) {
      const result = answer.data || {};
      if (result.delivered === false) setFlash({ tone: 'bad', text: `Draft saved, not delivered: ${result.error}` });
      else setFlash({ tone: 'ok', text: `Reply written by ${result.provider || 'the assistant'}` });
      openThread(activeId);
      reload(true);
    }
  };

  const setStatus = async (status) => {
    const result = await run(() => whatsappAutomationAPI.inbox.update(activeId, { status }));
    if (result) openThread(activeId);
  };

  return (
    <div className={`wa-inbox gl-panel ${activeId ? 'is-open' : ''}`}>
      {/* Contacts — who is waiting, what they said, how long ago. */}
      <section className="wa-inbox__pane wa-inbox__pane--list" aria-label="Conversations">
        <div className="wa-inbox__top">
          <div className="gl-row" style={{ justifyContent: 'space-between', gap: 8, flexWrap: 'nowrap' }}>
            <div className="gl-row" style={{ gap: 6, minWidth: 0, flexWrap: 'nowrap' }}>
              <span style={{ fontSize: 13, fontWeight: 800, color: 'var(--gl-ink-strong)' }}>Inbox</span>
              <span className="gl-badge gl-badge--neutral">{rows.length}</span>
              {unread > 0 && <span className="gl-badge gl-badge--accent">{unread} unread</span>}
            </div>
            <button
              type="button"
              className="gl-btn gl-btn-ghost gl-btn-sm"
              onClick={() => reload()}
              aria-label="Refresh conversations"
              style={{ padding: '0 6px' }}
            >
              <RefreshCw size={13} />
            </button>
          </div>

          <div style={{ position: 'relative', marginTop: 9 }}>
            <Search
              size={13}
              style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--gl-ink-faint)' }}
            />
            <input
              className={INPUT}
              style={{ paddingLeft: 30, height: 34, fontSize: 12.5 }}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search a name or number"
              aria-label="Search conversations"
            />
          </div>

          <div className="gl-row" style={{ gap: 5, marginTop: 9, flexWrap: 'nowrap' }}>
            {FILTERS.map((option) => (
              <button
                key={option.value}
                type="button"
                className={`gl-chip gl-chip--interactive ${filter === option.value ? 'is-active' : ''}`}
                onClick={() => setFilter(option.value)}
                aria-pressed={filter === option.value}
                style={{ height: 26, fontSize: 11.5 }}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        <div className="wa-inbox__scroll">
          {loading && !rows.length ? (
            <div style={{ padding: 12 }}><Loading /></div>
          ) : error ? (
            <div style={{ padding: 12 }}><Empty icon={Inbox} title="Could not load the inbox" body={error} /></div>
          ) : visible.length === 0 ? (
            <div style={{ padding: 12 }}>
              <Empty
                icon={Inbox}
                title={search ? 'No match' : 'No conversations'}
                body={search
                  ? 'No name, number or message in this view matches that search.'
                  : 'Inbound messages appear here as soon as Meta delivers them to the webhook.'}
              />
            </div>
          ) : (
            visible.map((row) => (
              <ConversationRow
                key={row._id}
                row={row}
                active={row._id === activeId}
                onOpen={() => openThread(row._id)}
              />
            ))
          )}
        </div>
      </section>

      {/* The conversation — header, thread, composer. */}
      <section className="wa-inbox__pane wa-inbox__pane--thread" aria-label="Conversation">
        {!activeId ? (
          <div style={{ display: 'grid', placeItems: 'center', flex: 1, padding: 24 }}>
            <Empty icon={MessageSquare} title="No conversation open" body="Pick a contact on the left to read the thread and reply." />
          </div>
        ) : threadLoading && !thread ? (
          <div style={{ padding: 12 }}><Loading rows={6} /></div>
        ) : thread ? (
          <>
            <div className="wa-inbox__top">
              <div className="gl-row" style={{ justifyContent: 'space-between', gap: 10, flexWrap: 'nowrap' }}>
                <div className="gl-row" style={{ gap: 10, minWidth: 0, flexWrap: 'nowrap' }}>
                  <button
                    type="button"
                    className="gl-btn gl-btn-ghost gl-btn-sm wa-back"
                    onClick={closeThread}
                    aria-label="Back to conversations"
                    style={{ padding: '0 6px' }}
                  >
                    <ArrowLeft size={14} />
                  </button>
                  <span className="wa-avatar wa-avatar--accent">
                    {initials(thread.contact?.name) || <User size={14} />}
                  </span>
                  <div style={{ minWidth: 0 }}>
                    <div className="gl-row" style={{ gap: 7, flexWrap: 'nowrap' }}>
                      <span style={{ fontSize: 13, fontWeight: 800, color: 'var(--gl-ink-strong)', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {thread.contact?.name || prettyPhone(thread.contact?.phone)}
                      </span>
                      <Status value={thread.status} />
                    </div>
                    <span className="gl-mono" style={{ fontSize: 10.5 }}>{prettyPhone(thread.contact?.phone)}</span>
                  </div>
                </div>
                <div className="gl-row" style={{ gap: 4, flexWrap: 'nowrap' }}>
                  <button
                    type="button"
                    className="gl-btn gl-btn-ghost gl-btn-sm"
                    onClick={() => setStatus(thread.status === 'open' ? 'closed' : 'open')}
                    disabled={busy}
                  >
                    {thread.status === 'open' ? 'Close' : 'Reopen'}
                  </button>
                  <button
                    type="button"
                    className="gl-btn gl-btn-ghost gl-btn-sm"
                    onClick={() => openThread(activeId)}
                    aria-label="Reload this thread"
                    style={{ padding: '0 6px' }}
                  >
                    <RefreshCw size={13} />
                  </button>
                </div>
              </div>
            </div>

            {flash && (
              <div style={{ flexShrink: 0, padding: '8px 12px 0' }}>
                <Flash flash={flash} onDismiss={() => setFlash(null)} />
              </div>
            )}

            <div className="wa-thread" ref={scroller}>
              {(thread.messages || []).map((message, index, list) => {
                const previous = list[index - 1];
                const newDay = !previous || dayKey(previous.created_at) !== dayKey(message.created_at);
                return (
                  <Fragment key={message._id}>
                    {newDay && <div className="wa-day">{dayLabel(message.created_at)}</div>}
                    <Bubble message={message} />
                  </Fragment>
                );
              })}
              {(!thread.messages || thread.messages.length === 0) && (
                <p className="gl-muted" style={{ fontSize: 12, textAlign: 'center' }}>No messages in this thread yet.</p>
              )}
            </div>

            <div className="wa-inbox__composer">
              {!connected && (
                <p className="gl-help" style={{ color: 'var(--gl-warning)', marginBottom: 6 }}>
                  WhatsApp is not connected — replies are saved but will not be delivered.
                </p>
              )}
              {/* The file waiting to go out. It sits above the bar so the
                  draft stays typed text, and Send is the one action that
                  carries it — a picture with no caption is still a message. */}
              {attachment && (
                <div className="wa-composer__file">
                  {attachment.type.startsWith('image/') ? <ImageIcon size={13} /> : <FileText size={13} />}
                  <span className="wa-composer__file-name">{attachment.name}</span>
                  <span className="wa-composer__file-size">{fileSize(attachment.size)}</span>
                  <button
                    type="button"
                    onClick={() => { setAttachment(null); if (picker.current) picker.current.value = ''; }}
                    aria-label="Remove the attachment"
                    title="Remove the attachment"
                  >
                    <X size={12} />
                  </button>
                </div>
              )}

              {/* One bar: attach, the field and send share a single rounded
                  frame, so a draft reads like the message it becomes. */}
              <div className="wa-composer">
                <input
                  ref={picker}
                  className="wa-composer__picker"
                  type="file"
                  accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv"
                  onChange={pick}
                  aria-hidden="true"
                  tabIndex={-1}
                />
                <button
                  type="button"
                  className="wa-composer__attach"
                  onClick={() => picker.current?.click()}
                  disabled={busy}
                  aria-label="Attach a picture or a file"
                  title="Attach a picture or a file"
                >
                  <Paperclip size={15} />
                </button>
                <textarea
                  ref={area}
                  className="wa-composer__input"
                  rows={1}
                  value={text}
                  onChange={(e) => {
                    setText(e.target.value);
                    if (e.target.value.trim()) announceTyping();
                  }}
                  onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}
                  placeholder={attachment ? 'Add a caption…' : 'Type a reply…'}
                  aria-label="Reply to this conversation"
                />
                <button
                  type="button"
                  className="wa-composer__send"
                  onClick={send}
                  disabled={busy || (!text.trim() && !attachment)}
                  aria-label={attachment ? 'Send the attachment' : 'Send reply'}
                  title={attachment ? 'Send the attachment' : 'Send reply'}
                >
                  {busy ? <Busy busy /> : <Send size={15} />}
                </button>
              </div>

              <div className="wa-composer__foot">
                <button
                  type="button"
                  className="gl-btn gl-btn-ghost gl-btn-sm"
                  onClick={askAssistant}
                  disabled={busy}
                  style={{ height: 24, padding: '0 8px', fontSize: 11 }}
                >
                  <Sparkles size={12} /> Suggest
                </button>
                <span style={{ fontSize: 9.5, color: typingSent ? 'var(--gl-success)' : 'var(--gl-ink-faint)' }}>
                  {typingSent
                    ? 'Customer sees typing…'
                    : attachment
                      ? 'Enter sends the file · the caption travels with it'
                      : 'Enter sends · Shift+Enter adds a line'}
                </span>
              </div>
            </div>
          </>
        ) : (
          <div style={{ display: 'grid', placeItems: 'center', flex: 1, padding: 24 }}>
            <Empty icon={MessageSquare} title="Conversation not found" body="It may have been deleted from another screen." />
          </div>
        )}
      </section>
    </div>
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
