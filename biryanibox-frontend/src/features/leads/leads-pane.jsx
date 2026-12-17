// Leads — the numbers this workspace can message, kept outside any campaign.
//
// A campaign list belongs to that campaign and goes when the campaign goes; a
// lead is stored on the contact itself, so a number uploaded once is available
// to every later campaign — by tag or by hand — and the inbox recognises it
// when the customer writes in.
//
// The sheet reader is the campaigns one on purpose: a file that imports into a
// campaign imports here, with the same columns, the same dedupe and the same
// report.
import { useEffect, useRef, useState } from 'react';
import {
  Contact, Download, Pencil, Plus, RefreshCw, Search, Trash2, Upload, X,
} from 'lucide-react';

import {
  Busy, Empty, Field, Flash, INPUT, Loading, Pane, TEXTAREA, prettyPhone, timeAgo, useAction,
} from '../../components/whatsapp/ui';
import { readRecipientFile, recipientTemplate } from '../campaigns/recipients';
import { rupees } from '../../utils/orderBooking';
import {
  createLead, deleteLead, fetchLeads, importLeads, readError, updateLead,
} from './api';

const EMPTY = { id: null, name: '', phone: '', email: '', tags: '', notes: '' };

/** Typing is not a request each keystroke; the search settles first. */
const SEARCH_DELAY_MS = 300;

/** Tags are typed as a sentence, but stored as distinct words. */
function parseTags(text) {
  const seen = new Set();

  for (const tag of String(text ?? '').split(',')) {
    const word = tag.trim();
    if (word) seen.add(word);
  }

  return [...seen];
}

/** How an order type reads on screen. The server sends its own word. */
const ORDER_LABEL = {
  'dine-in': 'Dine-in',
  dinein: 'Dine-in',
  takeaway: 'Takeaway',
  pickup: 'Pickup',
  delivery: 'Home delivery',
};

/** "3 items · Dine-in · Table 4" — the facts, none of them invented. */
function orderWhere(order) {
  const count = order.items.length;
  const where = [ORDER_LABEL[order.order_type] ?? order.order_type, order.table_number].filter(Boolean).join(' · ');

  return [count ? `${count} item${count === 1 ? '' : 's'}` : null, where].filter(Boolean).join(' · ');
}

/**
 * Whether the customer has their own copy of this order.
 *
 * The booking stamps what it did on the note, so this is a report rather than a
 * guess: a skipped send says why it was skipped, and a refusal sends the reader
 * to the thread where the error was recorded.
 */
function deliveryLine(delivery) {
  if (!delivery) return 'Stored in the session for your team.';
  if (delivery.sent) {
    return delivery.via === 'template'
      ? 'A copy of this was sent to the customer on WhatsApp as an approved order template.'
      : 'A copy of this was sent to the customer on WhatsApp.';
  }

  if (delivery.reason === 'outside-24h') {
    return 'Kept for your team only: the customer has not written in the last 24 hours and no approved order template was available to reach them. Once a template is approved in WhatsApp Automation → Templates, this update goes out automatically.';
  }

  if (delivery.reason === 'cannot-send') return 'Kept for your team only: the WhatsApp number is not connected.';
  if (delivery.reason === 'duplicate') return 'A copy had just been sent for this order, so no second message went out.';
  if (delivery.reason === 'awaiting-kitchen-confirmation') {
    return 'Waiting for the kitchen to accept the order — the customer gets their WhatsApp update after the chef confirms.';
  }

  return 'The copy could not be sent — the thread holds the reason.';
}

function editorOf(row) {
  return {
    id: row.id,
    name: row.name ?? '',
    phone: row.phone ?? '',
    email: row.email ?? '',
    tags: (row.tags ?? []).join(', '),
    notes: row.notes ?? '',
    // The order a booking left in this lead's chat session. Read-only here:
    // it is what the customer bought, not something to retype.
    order: row.order ?? null,
  };
}

