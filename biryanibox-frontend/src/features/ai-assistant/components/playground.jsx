// The playground: the same retrieval and the same prompt as a live reply, with
// the send step removed.
//
// This is the screen that decides whether the assistant is safe to switch on —
// it needs no WhatsApp traffic, and it shows the citations, so "it sounded
// right" can be checked against what it actually read.
//
// Laid out as a conversation rather than a list of results: the question is
// what a customer would type, the answer is what they would receive, and the
// citations are a reference the answer can be opened up to rather than a block
// that crowds it out.
import { Fragment, useEffect, useRef, useState } from 'react';
import {
  ChevronDown, CornerDownLeft, Loader2, Send, TriangleAlert,
} from 'lucide-react';

import { askQuestion, readError } from '../api';

/** The longest question the API accepts, mirrored so the counter cannot lie. */
const MAX_QUESTION = 2000;

/**
 * Where in its file a slice came from, in words the reader of the file would
 * use: a page for a PDF, a sheet and its rows for a workbook, a record range
 * for a CSV.
 *
 * The citation carries a sheet name for both spreadsheets and CSVs — the CSV
 * reader files its records under the name "CSV", and a workbook may own a
 * sheet with that same name — so a sheet name alone proves nothing. Only the
 * source's MIME can say which numbering the rows use; without the source the
 * place is described generically rather than guessed wrong.
 */
function placeOf(citation, source) {
  if (citation.page !== null && citation.page !== undefined) return `Page ${citation.page}`;

  const range = rowRange(citation);

  if (source?.mime === 'text/csv') return range === null ? 'Records' : `Records ${range}`;

  // The sheet is only trusted once the file's type is known.
  const sheet = source?.mime ? citation.sheet : null;
  if (sheet === null) return range === null ? null : `Rows ${range}`;

  return range === null ? sheet : `${sheet} · rows ${range}`;
}

/** `12` for one row, `12–18` for a span, null when the slice named none. */
function rowRange(citation) {
  if (citation.row_from === null || citation.row_from === undefined) return null;
  if (citation.row_to === null || citation.row_to === undefined || citation.row_to === citation.row_from) {
    return String(citation.row_from);
  }

  return `${citation.row_from}–${citation.row_to}`;
}

const clockOf = (at) => at.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });

