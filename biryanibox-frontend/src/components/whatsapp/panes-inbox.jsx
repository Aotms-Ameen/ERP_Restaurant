// Automation → Inbox, AI Assistant, Analytics.
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown, ArrowLeft, Bot, Check, CheckCheck, Clock, FileText, Image as ImageIcon, Inbox, MapPin,
  MessageSquare, Paperclip, Pencil, Quote, RefreshCw, Search, Send, SmilePlus, Sparkles, StickyNote, Trash2, User, BarChart3, X,
} from 'lucide-react';
import { whatsappAutomationAPI } from '../../services/api';
import { templateParts, urlButtonsOf } from '../../features/templates/components-shape';
import { fillVariables, variablesOf } from '../../features/templates/format';
import {
  Pane, Field, INPUT, SELECT, TEXTAREA, Status, Empty, Loading, Toggle, Kpi,
  useLoader, useAction, Flash, Busy, timeAgo, when, prettyPhone, useNow, countdown,
} from './ui';

// ── Inbox ───────────────────────────────────────────────────────────────────

const FILTERS = [
  { value: '', label: 'All' },
  { value: 'unread', label: 'Unread' },
  { value: 'read', label: 'Read' },
  { value: 'mine', label: 'Mine' },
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
  template: 'Template',
  note: 'Note',
};

/** How often an open inbox looks for new traffic while nobody types. The live
 * stream is what makes a message appear at once; this is the backstop for when
 * a proxy in between refuses to hold one open. */
const POLL_MS = 6000;

/** The reactions an operator is likely to want. Meta accepts any single emoji. */
const REACTIONS = ['👍', '❤️', '😂', '🙏', '😮'];

/**
 * Before the media migration a file was stored as the word for it, so those
 * rows are the one thing this deployment cannot repair — Meta's handle for the
 * bytes was never kept. They are recognised here purely to be apologised for
 * instead of printed as "[image]".
 */
const LEGACY_MEDIA = /^\[(image|video|audio|document|sticker)\]$/i;

/** True when there are bytes behind this bubble that can be opened. */
const hasAttachment = (message) => Boolean(message.media_id || message.media_path);

/** What a message says, in the place a list or a quote needs it. */
const previewOf = (message) => {
  if (!message) return 'No messages yet';
  const body = String(message.body || '').trim();
  if (message.message_type === 'note') return body ? `Note: ${body}` : 'Note';
  if (body && !LEGACY_MEDIA.test(body)) return body;
  return KIND_LABELS[message.kind] || KIND_LABELS[message.message_type] || 'Message';
};

/** Oldest first, one row per id — the shape both a page and a poll produce. */
const mergePage = (current, page) => {
  if (!page?.length) return current;
  const byId = new Map(current.map((row) => [row._id, row]));
  page.forEach((row) => { if (row?._id) byId.set(row._id, row); });
  return [...byId.values()].sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
};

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

/** The little window a quote draws above the text it answers. */
const QuotedRef = ({ quoted }) => {
  if (!quoted) return null;
  return (
    <div className="wa-quoted-ref">
      <span className="wa-quoted-ref__bar" />
      <div style={{ minWidth: 0 }}>
        <span className="wa-quoted-ref__who">{quoted.direction === 'out' ? 'You' : 'Customer'}</span>
        <span className="wa-quoted-ref__body">{previewOf(quoted)}</span>
      </div>
    </div>
  );
};

/**
 * One bubble. A note never carries a tick because it never left; a message
 * still in flight says so instead of pretending it was delivered.
 */