function downloadTemplate() {
  const blob = new Blob([recipientTemplate()], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');

  link.href = url;
  link.download = 'leads-template.csv';
  link.click();
  URL.revokeObjectURL(url);
}

export function LeadsPane() {
  const [query, setQuery] = useState('');
  const [needle, setNeedle] = useState('');
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const [draft, setDraft] = useState(null);
  const [confirming, setConfirming] = useState(null);
  const [importing, setImporting] = useState(false);
  const [report, setReport] = useState(null);
  const fileRef = useRef(null);
  const { busy, flash, setFlash, run } = useAction();

  useEffect(() => {
    const timer = setTimeout(() => setNeedle(query.trim()), SEARCH_DELAY_MS);

    return () => clearTimeout(timer);
  }, [query]);

  // A booking taken at a table or at the counter lands in this list while the
  // pane is open in another tab. Re-reading when the window comes back shows it
  // without anyone pressing Refresh — and the two events that mean "back" fire
  // together, so one wake-up is enough.
  useEffect(() => {
    let last = 0;

    const wake = () => {
      const now = Date.now();

      if (now - last < 1500) return;

      last = now;
      setAttempt((count) => count + 1);
    };

    const onVisible = () => {
      if (document.visibilityState === 'visible') wake();
    };

    window.addEventListener('focus', wake);
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      window.removeEventListener('focus', wake);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  // The search is the server's: it matches names and numbers on the whole table,
  // not just the page already on screen.
  useEffect(() => {
    let active = true;

    setLoading(true);

    fetchLeads(needle)
      .then((next) => {
        if (!active) return;

        setRows(Array.isArray(next) ? next : []);
        setError(null);
      })
      .catch((caught) => {
        if (!active) return;

        setError(readError(caught, 'The leads could not be read.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [needle, attempt]);

  async function takeFile(event) {
    const file = event.target.files?.[0];
    event.target.value = '';

    if (!file) return;

    setImporting(true);
    setReport(null);

    try {
      // The sheet is cleaned here first so the report can count what the file
      // itself repeated; the server cleans again and its counts are the ones
      // that decide what was stored.
      const read = await readRecipientFile(file);
      const answer = await importLeads(
        read.rows.map((row) => ({
          phone: row.phone,
          name: row.name || undefined,
          email: row.email || undefined,
          identity: row.identity || undefined,
        })),
      );

      setReport({
        added: answer.added,
        duplicates: answer.duplicates.count + read.duplicates.count,
        invalid: answer.invalid.count + read.invalid.count,
        skipped: [...read.invalid.rows, ...answer.invalid.rows]
          .map((row) => row.phone || 'a row with no number')
          .slice(0, 8),
      });
      setAttempt((count) => count + 1);
    } catch (caught) {
      setFlash({ tone: 'bad', text: readError(caught, 'That sheet could not be read.') });
    } finally {
      setImporting(false);
    }
  }

  async function save() {
    const phone = draft.phone.trim();

    if (phone.replace(/\D/g, '').length < 6) {
      setFlash({ tone: 'bad', text: 'A lead needs a phone number with its country code.' });
      return;
    }

    const payload = {
      name: draft.name.trim(),
      phone,
      email: draft.email.trim() || null,
      tags: parseTags(draft.tags),
      notes: draft.notes,
    };

    const saved = await run(
      () => (draft.id ? updateLead(draft.id, payload) : createLead(payload)),
      draft.id ? 'Lead updated' : 'Lead added',
    );

    if (saved) {
      setDraft(null);
      setAttempt((count) => count + 1);
    }
  }

  async function remove(row) {
    setConfirming(null);

    await run(async () => {
      await deleteLead(row.id);
      setAttempt((count) => count + 1);
    }, 'Lead deleted');
  }

  const columns = [
    { key: 'lead', label: 'Lead' },
    { key: 'order', label: 'Last order', className: 'hidden sm:table-cell' },
    { key: 'email', label: 'Email', className: 'hidden lg:table-cell' },
    { key: 'tags', label: 'Tags', className: 'hidden md:table-cell' },
    { key: 'chats', label: 'Chats', className: 'is-num' },
    { key: 'added', label: 'Added', className: 'hidden md:table-cell' },
    { key: 'actions', label: '' },
  ];

  const cells = rows.map((row) => [
    <div key="lead">
      <div style={{ fontWeight: 700, color: 'var(--gl-ink-strong)' }}>{row.name || 'Unnamed lead'}</div>
      <div className="gl-muted" style={{ fontSize: 11.5, marginTop: 2 }}>{prettyPhone(row.phone)}</div>
    </div>,
    // The booking the customer placed: what it came to, and a way into the
    // lead where the lines and the session's greeting are spelled out.
    row.order ? (
      <button
        key="order"
        type="button"
        onClick={() => setDraft(editorOf(row))}
        title={row.order.items.map((item) => `${item.name} × ${item.quantity}`).join(', ')}
        style={{
          display: 'grid', gap: 2, padding: 0, border: 'none', background: 'none',
          textAlign: 'left', cursor: 'pointer', font: 'inherit',
        }}
      >
        <span style={{ fontWeight: 600, fontSize: 12.5, color: 'var(--gl-ink-strong)' }}>
          {rupees(row.order.total ?? 0)}
        </span>
        <span className="gl-muted" style={{ fontSize: 11.5 }}>{orderWhere(row.order)}</span>
      </button>
    ) : <span className="gl-muted" key="order" style={{ fontSize: 12 }}>—</span>,
    <span className="gl-muted" key="email" style={{ fontSize: 12 }}>{row.email || '—'}</span>,
    <div className="gl-row" key="tags" style={{ gap: 4, flexWrap: 'wrap' }}>
      {(row.tags ?? []).length > 0
        ? row.tags.map((tag) => <span className="gl-badge gl-badge--neutral" key={tag}>{tag}</span>)
        : <span className="gl-muted" style={{ fontSize: 12 }}>—</span>}
    </div>,
    <span className="gl-muted" key="chats">{row._count?.conversations ?? 0}</span>,
    <span className="gl-muted" key="added" style={{ fontSize: 11.5 }}>{timeAgo(row.created_at)}</span>,
    confirming === row.id ? (
      <div className="gl-row" key="actions" style={{ gap: 4, justifyContent: 'flex-end' }}>
        <button className="gl-btn gl-btn-danger gl-btn-sm" disabled={busy} onClick={() => remove(row)} type="button">
          Delete
        </button>
        <button className="gl-btn gl-btn-ghost gl-btn-sm" onClick={() => setConfirming(null)} type="button">No</button>
      </div>
    ) : (
      <div className="gl-row" key="actions" style={{ gap: 4, justifyContent: 'flex-end' }}>
        <button
          aria-label={`Edit ${row.name || row.phone}`}
          className="gl-btn gl-btn-ghost gl-btn-sm"
          onClick={() => setDraft(editorOf(row))}
          type="button"
        >
          <Pencil size={13} />
        </button>
        <button
          aria-label={`Delete ${row.name || row.phone}`}
          className="gl-btn gl-btn-ghost gl-btn-sm"
          onClick={() => setConfirming(row.id)}
          type="button"
        >
          <Trash2 size={13} style={{ color: 'var(--gl-error)' }} />
        </button>
      </div>
    ),
  ]);

  return (
    <Pane
      eyebrow="Audience"
      title="Leads"
      description="Every number this workspace can message. Upload an Excel sheet or CSV once, then a campaign can send to these leads by tag or by hand."
      actions={(
        <div className="gl-row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <button
            className="gl-btn gl-btn-secondary"
            disabled={importing}
            onClick={() => fileRef.current?.click()}
            type="button"
          >
            <Busy busy={importing} />
            <Upload size={15} aria-hidden="true" />
            Import Excel or CSV
          </button>
          <button className="gl-btn gl-btn-primary" onClick={() => setDraft({ ...EMPTY })} type="button">
            <Plus size={15} aria-hidden="true" />
            New lead
          </button>
        </div>
      )}
    >
      <input
        accept=".xlsx,.xlsm,.csv,.txt"
        hidden
        onChange={takeFile}
        ref={fileRef}
        type="file"
      />

      <Flash flash={flash} onDismiss={() => setFlash(null)} />

      {report ? (
        <div className="gl-panel" style={{ padding: 12 }}>
          <div className="gl-row" style={{ justifyContent: 'space-between', gap: 12, alignItems: 'flex-start' }}>
            <div style={{ minWidth: 0 }}>
              <span className="gl-eyebrow">Last import</span>
              <p style={{ margin: '2px 0 0', fontSize: 12.5, color: 'var(--gl-ink)' }}>
                <strong>{report.added}</strong> added
                {report.duplicates ? ` · ${report.duplicates} already here` : ''}
                {report.invalid ? ` · ${report.invalid} skipped` : ''}.
              </p>
              {report.skipped.length > 0 ? (
                <p className="gl-muted" style={{ margin: '4px 0 0', fontSize: 11.5 }}>
                  Skipped: {report.skipped.join(', ')}
                </p>
              ) : null}
            </div>
            <button className="gl-btn gl-btn-ghost gl-btn-sm" onClick={() => setReport(null)} type="button">
              <X size={14} aria-hidden="true" />
              Close
            </button>
          </div>
        </div>
      ) : null}

      {draft ? (
        <div className="gl-panel">
          <div className="gl-panel-head">
            <div>
              <span className="gl-eyebrow">{draft.id ? 'Editing' : 'New lead'}</span>
              <h3 className="gl-h3" style={{ margin: 0, fontSize: 15 }}>
                {draft.name || 'Untitled lead'}
              </h3>
            </div>
            <button className="gl-btn gl-btn-ghost gl-btn-sm" onClick={() => setDraft(null)} type="button">
              <X size={14} aria-hidden="true" />
              Close
            </button>
          </div>

          <div className="gl-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))' }}>
            <Field label="Name">
              <input
                className={INPUT}
                onChange={(event) => setDraft({ ...draft, name: event.target.value })}
                placeholder="Ravi Kumar"
                value={draft.name}
              />
            </Field>
            <Field help="Digits with the country code: 919876543210." label="Phone">
              <input
                className={INPUT}
                onChange={(event) => setDraft({ ...draft, phone: event.target.value })}
                placeholder="+91 98765 43210"
                value={draft.phone}
              />
            </Field>
            <Field label="Email">
              <input
                className={INPUT}
                onChange={(event) => setDraft({ ...draft, email: event.target.value })}
                placeholder="ravi@example.com"
                type="email"
                value={draft.email}
              />
            </Field>
            <Field help="Comma separated. A campaign can target them." label="Tags">
              <input
                className={INPUT}
                onChange={(event) => setDraft({ ...draft, tags: event.target.value })}
                placeholder="vip, wholesale"
                value={draft.tags}
              />
            </Field>
          </div>

          {/* What the customer bought, exactly as the session holds it. It is
              read here and never edited: the note is a record of an order,
              not a field somebody types over. */}
          {draft.order ? (
            <div
              style={{
                border: '1px solid var(--gl-line)', borderRadius: 'var(--gl-r-md)',
                padding: 12, background: 'var(--gl-surface)',
              }}
            >
              <div className="gl-row" style={{ justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                <span className="gl-eyebrow">Last order</span>
                <span className="gl-muted" style={{ fontSize: 11.5 }}>
                  {orderWhere(draft.order)}{draft.order.placed_at ? ` · ${timeAgo(draft.order.placed_at)}` : ''}
                </span>
              </div>

              <div className="gl-stack" style={{ gap: 4, marginTop: 8 }}>
                {draft.order.items.map((item, index) => (
                  <div
                    key={`${item.name}-${index}`}
                    className="gl-row"
                    style={{ justifyContent: 'space-between', gap: 12, fontSize: 12.5 }}
                  >
                    <span style={{ color: 'var(--gl-ink)' }}>{item.name} × {item.quantity}</span>
                    <span className="gl-muted" style={{ fontVariantNumeric: 'tabular-nums' }}>
                      {rupees(item.line_total)}
                    </span>
                  </div>
                ))}

                <div
                  className="gl-row"
                  style={{
                    justifyContent: 'space-between', gap: 12, marginTop: 4, paddingTop: 6,
                    borderTop: '1px solid var(--gl-line)', fontSize: 13, fontWeight: 700,
                    color: 'var(--gl-ink-strong)',
                  }}
                >
                  <span>Total</span>
                  <span style={{ fontVariantNumeric: 'tabular-nums' }}>{rupees(draft.order.total ?? 0)}</span>
                </div>
              </div>

              {/* The note is always stored; the customer's copy went out only
                  inside the 24-hour window, and the server said which. */}
              {draft.order.note ? (
                <details style={{ marginTop: 10 }}>
                  <summary style={{ cursor: 'pointer', fontSize: 12, color: 'var(--gl-ink-muted)' }}>
                    The order message
                  </summary>
                  <p className="gl-muted" style={{ margin: '6px 0 0', fontSize: 11.5 }}>
                    {deliveryLine(draft.order.delivery)}
                  </p>
                  <pre
                    style={{
                      margin: '6px 0 0', padding: 10, borderRadius: 8, background: 'var(--gl-surface-sunken)',
                      fontFamily: 'inherit', fontSize: 12.5, lineHeight: 1.55, whiteSpace: 'pre-wrap',
                      color: 'var(--gl-ink)',
                    }}
                  >
                    {draft.order.note}
                  </pre>
                </details>
              ) : null}
            </div>
          ) : null}

          <Field label="Notes">
            <textarea
              className={TEXTAREA}
              onChange={(event) => setDraft({ ...draft, notes: event.target.value })}
              placeholder="Prefers evening delivery, no onion."
              rows={2}
              value={draft.notes}
            />
          </Field>

          <div className="gl-row" style={{ gap: 8, justifyContent: 'flex-end' }}>
            <button className="gl-btn gl-btn-secondary" onClick={() => setDraft(null)} type="button">Cancel</button>
            <button className="gl-btn gl-btn-primary" disabled={busy} onClick={save} type="button">
              <Busy busy={busy} />
              {draft.id ? 'Save changes' : 'Add lead'}
            </button>
          </div>
        </div>
      ) : null}

      <div className="gl-row" style={{ gap: 8, flexWrap: 'wrap' }}>
        <div style={{ position: 'relative', flex: '1 1 240px', maxWidth: 380 }}>
          <Search
            aria-hidden="true"
            size={15}
            style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--gl-ink-faint)' }}
          />
          <input
            aria-label="Search leads"
            className={INPUT}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search a name or a number"
            style={{ paddingLeft: 32 }}
            value={query}
          />
        </div>
        <button className="gl-btn gl-btn-ghost gl-btn-sm" onClick={downloadTemplate} type="button">
          <Download size={14} aria-hidden="true" />
          Template
        </button>
        <button
          className="gl-btn gl-btn-ghost gl-btn-sm"
          disabled={loading}
          onClick={() => setAttempt((count) => count + 1)}
          type="button"
        >
          <RefreshCw aria-hidden="true" className={loading ? 'animate-spin' : undefined} size={14} />
          Refresh
        </button>
        <span className="gl-muted" style={{ alignSelf: 'center', fontSize: 12 }}>
          {needle
            ? `${rows.length} matching lead${rows.length === 1 ? '' : 's'}`
            : `${rows.length} lead${rows.length === 1 ? '' : 's'}`}
        </span>
      </div>

      {loading && rows.length === 0 ? <Loading /> : error ? (
        <Empty icon={Contact} title="Could not load leads" body={error} />
      ) : rows.length === 0 ? (
        <Empty
          icon={Contact}
          title={needle ? 'No lead matches that search' : 'No leads yet'}
          body={needle
            ? 'Try part of a name, or the last digits of a number.'
            : 'Import a sheet of numbers once, and every campaign can send to them — by tag or by hand.'}
          action={needle ? null : (
            <button className="gl-btn gl-btn-primary gl-btn-sm" onClick={() => fileRef.current?.click()} type="button">
              <Upload size={14} aria-hidden="true" />
              Import Excel or CSV
            </button>
          )}
        />
      ) : (
        <div className="gl-table-wrap">
          <table className="gl-table">
            <thead>
              <tr>
                {columns.map((column) => (
                  <th className={column.className} key={column.key}>{column.label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {cells.map((row, index) => (
                <tr key={rows[index].id}>
                  {row.map((cell, at) => (
                    <td className={columns[at]?.className} key={columns[at]?.key ?? at}>{cell}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Pane>
  );
}
