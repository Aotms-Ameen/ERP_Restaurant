// Activity tab — one run per row, newest first, with the total above it.
//
// Nothing here is live: a run is written by the server as it answers, so the
// table is read when the tab opens and when the operator asks again. Paging is
// a cursor, which is how a year of replies is read without a fixed cap.
import { useEffect, useState } from 'react';
import { Loader2, RefreshCw } from 'lucide-react';

import { Kpi, timeAgo } from '../../../components/whatsapp/ui';
import { fetchRuns, readError } from '../api';

/** One screenful. The endpoint caps at 100; paging is how a year gets read. */
const PAGE = 25;

/** Every state a run can be stored in, in the pill it is drawn in. */
const STATUS = {
  QUEUED: { label: 'Queued', tone: 'warning' },
  CLAIMED: { label: 'Running', tone: 'warning' },
  SENT: { label: 'Sent', tone: 'accent' },
  SKIPPED: { label: 'Skipped', tone: 'neutral' },
  FAILED: { label: 'Failed', tone: 'error' },
};

/** The one-word `reason` column, as a sentence a person can act on. */
const REASONS = {
  'no-context': 'Nothing in the material matched',
  handoff: 'Handed to a person',
  'test-mode': 'Test mode — this number was not listed',
};

const latency = (ms) => {
  if (ms === null || ms === undefined) return '—';
  if (ms < 1000) return `${ms} ms`;
  return `${(ms / 1000).toFixed(1)} s`;
};

export function ActivityTable({ usage }) {
  const [runs, setRuns] = useState(null);
  const [totals, setTotals] = useState(usage || null);
  const [cursor, setCursor] = useState(null);
  const [loading, setLoading] = useState(true);
  const [paging, setPaging] = useState(false);
  const [failure, setFailure] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;

    fetchRuns({ limit: PAGE })
      .then((next) => {
        if (!active) return;
        setRuns(next.runs || []);
        setTotals(next.usage || null);
        setCursor(next.nextCursor || null);
        setFailure('');
      })
      .catch((caught) => {
        if (!active) return;
        setFailure(readError(caught, 'The activity could not be read.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [attempt]);

  /** A cursor page is appended, never merged: the rows are already unique. */
  const older = async () => {
    if (!cursor || paging) return;

    setPaging(true);
    try {
      const next = await fetchRuns({ limit: PAGE, cursor });
      setRuns((current) => [...(current || []), ...(next.runs || [])]);
      setCursor(next.nextCursor || null);
    } catch (caught) {
      setFailure(readError(caught, 'Older runs could not be read.'));
    } finally {
      setPaging(false);
    }
  };

  const reload = () => {
    setLoading(true);
    setAttempt((count) => count + 1);
  };

  return (
    <section className="gl-stack" style={{ gap: 12 }}>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2" style={{ maxWidth: 520 }}>
        <Kpi label="Runs" value={(totals?.runs ?? 0).toLocaleString('en-IN')} />
        <Kpi label="Replies sent" value={(totals?.replies ?? 0).toLocaleString('en-IN')} ink="#15803d" soft="var(--gl-success-soft)" />
        <Kpi label="Last run" value={totals?.last_at ? timeAgo(totals.last_at) : '—'} />
      </div>

      <div className="gl-row" style={{ justifyContent: 'space-between', alignItems: 'flex-end', gap: 8 }}>
        <p className="gl-muted" style={{ margin: 0, fontSize: 11.5, maxWidth: 520 }}>
          Every run for this assistant, newest first. Answering is local, so a run
          costs nothing but the seconds it took.
        </p>
        <button type="button" className="gl-btn gl-btn-secondary gl-btn-sm" onClick={reload} disabled={loading}>
          <RefreshCw size={13} className={loading ? 'animate-spin' : undefined} /> Refresh
        </button>
      </div>

      {failure && (
        <p className="gl-error-text" role="alert">{failure}</p>
      )}

      {runs === null && loading ? (
        <div style={{ display: 'grid', placeItems: 'center', height: 160, border: '1px solid var(--gl-line)', borderRadius: 'var(--gl-r-md)', background: 'var(--gl-surface)' }}>
          <Loader2 size={20} className="animate-spin" style={{ color: 'var(--gl-ink-faint)' }} />
        </div>
      ) : (
        <div className="gl-table-wrap">
          <table className="gl-table">
            <thead>
              <tr>
                <th>When</th>
                <th>Kind</th>
                <th>Status</th>
                <th>Why</th>
                <th className="is-num">Took</th>
                <th>Conversation</th>
              </tr>
            </thead>
            <tbody>
              {(runs || []).length === 0 ? (
                <tr>
                  <td colSpan={6} className="gl-muted" style={{ textAlign: 'center', padding: '18px 14px' }}>
                    No runs yet. One appears here when the assistant answers a customer,
                    or when you ask a question on the Playground.
                  </td>
                </tr>
              ) : (
                runs.map((run) => {
                  const style = STATUS[run.status] || { label: run.status, tone: 'neutral' };

                  return (
                    <tr key={run.id}>
                      <td className="gl-muted" style={{ whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums', fontSize: 12 }}>
                        {timeAgo(run.created_at)}
                      </td>
                      <td style={{ whiteSpace: 'nowrap', fontSize: 12 }}>
                        {run.kind === 'PLAYGROUND' ? 'Playground' : 'Reply'}
                      </td>
                      <td>
                        <span className={`gl-badge gl-badge--${style.tone}`}>{style.label}</span>
                      </td>
                      <td style={{ maxWidth: 260 }}>
                        {run.reason ? (
                          <span className="gl-muted" style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={run.reason}>
                            {REASONS[run.reason] || run.reason}
                          </span>
                        ) : null}
                        {run.error ? (
                          <span className="gl-error-text" style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={run.error}>
                            {run.error}
                          </span>
                        ) : null}
                        {!run.reason && !run.error ? <span className="gl-muted">—</span> : null}
                      </td>
                      <td className="is-num gl-muted" style={{ whiteSpace: 'nowrap', fontSize: 12 }}>
                        {latency(run.latency_ms)}
                      </td>
                      <td>
                        {run.conversation_id ? (
                          <span className="gl-mono" style={{ fontSize: 11 }} title={run.conversation_id}>
                            {String(run.conversation_id).slice(-8)}
                          </span>
                        ) : (
                          <span className="gl-muted">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}

      {cursor && (
        <div className="gl-row" style={{ justifyContent: 'center' }}>
          <button type="button" className="gl-btn gl-btn-secondary gl-btn-sm" onClick={older} disabled={paging}>
            {paging ? <Loader2 size={13} className="animate-spin" /> : null} Load older runs
          </button>
        </div>
      )}
    </section>
  );
}