export function Playground({ assistant, sources }) {
  const [question, setQuestion] = useState('');
  const [entries, setEntries] = useState([]);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');
  const scroller = useRef(null);

  // Newest at the bottom, like the thread it imitates. Only the message box is
  // scrolled — scrollIntoView would move the page under a reader halfway down.
  useEffect(() => {
    const box = scroller.current;
    if (box) box.scrollTop = box.scrollHeight;
  }, [entries.length, busy]);

  const byId = new Map(sources.map((source) => [source.id, source]));

  const ask = async () => {
    const trimmed = question.trim();
    if (!trimmed || busy) return;

    setBusy(true);
    setFailure('');
    try {
      const result = await askQuestion(trimmed);

      setEntries((current) => [
        ...current,
        { id: `${Date.now()}-${current.length}`, question: trimmed, result, at: new Date() },
      ]);
      setQuestion('');
    } catch (caught) {
      setFailure(readError(caught, 'The playground request failed.'));
    } finally {
      setBusy(false);
    }
  };

  const initial = (assistant.name || 'A').trim().charAt(0).toUpperCase() || 'A';

  return (
    <div>
      <div
        style={{
          margin: '0 auto', width: '100%', maxWidth: 680,
          height: 'min(68vh, 640px)', minHeight: 420,
          display: 'flex', flexDirection: 'column', overflow: 'hidden',
          border: '1px solid var(--gl-line)', borderRadius: 'var(--gl-r-lg)',
          background: 'var(--gl-surface)', boxShadow: 'var(--gl-shadow-1)',
        }}
      >
        <div
          className="gl-row"
          style={{
            flexShrink: 0, gap: 10, padding: '8px 12px', flexWrap: 'nowrap',
            borderBottom: '1px solid var(--gl-line)',
          }}
        >
          <span
            aria-hidden="true"
            style={{
              display: 'grid', placeItems: 'center', width: 32, height: 32, flexShrink: 0,
              borderRadius: '50%', background: 'var(--gl-accent-soft)', color: 'var(--gl-accent-hover)',
              fontSize: 12, fontWeight: 800,
            }}
          >
            {initial}
          </span>
          <div style={{ minWidth: 0, flex: 1 }}>
            <p style={{ margin: 0, fontSize: 13, fontWeight: 700, color: 'var(--gl-ink-strong)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {assistant.name}
            </p>
            <p className="gl-muted" style={{ margin: 0, fontSize: 11, lineHeight: 1.3 }}>
              Playground · nothing is sent to WhatsApp
            </p>
          </div>
          {entries.length > 0 && (
            <button type="button" className="gl-btn gl-btn-ghost gl-btn-sm" onClick={() => setEntries([])} disabled={busy}>
              Clear
            </button>
          )}
        </div>

        <div ref={scroller} style={{ minHeight: 0, flex: 1, overflowY: 'auto', padding: 12, background: 'var(--gl-surface-subtle)' }}>
          {entries.length === 0 && !busy ? (
            <div style={{ display: 'grid', placeItems: 'center', minHeight: '100%', padding: 16 }}>
              <p className="gl-muted" style={{ maxWidth: '36ch', textAlign: 'center', margin: 0, fontSize: 12 }}>
                Ask what a customer would ask. The assistant answers from its own
                material, and every answer keeps what it read one tap away.
              </p>
            </div>
          ) : (
            <ol style={{ display: 'flex', flexDirection: 'column', gap: 10, margin: 0, padding: 0, listStyle: 'none' }}>
              {entries.map((entry) => (
                <Fragment key={entry.id}>
                  <li style={{ display: 'flex', justifyContent: 'flex-end' }}>
                    <div
                      style={{
                        maxWidth: '80%', padding: '8px 12px', borderRadius: 14, borderBottomRightRadius: 4,
                        background: 'var(--gl-accent-soft)', color: 'var(--gl-ink-strong)',
                      }}
                    >
                      <p style={{ margin: 0, fontSize: 13, lineHeight: 1.6, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                        {entry.question}
                      </p>
                      <p className="gl-muted" style={{ margin: '4px 0 0', textAlign: 'right', fontSize: 10, fontVariantNumeric: 'tabular-nums' }}>
                        {clockOf(entry.at)}
                      </p>
                    </div>
                  </li>

                  <li style={{ display: 'flex', justifyContent: 'flex-start' }}>
                    <div
                      style={{
                        maxWidth: '80%', padding: '8px 12px', borderRadius: 14, borderBottomLeftRadius: 4,
                        border: '1px solid var(--gl-line)', background: 'var(--gl-surface)',
                      }}
                    >
                      {entry.result.reason === 'no-context' && (
                        <p
                          className="gl-badge gl-badge--warning"
                          style={{ margin: '0 0 6px', gap: 6, fontSize: 11 }}
                        >
                          <TriangleAlert size={12} aria-hidden="true" />
                          Nothing in the material answered this
                        </p>
                      )}

                      <p style={{ margin: 0, fontSize: 13, lineHeight: 1.6, whiteSpace: 'pre-wrap', wordBreak: 'break-word', color: 'var(--gl-ink)' }}>
                        {entry.result.answer || 'No reply was written.'}
                      </p>

                      {entry.result.citations.length > 0 && (
                        <details style={{ marginTop: 8, border: '1px solid var(--gl-line)', borderRadius: 8, background: 'var(--gl-surface-subtle)' }}>
                          <summary
                            className="gl-muted"
                            style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: '6px 8px', fontSize: 11, fontWeight: 700, cursor: 'pointer', listStyle: 'none' }}
                          >
                            <span>
                              Read from {entry.result.citations.length}{' '}
                              {entry.result.citations.length === 1 ? 'reference' : 'references'}
                            </span>
                            <ChevronDown size={12} aria-hidden="true" />
                          </summary>

                          <ul style={{ margin: 0, padding: 8, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 6, borderTop: '1px solid var(--gl-line)' }}>
                            {entry.result.citations.map((citation, index) => {
                              const place = placeOf(citation, byId.get(citation.source_id));

                              return (
                                <li
                                  key={`${entry.id}-${index}-${citation.source_id}-${citation.score}`}
                                  style={{ border: '1px solid var(--gl-line)', borderRadius: 6, background: 'var(--gl-surface)', padding: '6px 8px' }}
                                >
                                  <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 }}>
                                    <p style={{ margin: 0, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: 11.5, fontWeight: 700, color: 'var(--gl-ink-strong)' }}>
                                      {citation.title}
                                    </p>
                                    <span className="gl-muted" style={{ flexShrink: 0, fontSize: 10.5, fontVariantNumeric: 'tabular-nums' }}>
                                      {Number(citation.score || 0).toFixed(2)}
                                    </span>
                                  </div>
                                  {place !== null && (
                                    <p className="gl-muted" style={{ margin: 0, fontSize: 10.5, lineHeight: 1.3 }}>{place}</p>
                                  )}
                                  {citation.text && (
                                    <p className="gl-muted" style={{ margin: '2px 0 0', fontSize: 11, lineHeight: 1.5, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                                      {citation.text}
                                    </p>
                                  )}
                                </li>
                              );
                            })}
                          </ul>
                        </details>
                      )}

                      <p className="gl-muted" style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, margin: '6px 0 0', fontSize: 10, fontVariantNumeric: 'tabular-nums' }}>
                        {entry.result.via && <span>{entry.result.via}</span>}
                        <span>{clockOf(entry.at)}</span>
                      </p>
                    </div>
                  </li>
                </Fragment>
              ))}

              {busy && (
                <li aria-live="polite" style={{ display: 'flex', justifyContent: 'flex-start' }}>
                  <div
                    className="gl-muted"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '8px 12px', borderRadius: 14, borderBottomLeftRadius: 4, border: '1px solid var(--gl-line)', background: 'var(--gl-surface)', fontSize: 12 }}
                  >
                    <Loader2 size={14} className="animate-spin" aria-hidden="true" />
                    Reading the material…
                  </div>
                </li>
              )}
            </ol>
          )}
        </div>

        <form
          style={{ flexShrink: 0, borderTop: '1px solid var(--gl-line)', padding: 8 }}
          onSubmit={(event) => {
            event.preventDefault();
            ask();
          }}
        >
          {failure && (
            <p className="gl-error-text" role="alert" style={{ margin: '0 0 6px', padding: '0 2px' }}>{failure}</p>
          )}

          <div className="gl-row" style={{ alignItems: 'flex-end', gap: 8, flexWrap: 'nowrap' }}>
            <label className="gl-muted" htmlFor="playground-question" style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)' }}>
              Ask what a customer would ask
            </label>
            <textarea
              id="playground-question"
              className="gl-textarea"
              style={{ flex: 1, minWidth: 0, minHeight: 38, maxHeight: 120, padding: '8px 12px', resize: 'none', lineHeight: 1.35, fontSize: 13 }}
              rows={1}
              value={question}
              maxLength={MAX_QUESTION}
              onChange={(event) => setQuestion(event.target.value)}
              onKeyDown={(event) => {
                // Enter sends, Shift+Enter breaks the line: the same shape as
                // the inbox composer, so the habit carries over.
                if (event.key === 'Enter' && !event.shiftKey) {
                  event.preventDefault();
                  ask();
                }
              }}
              placeholder="Do you deliver to Anna Nagar, and how much is a kilo?"
              disabled={busy}
            />
            <button type="submit" className="gl-btn gl-btn-primary gl-btn-sm" disabled={busy || !question.trim()}>
              {busy ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />} Ask
            </button>
          </div>

          <div className="gl-row" style={{ justifyContent: 'space-between', marginTop: 4, padding: '0 2px', gap: 8 }}>
            <span className="gl-muted" style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 10.5 }}>
              <CornerDownLeft size={10} aria-hidden="true" /> Enter sends · Shift+Enter breaks the line
            </span>
            <span className="gl-muted" style={{ fontSize: 10.5, fontVariantNumeric: 'tabular-nums' }}>
              {question.length} / {MAX_QUESTION.toLocaleString('en-IN')}
            </span>
          </div>
        </form>
      </div>
    </div>
  );
}