const Bubble = ({ message, author, onQuote, onReact, onEditNote, onDeleteNote }) => {
  const outbound = message.direction === 'out';
  const note = message.message_type === 'note';
  const sending = Boolean(message.pending);
  // The palette only exists while it is open, so a thread of two hundred bubbles
  // carries two hundred closed booleans rather than two hundred emoji buttons.
  const [reacting, setReacting] = useState(false);
  const legacy = message.message_type === 'media' && !hasAttachment(message);
  // A pre-migration file has nothing behind it any more. Saying so is better
  // than printing the placeholder the webhook used to write.
  const placeholder = legacy && LEGACY_MEDIA.test(String(message.body || '').trim());

  const coords = useMemo(() => {
    if (message.kind !== 'location') return null;
    const hit = String(message.body || '').match(/(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)/);
    return hit ? { lat: hit[1], lng: hit[2] } : null;
  }, [message.kind, message.body]);

  return (
    <div
      style={{
        display: 'flex',
        justifyContent: note ? 'flex-start' : outbound ? 'flex-end' : 'flex-start',
        marginBottom: 8,
      }}
    >
      <div
        className={`wa-bubble ${note ? 'wa-bubble--note' : ''}`}
        style={{
          background: note ? 'var(--gl-warning-soft)' : outbound ? 'var(--gl-accent-soft)' : 'var(--gl-surface)',
          border: `1px solid ${note ? 'var(--gl-warning-soft)' : outbound ? 'var(--gl-accent-line)' : 'var(--gl-line)'}`,
          boxShadow: 'var(--gl-shadow-1)',
        }}
      >
        {message.message_type === 'ai' && (
          <div style={{ fontSize: 9.5, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--gl-accent-hover)', marginBottom: 4 }}>
            <Sparkles size={10} style={{ display: 'inline', marginRight: 3 }} /> Assistant
          </div>
        )}
        {note && (
          <div className="wa-bubble__eyebrow">
            <StickyNote size={10} /> Internal note
            {author ? ` · ${author}` : ''}
            {message.edited_at ? ' · edited' : ''}
            {' · only your team sees this'}
          </div>
        )}
        {message.message_type === 'template' && (
          <div className="wa-bubble__eyebrow">
            <FileText size={10} /> Template
          </div>
        )}

        <QuotedRef quoted={message.quoted} />

        {/* A file opens in place of the word for it; anything this deployment
            cannot reach falls back to a quiet label rather than a broken box. */}
        {hasAttachment(message) ? (
          <MediaAttachment message={message} />
        ) : placeholder ? (
          <div className="wa-media wa-media--lost">
            <Paperclip size={11} /> This attachment was received before files were being saved, so it cannot be reopened.
          </div>
        ) : legacy ? (
          <div className="gl-row" style={{ gap: 5, marginBottom: 3, color: 'var(--gl-ink-muted)', flexWrap: 'nowrap' }}>
            <Paperclip size={11} />
            <span style={{ fontSize: 9.5, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase' }}>attachment</span>
          </div>
        ) : null}

        {!placeholder && message.body}

        {coords && (
          <a
            className="wa-loc"
            href={`https://maps.google.com/?q=${coords.lat},${coords.lng}`}
            target="_blank"
            rel="noreferrer"
          >
            <MapPin size={12} /> Open in Maps
          </a>
        )}

        <div className="gl-row" style={{ gap: 6, justifyContent: 'flex-end', flexWrap: 'nowrap', marginTop: 4 }}>
          {note && onEditNote && !sending && (
            <button
              type="button"
              className="wa-quote-btn"
              onClick={() => onEditNote(message)}
              aria-label="Edit this note"
              title="Edit this note"
            >
              <Pencil size={11} />
            </button>
          )}
          {note && onDeleteNote && !sending && (
            <button
              type="button"
              className="wa-quote-btn"
              onClick={() => onDeleteNote(message)}
              aria-label="Delete this note"
              title="Delete this note"
            >
              <Trash2 size={11} />
            </button>
          )}
          {onQuote && !sending && (
            <button
              type="button"
              className="wa-quote-btn"
              onClick={() => onQuote(message)}
              aria-label="Quote this message"
              title="Quote this message"
            >
              <Quote size={11} />
            </button>
          )}
          {onReact && !sending && (
            <button
              type="button"
              className="wa-quote-btn"
              onClick={() => setReacting((open) => !open)}
              aria-label="React to this message"
              title="React to this message"
            >
              <SmilePlus size={11} />
            </button>
          )}
          <span style={{ fontSize: 9.5, color: 'var(--gl-ink-faint)' }}>{when(message.created_at)}</span>
          {sending && <span style={{ fontSize: 9.5, color: 'var(--gl-ink-faint)' }}>sending…</span>}
          {outbound && !note && !sending && (
            message.status === 'failed'
              ? <span style={{ fontSize: 9.5, fontWeight: 800, color: 'var(--gl-error)' }}>not delivered</span>
              : message.status === 'unconfirmed'
                // The sweep gave up waiting for a receipt. Saying so is honest:
                // a single tick here used to mean "on its way" forever.
                ? <span
                    className="gl-row"
                    title="WhatsApp never reported on this message. It may still have arrived."
                    style={{ gap: 3, flexWrap: 'nowrap', fontSize: 9.5, color: 'var(--gl-ink-faint)', fontStyle: 'italic' }}
                  >
                    <Check size={12} /> no receipt
                  </span>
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

        {message.reaction && <span className="wa-reaction">{message.reaction}</span>}

        {reacting && onReact && (
          <div className="wa-react-pick">
            {REACTIONS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={() => { setReacting(false); onReact(message, emoji); }}
                aria-label={`React with ${emoji}`}
              >
                {emoji}
              </button>
            ))}
            {/* Meta removes a reaction when the emoji is empty, which is the
                only way to undo one — so the palette offers it explicitly. */}
            {message.reaction && (
              <button
                type="button"
                onClick={() => { setReacting(false); onReact(message, ''); }}
                aria-label="Remove the reaction"
                title="Remove the reaction"
                style={{ color: 'var(--gl-ink-faint)' }}
              >
                <X size={12} />
              </button>
            )}
          </div>
        )}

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
const ConversationRow = ({ row, active, onOpen, assignee }) => {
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
            {row.last_message?.direction === 'out' ? 'You: ' : ''}{previewOf(row.last_message)}
          </span>
          <span className="gl-row" style={{ gap: 6, marginTop: 4, flexWrap: 'nowrap' }}>
            <span className="gl-mono" style={{ fontSize: 10 }}>{prettyPhone(row.contact?.phone)}</span>
            {assignee && (
              <span className="wa-owner" title={`Assigned to ${assignee}`}>{initials(assignee)}</span>
            )}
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

/**
 * The templates that can reopen a quiet conversation.
 *
 * Only approved ones are offered, because Meta rejects everything else, and
 * the value boxes match the template's own placeholders — a mismatch is
 * refused before anything leaves rather than after the customer sees it.
 */
const TemplateSheet = ({ onClose, onSend, sending }) => {
  const { data, setData, loading, error } = useLoader(() => whatsappAutomationAPI.templates.list(), []);
  const [picked, setPicked] = useState(null);
  const [values, setValues] = useState([]);
  // Button index → the address that button opens at the customer's tap.
  const [links, setLinks] = useState({});
  const [syncing, setSyncing] = useState(false);

  // Templates are authored and approved in Meta's panel, so an empty library is
  // usually an unsynced one rather than a missing one. Offering the sync here is
  // what stops "no approved templates" from being a dead end.
  const sync = async () => {
    setSyncing(true);
    try {
      // `true` forces the round trip; without it the minute-long cache answers.
      const answer = await whatsappAutomationAPI.templates.list(true);
      setData(answer?.data ?? null);
    } catch { /* the list's own error line reports what went wrong */ } finally {
      setSyncing(false);
    }
  };

  // The rows carry Meta's own components, not a flat body: the words, the
  // tokens a send has to fill and the buttons that owe a link are read back
  // out of them here.
  const approved = useMemo(
    () => (data?.templates || [])
      .filter((row) => row.status === 'APPROVED')
      .map((row) => {
        const parts = templateParts(row.components);
        // Body tokens first, then the header's: the same order the row's own
        // `variables` column is flattened in, so the values line up at Meta.
        return {
          ...row,
          ...parts,
          tokens: variablesOf(parts.body, parts.header),
          urlButtons: urlButtonsOf(row.components).filter((button) => button.hasVariable),
        };
      }),
    [data],
  );

  const choose = (template) => {
    setPicked(template);
    setValues(new Array(template.tokens.length).fill(''));
    setLinks({});
  };

  // The preview reads the way the customer will: typed values replace their
  // tokens, and an unfilled one stays visible as the placeholder it is.
  const previewOf = (template) => fillVariables(
    template.body,
    Object.fromEntries(template.tokens.map((token, index) => [token, values[index] ?? ''])),
  );

  // A link button whose address ends in a variable is only sent once its
  // address is here, so the form refuses before Meta does.
  const linksFilled = picked ? picked.urlButtons.every((button) => /^https?:\/\//i.test(links[button.index]?.trim() ?? '')) : false;
  const valuesFilled = values.every((value) => String(value).trim());

  return (
    <div className="wa-sheet" role="dialog" aria-label="Send a template">
      <div className="wa-sheet__panel">
        <div className="wa-sheet__head">
          <div>
            <span className="gl-eyebrow">Outside the 24-hour window</span>
            <h4 className="gl-h3" style={{ fontSize: 15 }}>Send an approved template</h4>
          </div>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <button
              type="button"
              className="gl-btn gl-btn-ghost gl-btn-sm"
              onClick={sync}
              disabled={syncing}
              title="Pull the templates Meta has approved for this number"
            >
              <Busy busy={syncing} /> Sync from Meta
            </button>
            <button type="button" className="gl-btn gl-btn-ghost gl-btn-sm" onClick={onClose} aria-label="Close">
              <X size={14} />
            </button>
          </div>
        </div>

        {loading && <Loading rows={4} />}
        {error && <Empty icon={FileText} title="Could not load templates" body={error} />}
        {!loading && !error && approved.length === 0 && (
          <Empty
            icon={FileText}
            title="No approved templates"
            body="Templates are written and approved in Meta Business Manager. Sync them on the Templates screen once Meta says approved."
          />
        )}

        {!picked && approved.length > 0 && (
          <div className="wa-sheet__list">
            {approved.map((template) => (
              <button
                key={template.id}
                type="button"
                className="wa-sheet__row"
                onClick={() => choose(template)}
              >
                <span className="gl-row" style={{ gap: 8, justifyContent: 'space-between', flexWrap: 'nowrap' }}>
                  <span style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--gl-ink-strong)' }}>{template.name}</span>
                  <span className="gl-badge gl-badge--neutral">{template.language}</span>
                </span>
                <span className="wa-sheet__body">{template.body}</span>
              </button>
            ))}
          </div>
        )}

        {picked && (
          <div className="gl-stack" style={{ gap: 10 }}>
            <button type="button" className="gl-btn gl-btn-ghost gl-btn-sm" onClick={() => setPicked(null)} style={{ alignSelf: 'flex-start' }}>
              <ArrowLeft size={12} /> All templates
            </button>
            <div className="wa-sheet__preview">{previewOf(picked)}</div>
            {picked.headerKind === 'IMAGE' ? (
              <p className="gl-muted" style={{ margin: 0, fontSize: 11.5 }}>
                The header is the image stored with this template; it travels with the send.
              </p>
            ) : null}
            {picked.tokens.map((token, index) => (
              <Field key={token} label={`{{${token}}}`}>
                <input
                  className={INPUT}
                  value={values[index] ?? ''}
                  onChange={(e) => setValues((prev) => prev.map((item, i) => (i === index ? e.target.value : item)))}
                  placeholder="Value"
                />
              </Field>
            ))}
            {picked.urlButtons.map((button) => (
              <Field
                key={button.index}
                label={`Button link — ${button.url}`}
                help="The approved address ends in a variable; type the rest of it."
              >
                <input
                  className={INPUT}
                  value={links[button.index] ?? ''}
                  onChange={(e) => setLinks((prev) => ({ ...prev, [button.index]: e.target.value }))}
                  placeholder="https://…"
                />
              </Field>
            ))}
            <div className="gl-row" style={{ justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="gl-btn gl-btn-ghost" onClick={onClose}>Cancel</button>
              <button
                type="button"
                className="gl-btn gl-btn-primary"
                onClick={() => onSend(picked, values, links)}
                disabled={sending || !valuesFilled || !linksFilled}
              >
                <Busy busy={sending} /> Send template
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export const InboxPane = ({ connected }) => {
  // The inbox opens on everything: filtering to "open" first hid closed
  // threads the operator had deliberately reopened on another device.
  const [filter, setFilter] = useState('');
  const [search, setSearch] = useState('');
  // The list is read by page, newest activity first. Growing the page and
  // re-reading keeps one query in charge of the order — no duplicate rows and
  // nothing to reconcile after the next poll.
  const listSize = useRef(50);
  const [listMore, setListMore] = useState(false);
  const { data, loading, error, reload } = useLoader(async () => {
    const answer = await whatsappAutomationAPI.inbox.list({ limit: listSize.current });
    setListMore(Boolean(answer?.has_more));
    return answer;
  }, []);
  // Who a thread can be handed to: the automation team, since those are the
  // people who answer chats.
  const team = useLoader(() => whatsappAutomationAPI.team.list(), []);

  const [activeId, setActiveId] = useState(null);
  // The envelope (contact, status, owner, window) and its messages are held
  // apart so a poll can replace one without disturbing the other.
  const [thread, setThread] = useState(null);
  const [messages, setMessages] = useState([]);
  const [hasMore, setHasMore] = useState(false);
  const [olderLoading, setOlderLoading] = useState(false);
  const [threadLoading, setThreadLoading] = useState(false);
  // Sent, not yet acknowledged: drawn immediately so pressing Send shows the
  // message instead of a spinner.
  const [pending, setPending] = useState([]);

  const [text, setText] = useState('');
  // Reply goes to the customer; a note stays with the team and is allowed even
  // when the 24-hour window is shut.
  const [mode, setMode] = useState('reply');
  const [typingSent, setTypingSent] = useState(false);
  const [quoted, setQuoted] = useState(null);
  // A note being corrected. Editing borrows the composer so there stays one
  // place where a note is written and one place where it is changed.
  const [editingNote, setEditingNote] = useState(null);
  const [templateOpen, setTemplateOpen] = useState(false);
  const [unseen, setUnseen] = useState(0);
  // Whether the live feed is holding: a dot in the header reports it, and its
  // absence is the operator's cue that updates are coming from the poll instead.
  const [live, setLive] = useState(false);
  const { busy, flash, setFlash, run } = useAction();

  const scroller = useRef(null);
  const area = useRef(null);
  const picker = useRef(null);
  // The file waiting to go out with the draft, if one was chosen.
  const [attachment, setAttachment] = useState(null);
  /** When we last told Meta an operator was typing; it drops the bubble on its own. */
  const announced = useRef(0);
  /** Whether the reader sits at the newest message, so a poll knows to follow. */
  const atBottom = useRef(true);
  const lastSeen = useRef(null);
  /** A poll must not fight the optimistic row while a send is in flight. */
  const sending = useRef(false);
  /** The thread on screen, readable from a callback that must not re-subscribe. */
  const activeRef = useRef(null);
  /** The draft as it stands, so leaving a thread can put it back later. */
  const textRef = useRef('');
  /** One draft per conversation: a reply written for one customer never follows
   * the operator into another's thread. */
  const drafts = useRef(new Map());

  // Mirrors for the two values the stream callback needs but must not depend on:
  // re-subscribing on every keystroke would drop the connection mid-sentence.
  useEffect(() => { activeRef.current = activeId; }, [activeId]);
  useEffect(() => { textRef.current = text; }, [text]);

  const rows = useMemo(() => data || [], [data]);
  const members = useMemo(() => team.data || [], [team.data]);

  // Who is looking, for the "Mine" chip and for nothing else: ownership is the
  // conversation's field, not this tab's idea of it.
  const me = useMemo(() => {
    try {
      const stored = JSON.parse(localStorage.getItem('bb_user') || 'null');
      return stored?._id || stored?.id || null;
    } catch {
      return null;
    }
  }, []);
  const assigneeOf = useMemo(() => {
    const byUser = new Map();
    members.forEach((member) => byUser.set(member.user_id, member.name));
    return (id) => (id ? byUser.get(id) || '' : '');
  }, [members]);

  // What this tab may do. Every write is authorised again on the server, so this
  // only decides whether the affordance is drawn at all.
  const myRole = useMemo(() => {
    try {
      return JSON.parse(localStorage.getItem('bb_user') || 'null')?.role || '';
    } catch {
      return '';
    }
  }, []);

  // The loaded page is filtered here, so searching and the read chips answer
  // before a round trip would.
  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();

    return rows.filter((row) => {
      const count = Number(row.unread) || 0;
      if (filter === 'unread' && count === 0) return false;
      if (filter === 'read' && count > 0) return false;
      if (filter === 'mine' && row.assigned_to !== me) return false;
      if (!term) return true;

      return String(row.contact?.name || '').toLowerCase().includes(term)
        || String(row.contact?.phone || '').includes(term)
        || String(row.last_message?.body || '').toLowerCase().includes(term);
    });
  }, [rows, search, filter, me]);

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
    // The draft belongs to the thread it was typed in. Stashing it here and
    // restoring it on the way back is what stops a reply written about one
    // customer from being sent to the next one opened.
    if (activeRef.current) drafts.current.set(activeRef.current, textRef.current);
    const restored = drafts.current.get(id) || '';

    setActiveId(id);
    setText(restored);
    textRef.current = restored;
    setThread(null);
    setMessages([]);
    setPending([]);
    setHasMore(false);
    setUnseen(0);
    setThreadLoading(true);
    // A new thread has not been announced as typing yet.
    announced.current = 0;
    setTypingSent(false);
    // A file and a quote belong to one thread: switching cuts them loose rather
    // than attaching them to whoever gets opened next.
    setAttachment(null);
    setQuoted(null);
    setEditingNote(null);
    setMode('reply');
    atBottom.current = true;
    if (picker.current) picker.current.value = '';
    try {
      const answer = await whatsappAutomationAPI.inbox.get(id);
      const { messages: page = [], ...envelope } = answer.data || {};
      setThread(envelope);
      setMessages(page);
      setHasMore(Boolean(envelope.has_more));
      // Opening a thread is reading it: the badge clears here and the receipt
      // that turns the customer's ticks blue is posted by the same call.
      if (envelope.unread) {
        whatsappAutomationAPI.inbox.markRead(id).catch(() => {});
        reload(true);
      }
    } catch (err) {
      setFlash({ tone: 'bad', text: err.message });
    } finally {
      setThreadLoading(false);
    }
  }, [reload, setFlash]);

  const closeThread = () => { setActiveId(null); setThread(null); setMessages([]); setPending([]); setEditingNote(null); };

  /**
   * Re-reads only the header facts after a write. The window is a fact about
   * the customer's last message, so it changes without anything visible moving.
   */
  const refreshEnvelope = useCallback(async (id) => {
    try {
      const answer = await whatsappAutomationAPI.inbox.get(id);
      const { messages: page = [], ...envelope } = answer.data || {};
      setThread((prev) => ({ ...(prev || {}), ...envelope }));
      setMessages((prev) => mergePage(prev, page));
      // The thread is on screen, so whatever just arrived has been read — and
      // the blue ticks the customer sees come from the same call.
      if (envelope.unread) {
        whatsappAutomationAPI.inbox.markRead(id).catch(() => {});
        reload(true);
      }
    } catch {
      // The next poll will catch up; a failed refresh must not shout.
    }
  }, [reload]);

  // The list keeps itself current. A hidden tab does no work, and coming back
  // to it reads at once instead of waiting out the interval.
  useEffect(() => {
    const tick = () => { if (!document.hidden) reload(true); };
    const timer = setInterval(tick, POLL_MS);
    const onVisible = () => { if (!document.hidden) tick(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', onVisible); };
  }, [reload]);

  // The open thread polls too, so an inbound message appears without anybody
  // pressing refresh. Only the newest page is merged: older pages already on
  // screen stay exactly where they are.
  useEffect(() => {
    if (!activeId) return undefined;
    let alive = true;

    const tick = async () => {
      if (document.hidden || sending.current) return;
      try {
        const answer = await whatsappAutomationAPI.inbox.get(activeId);
        if (!alive || !answer?.data) return;
        const { messages: page = [], ...envelope } = answer.data;
        setThread((prev) => ({ ...(prev || {}), ...envelope }));
        setMessages((prev) => mergePage(prev, page));
        // The thread is open, so whatever arrived has been read.
        if (envelope.unread) {
          whatsappAutomationAPI.inbox.markRead(activeId).catch(() => {});
          reload(true);
        }
      } catch {
        // A poll that fails is not worth a banner; the next one tries again.
      }
    };

    const timer = setInterval(tick, POLL_MS);
    return () => { alive = false; clearInterval(timer); };
  }, [activeId, reload]);

  /**
   * The live feed.
   *
   * The webhook announces every conversation that moved, so an inbound message
   * lands the moment Meta delivers it instead of at the next poll. The frame is a
   * notification only — the same GET the poll uses fetches the message — so the
   * two paths cannot disagree, and a refused stream simply leaves the poll doing
   * the work. EventSource reconnects on its own; nothing here retries by hand.
   */
  useEffect(() => {
    const url = whatsappAutomationAPI.inboxStream();
    if (!url || typeof EventSource === 'undefined') return undefined;

    let source;
    try {
      source = new EventSource(url);
    } catch {
      return undefined;
    }

    const onOpen = () => setLive(true);
    const onError = () => setLive(false);
    const onChange = (event) => {
      let payload = {};
      try { payload = JSON.parse(event.data || '{}'); } catch { payload = {}; }

      // The list carries unread counts and previews, so it is re-read every
      // time; the thread only when the change names it (or names nothing).
      reload(true);
      const open = activeRef.current;
      if (open && (!payload.conversation_id || payload.conversation_id === open)) {
        refreshEnvelope(open);
      }
    };

    source.addEventListener('open', onOpen);
    source.addEventListener('change', onChange);
    source.addEventListener('error', onError);

    return () => {
      source.removeEventListener('open', onOpen);
      source.removeEventListener('change', onChange);
      source.removeEventListener('error', onError);
      source.close();
      setLive(false);
    };
  }, [reload, refreshEnvelope]);

  /** The thread as drawn: what the server has, plus what is still in flight. */
  const timeline = useMemo(
    () => [...messages, ...pending].sort((a, b) => new Date(a.created_at) - new Date(b.created_at)),
    [messages, pending],
  );

  // Follow the newest message when the reader is already at the bottom; when
  // they are reading history, count what arrived and offer to jump instead of
  // yanking the page out from under them.
  useEffect(() => {
    const node = scroller.current;
    if (!node) return;
    const last = timeline[timeline.length - 1];
    const away = node.scrollHeight - node.scrollTop - node.clientHeight > 120;

    if (atBottom.current || !away) {
      node.scrollTop = node.scrollHeight;
      setUnseen(0);
      lastSeen.current = last?._id || null;
      return;
    }
    if (last?.direction === 'in' && last._id !== lastSeen.current) {
      lastSeen.current = last._id;
      setUnseen((count) => count + 1);
    }
  }, [timeline]);

  const onScroll = () => {
    const node = scroller.current;
    if (!node) return;
    atBottom.current = node.scrollHeight - node.scrollTop - node.clientHeight < 80;
    if (atBottom.current) setUnseen(0);
  };

  const jumpToBottom = () => {
    const node = scroller.current;
    if (node) node.scrollTop = node.scrollHeight;
    atBottom.current = true;
    setUnseen(0);
  };

  // The field grows with the draft instead of hiding the second line behind a
  // scrollbar; 132px is where it stops growing and starts scrolling.
  useEffect(() => {
    const node = area.current;
    if (!node) return;
    node.style.height = 'auto';
    node.style.height = `${Math.min(node.scrollHeight, 132)}px`;
  }, [text, activeId]);

  // Text and files need the customer's own message to be less than a day old;
  // a note and a template do not.
  //
  // The deadline is counted here from the server's expiry instead of trusting a
  // boolean, so the timer runs down on screen and the composer locks itself the
  // moment it lapses — without a refresh, and without a stale "open".
  const now = useNow(activeId ? 1000 : 60000);
  const expiresAt = thread?.window?.expires_at ? new Date(thread.window.expires_at).getTime() : null;
  const windowLeft = Number.isFinite(expiresAt) ? expiresAt - now : null;
  const windowOpen = thread?.window ? windowLeft > 0 : true;

  /**
   * Sends the composer, and draws it before the server answers.
   *
   * A failure hands the draft back instead of swallowing it, and a refusal from
   * Meta keeps the stored row so the thread shows what happened, exactly as it
   * would after a reload.
   */
  const send = async () => {
    const body = text.trim();
    if (!activeId || (!body && !attachment)) return;
    // An edit travels to a different endpoint and must never leave as a new note.
    if (editingNote) { await saveEditNote(); return; }
    if (mode === 'reply' && !windowOpen) {
      setFlash({ tone: 'bad', text: 'The 24-hour window is closed — send an approved template to reopen it.' });
      return;
    }

    const note = mode === 'note';
    const file = attachment;
    const quoting = quoted;
    const tempId = `pending-${Date.now()}`;
    const draft = {
      _id: tempId,
      direction: 'out',
      body: body || (file ? file.name : ''),
      message_type: note ? 'note' : file ? 'media' : 'text',
      kind: note ? 'note' : file ? (String(file.type).startsWith('image/') ? 'image' : 'document') : 'text',
      created_at: new Date().toISOString(),
      status: 'sending',
      pending: true,
      quoted_id: quoting?._id || null,
      quoted: quoting
        ? { _id: quoting._id, body: previewOf(quoting), direction: quoting.direction, kind: quoting.kind }
        : null,
    };

    // The bubble appears now; the answer decides whether it stays.
    setPending((list) => [...list, draft]);
    atBottom.current = true;
    setText('');
    setAttachment(null);
    setQuoted(null);
    if (picker.current) picker.current.value = '';
    sending.current = true;

    try {
      const answer = note
        ? await run(() => whatsappAutomationAPI.inbox.note(activeId, body, quoting?._id || ''))
        : file
          ? await run(() => whatsappAutomationAPI.inbox.sendMedia(activeId, file, body, quoting?._id || ''))
          : await run(() => whatsappAutomationAPI.inbox.reply(activeId, body, quoting?._id || ''));

      // `run` has already explained the failure; the draft goes back untouched.
      if (!answer) {
        setText(body);
        setAttachment(file);
        setQuoted(quoting);
        return;
      }

      const result = answer.data || {};
      // A note answers with the row itself; text and media answer with { message }.
      const row = result.message || result;
      if (row?._id) setMessages((prev) => mergePage(prev, [row]));
      if (result.delivered === false) {
        setFlash({ tone: 'bad', text: `Saved, but Meta refused it: ${result.error}` });
      }
      reload(true);
      // Sending a file needs an open window, so the window may have just been
      // used up or still be shut; the header has to know either way.
      refreshEnvelope(activeId);
    } finally {
      setPending((list) => list.filter((row) => row._id !== tempId));
      sending.current = false;
    }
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
    if (!answer) return;

    const result = answer.data || {};
    const row = result.message || result;
    if (row?._id) setMessages((prev) => mergePage(prev, [row]));
    if (result.delivered === false) setFlash({ tone: 'bad', text: `Draft saved, not delivered: ${result.error}` });
    else setFlash({ tone: 'ok', text: `Reply written by ${result.provider || 'the assistant'}` });
    reload(true);
    refreshEnvelope(activeId);
  };

  const setStatus = async (status) => {
    const answer = await run(() => whatsappAutomationAPI.inbox.update(activeId, { status }));
    if (!answer) return;
    setThread((prev) => ({ ...(prev || {}), ...(answer.data || {}) }));
    reload(true);
  };

  /** Hands the thread to a team member, or back to the shared queue. */
  const assign = async (userId) => {
    const answer = await run(() => whatsappAutomationAPI.inbox.update(activeId, { assigned_to: userId }));
    if (!answer) return;
    setThread((prev) => ({ ...(prev || {}), assigned_to: (answer.data || {}).assigned_to ?? null }));
    reload(true);
  };

  /** An approved template is the only way back into a closed window. */
  const sendApprovedTemplate = async (template, variables, buttonUrls) => {
    const answer = await run(() => whatsappAutomationAPI.inbox.sendTemplate(activeId, template.id, variables, buttonUrls));
    if (!answer) return;

    const result = answer.data || {};
    if (result.message?._id) setMessages((prev) => mergePage(prev, [result.message]));
    setTemplateOpen(false);
    reload(true);
    await refreshEnvelope(activeId);

    if (result.delivered === false) {
      setFlash({ tone: 'bad', text: `Template saved, not delivered: ${result.error}` });
    } else {
      setFlash({ tone: 'ok', text: 'Template sent — the customer can reply for the next 24 hours.' });
      setMode('reply');
    }
  };

  /** One more page of history, without moving what is already on screen. */
  const loadOlder = async () => {
    if (!activeId || !messages.length || olderLoading) return;
    setOlderLoading(true);
    const node = scroller.current;
    const height = node ? node.scrollHeight : 0;

    try {
      const answer = await whatsappAutomationAPI.inbox.get(activeId, messages[0].created_at);
      setHasMore(Boolean(answer.data?.has_more));
      setMessages((prev) => mergePage(prev, answer.data?.messages || []));
      // Keep the reader on the message they were already looking at.
      requestAnimationFrame(() => {
        if (node) node.scrollTop = node.scrollHeight - height;
      });
    } catch (err) {
      setFlash({ tone: 'bad', text: err.message });
    } finally {
      setOlderLoading(false);
    }
  };

  const quote = (message) => {
    setQuoted(message);
    setMode('reply');
    area.current?.focus();
  };

  /**
   * An operator's reaction. Meta returns nothing useful for a reaction, so the
   * answer is the row with its new emoji on it, merged like any other update.
   */
  const react = async (message, emoji) => {
    if (!activeId || !message?._id) return;
    const answer = await run(() => whatsappAutomationAPI.inbox.react(activeId, message._id, emoji));
    if (answer?.data?._id) setMessages((prev) => mergePage(prev, [answer.data]));
  };

  /** A note can be corrected by whoever wrote it; the composer takes the draft. */
  const startEditNote = (message) => {
    setEditingNote({ _id: message._id });
    setMode('note');
    setText(message.body || '');
    textRef.current = message.body || '';
    area.current?.focus();
  };

  const stopEditNote = () => {
    setEditingNote(null);
    setText('');
    textRef.current = '';
    setMode('reply');
  };

  const saveEditNote = async () => {
    const body = text.trim();
    if (!editingNote || !body) return;

    const answer = await run(() => whatsappAutomationAPI.inbox.updateNote(activeId, editingNote._id, body));
    if (!answer) return;
    if (answer.data?._id) setMessages((prev) => mergePage(prev, [answer.data]));
    setEditingNote(null);
    setText('');
    textRef.current = '';
    setMode('reply');
  };

  /** A note never left this database, so removing it retracts nothing from the customer. */
  const removeNote = async (message) => {
    if (!message?._id) return;
    if (!window.confirm('Delete this internal note? Your team will no longer see it.')) return;

    const answer = await run(() => whatsappAutomationAPI.inbox.removeNote(activeId, message._id));
    if (!answer) return;
    setMessages((prev) => prev.filter((row) => row._id !== message._id));
    if (editingNote?._id === message._id) stopEditNote();
  };

  const mayEditNote = (message) => ['owner', 'manager'].includes(myRole)
    || (Boolean(message.author_id) && message.author_id === me);

  /** One more page of conversations; the page grows rather than appending. */
  const loadMore = () => {
    listSize.current = Math.min(listSize.current + 50, 500);
    reload(true);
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
              {live && <span className="wa-live" title="Live — new messages arrive on their own" />}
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
            <>
              {visible.map((row) => (
                <ConversationRow
                  key={row._id}
                  row={row}
                  active={row._id === activeId}
                  assignee={assigneeOf(row.assigned_to)}
                  onOpen={() => openThread(row._id)}
                />
              ))}
              {/* Only shown when the server said there is another page: the
                  page grows rather than appending, so the order never moves. */}
              {listMore && (
                <div style={{ padding: '8px 12px 14px' }}>
                  <button
                    type="button"
                    className="gl-btn gl-btn-ghost gl-btn-sm"
                    style={{ width: '100%' }}
                    onClick={loadMore}
                    disabled={loading}
                  >
                    <Busy busy={loading} /> Load more conversations
                  </button>
                </div>
              )}
            </>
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
                    <div className="gl-row" style={{ gap: 8, marginTop: 1, flexWrap: 'nowrap' }}>
                      <span className="gl-mono" style={{ fontSize: 10.5 }}>{prettyPhone(thread.contact?.phone)}</span>
                      {/* The 24-hour window, counted down to the second: a
                          boolean was enough to lock the composer, not enough to
                          plan a reply around. */}
                      {windowLeft !== null && (
                        <span
                          className={`wa-window-timer ${windowOpen ? '' : 'is-closed'}`}
                          title={windowOpen
                            ? 'Time left for free-form replies — an approved template is the only way back once it runs out'
                            : 'Closed: only an approved template reaches the customer now'}
                        >
                          <Clock size={10} />
                          {windowOpen ? countdown(windowLeft) : `closed ${countdown(-windowLeft)} ago`}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                <div className="gl-row" style={{ gap: 4, flexWrap: 'nowrap' }}>
                  {members.length > 0 && (
                    <select
                      className="wa-assign"
                      value={thread.assigned_to || ''}
                      onChange={(e) => assign(e.target.value)}
                      disabled={busy}
                      aria-label="Assigned to"
                      title="Who owns this thread"
                    >
                      <option value="">Unassigned</option>
                      {members.map((member) => (
                        <option key={member.user_id} value={member.user_id}>{member.name}</option>
                      ))}
                    </select>
                  )}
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

            <div className="wa-thread" ref={scroller} onScroll={onScroll}>
              {hasMore && (
                <div className="wa-thread__older">
                  <button type="button" className="gl-btn gl-btn-ghost gl-btn-sm" onClick={loadOlder} disabled={olderLoading}>
                    <Busy busy={olderLoading} /> Load earlier messages
                  </button>
                </div>
              )}
              {timeline.map((message, index, list) => {
                const previous = list[index - 1];
                const newDay = !previous || dayKey(previous.created_at) !== dayKey(message.created_at);
                return (
                  <Fragment key={message._id}>
                    {newDay && <div className="wa-day">{dayLabel(message.created_at)}</div>}
                    <Bubble
                      message={message}
                      author={message.message_type === 'note' ? assigneeOf(message.author_id) : ''}
                      onQuote={message.pending ? undefined : quote}
                      // A row Meta never issued has nothing to react to.
                      onReact={!message.pending && message.meta_id ? react : undefined}
                      onEditNote={!message.pending && mayEditNote(message) ? startEditNote : undefined}
                      onDeleteNote={!message.pending && mayEditNote(message) ? removeNote : undefined}
                    />
                  </Fragment>
                );
              })}
              {timeline.length === 0 && (
                <p className="gl-muted" style={{ fontSize: 12, textAlign: 'center' }}>No messages in this thread yet.</p>
              )}
            </div>

            {unseen > 0 && (
              <button type="button" className="wa-jump" onClick={jumpToBottom}>
                <ArrowDown size={12} /> {unseen} new message{unseen > 1 ? 's' : ''}
              </button>
            )}

            <div className="wa-inbox__composer">
              {!connected && (
                <p className="gl-help" style={{ color: 'var(--gl-warning)', marginBottom: 6 }}>
                  WhatsApp is not connected — replies are saved but will not be delivered.
                </p>
              )}

              {/* The window is a fact about the customer, not about the draft.
                  Saying so, and offering the one way back, beats letting Send
                  fail and explaining it afterwards. */}
              {!windowOpen && (
                <div className="wa-window">
                  <div style={{ minWidth: 0 }}>
                    <strong>The 24-hour window is closed.</strong>
                    <span>
                      {thread.window?.expires_at ? `It closed at ${when(thread.window.expires_at)} — ${countdown(-windowLeft)} ago. ` : ''}
                      An approved template still reaches them, and reopens the chat.
                    </span>
                  </div>
                  <button
                    type="button"
                    className="gl-btn gl-btn-primary gl-btn-sm"
                    onClick={() => setTemplateOpen(true)}
                    disabled={busy}
                  >
                    Send a template
                  </button>
                </div>
              )}

              {/* What the draft is answering. A note has no customer to answer. */}
              {quoted && !editingNote && (
                <div className="wa-composer__quote">
                  <span className="wa-quoted-ref__bar" />
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <span className="wa-quoted-ref__who">{quoted.direction === 'out' ? 'You' : 'Customer'}</span>
                    <span className="wa-quoted-ref__body">{previewOf(quoted)}</span>
                  </div>
                  <button type="button" onClick={() => setQuoted(null)} aria-label="Stop quoting" title="Stop quoting">
                    <X size={12} />
                  </button>
                </div>
              )}

              {/* A note being corrected: the composer holds it, and Send becomes
                  Update, so the original never has to be deleted and rewritten. */}
              {editingNote && (
                <div className="wa-composer__quote">
                  <StickyNote size={12} />
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <span className="wa-quoted-ref__who">Editing an internal note</span>
                    <span className="wa-quoted-ref__body">Only your team sees it — nothing goes to the customer.</span>
                  </div>
                  <button type="button" onClick={stopEditNote} aria-label="Stop editing" title="Stop editing">
                    <X size={12} />
                  </button>
                </div>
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
              <div className={`wa-composer ${mode === 'note' ? 'wa-composer--note' : ''}`}>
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
                  disabled={busy || mode === 'note'}
                  aria-label="Attach a picture or a file"
                  title={mode === 'note' ? 'A note is text only' : 'Attach a picture or a file'}
                >
                  <Paperclip size={15} />
                </button>
                <textarea
                  ref={area}
                  className="wa-composer__input"
                  rows={1}
                  value={text}
                  disabled={mode === 'reply' && !windowOpen}
                  onChange={(e) => {
                    setText(e.target.value);
                    if (e.target.value.trim() && mode === 'reply') announceTyping();
                  }}
                  onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}
                  placeholder={
                    mode === 'note'
                      ? 'Write a note for your team…'
                      : !windowOpen
                        ? 'The window is closed — send a template'
                        : attachment ? 'Add a caption…' : 'Type a reply…'
                  }
                  aria-label={mode === 'note' ? 'Write an internal note' : 'Reply to this conversation'}
                />
                <button
                  type="button"
                  className="wa-composer__send"
                  onClick={send}
                  disabled={busy || (!text.trim() && !attachment) || (mode === 'reply' && !windowOpen)}
                  aria-label={editingNote ? 'Update the note' : mode === 'note' ? 'Save the note' : attachment ? 'Send the attachment' : 'Send reply'}
                  title={editingNote ? 'Update the note' : mode === 'note' ? 'Save the note' : attachment ? 'Send the attachment' : 'Send reply'}
                >
                  {busy ? <Busy busy /> : editingNote ? <Check size={15} /> : <Send size={15} />}
                </button>
              </div>

              <div className="wa-composer__foot">
                <div className="wa-modes" role="group" aria-label="What you are writing">
                  <button
                    type="button"
                    className={`wa-mode ${mode === 'reply' ? 'is-active' : ''}`}
                    onClick={() => setMode('reply')}
                    // Half-way through a note edit there is no draft to hand to
                    // the customer: finish or cancel it first.
                    disabled={!windowOpen || Boolean(editingNote)}
                    aria-pressed={mode === 'reply'}
                    title={editingNote ? 'Finish or cancel the note first' : windowOpen ? 'Reply to the customer' : 'Text needs an open 24-hour window'}
                  >
                    Reply
                  </button>
                  <button
                    type="button"
                    className={`wa-mode ${mode === 'note' ? 'is-active' : ''}`}
                    onClick={() => setMode('note')}
                    aria-pressed={mode === 'note'}
                    title="A note only your team sees"
                  >
                    Note
                  </button>
                </div>
                {mode === 'reply' && (
                  <button
                    type="button"
                    className="gl-btn gl-btn-ghost gl-btn-sm"
                    onClick={askAssistant}
                    disabled={busy}
                    style={{ height: 24, padding: '0 8px', fontSize: 11 }}
                  >
                    <Sparkles size={12} /> Suggest
                  </button>
                )}
                <span style={{ fontSize: 9.5, color: typingSent ? 'var(--gl-success)' : 'var(--gl-ink-faint)' }}>
                  {typingSent
                    ? 'Customer sees typing…'
                    : mode === 'note'
                      ? 'Notes stay inside the dashboard'
                      : attachment
                        ? 'Enter sends the file · the caption travels with it'
                        : 'Enter sends · Shift+Enter adds a line'}
                </span>
              </div>
            </div>

            {templateOpen && (
              <TemplateSheet
                onClose={() => setTemplateOpen(false)}
                onSend={sendApprovedTemplate}
                sending={busy}
              />
            )}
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
