// One template, opened.
//
// The left half is the message as it was approved — the same card the list
// shows, because that is what the numbers on the right are numbers *about*.
// The right half is money, then volume, then the shape of the window.
//
// Meta's numbers are the authority for performance and cost. Unique replies
// are counted from this workspace's own message log, because Meta publishes no
// replies metric at all — and a failed Meta read keeps them on screen rather
// than replacing the page with an error.
import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCheck,
  CircleAlert,
  Eye,
  Loader2,
  MessageCircle,
  MousePointerClick,
  Pencil,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
  Wallet,
} from 'lucide-react';

import { deleteTemplate, enableTemplateInsights, fetchTemplate, fetchTemplateAnalytics } from '../api';
import { canDelete, editBlocker } from '../edit-draft';
import { categoryLabel, moneyLabel, statusLabel, statusTone, updatedLabel } from '../format';
import { languageLabel } from '../languages';
import { CHART_COLORS, KpiTile, MultiTrendCard } from './charts';
import { TemplateCard } from './template-card';

/** Meta serves ninety days; these are the windows worth offering. */
const WINDOWS = [7, 30, 90];

/**
 * How often the figures re-read themselves. Meta's rollup is daily, but a click
 * counter is the number people doubt, so a minute is cheap enough to be honest
 * and slow enough to stay quiet.
 */
const REFRESH_MS = 60_000;

const TONES = {
  ok: { border: 'rgba(22,163,74,0.45)', background: 'var(--gl-success-soft)', color: 'var(--gl-ink)' },
  waiting: { border: 'rgba(217,119,6,0.45)', background: 'var(--gl-warning-soft)', color: 'var(--gl-ink)' },
  bad: { border: 'rgba(220,38,38,0.35)', background: 'var(--gl-error-soft)', color: 'var(--gl-ink)' },
  muted: { border: 'var(--gl-line)', background: 'var(--gl-surface-sunken)', color: 'var(--gl-ink-muted)' },
};

export function TemplateDetail({ id, onBack, onEdit, onDeleted, notify }) {
  const [facts, setFacts] = useState(null);
  const [stats, setStats] = useState(null);
  const [days, setDays] = useState(30);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [readAt, setReadAt] = useState(null);

  useEffect(() => {
    let active = true;

    Promise.all([fetchTemplate(id), fetchTemplateAnalytics(id, days)])
      .then(([row, read]) => {
        if (!active) return;

        setFacts(row);
        setStats(read);
        setReadAt(Date.now());
        setError(null);
      })
      .catch((caught) => {
        if (!active) return;

        setError(readReason(caught));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id, days, attempt]);

  /**
   * The URL-click figure is the number this screen is re-opened for, so it is
   * read again on its own: every minute while the tab is visible, and once more
   * the moment it is looked at again. The re-read is quiet — the spinner belongs
   * to the Refresh button, not to the clock.
   */
  useEffect(() => {
    const tick = () => {
      if (document.visibilityState !== 'visible') return;

      setAttempt((count) => count + 1);
    };

    const timer = setInterval(tick, REFRESH_MS);
    document.addEventListener('visibilitychange', tick);

    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, []);

  async function turnOnInsights() {
    setBusy(true);

    try {
      await enableTemplateInsights();

      setConfirming(false);
      setStats((current) => (current ? { ...current, insightsEnabled: true } : current));
      // The first numbers appear at the next daily rollup, so re-reading now
      // would only prove the switch was accepted.
      setAttempt((count) => count + 1);

      notify?.({
        tone: 'ok',
        text: "Insights are on. Meta now records this template's performance for the whole number. Numbers appear from the next daily rollup.",
      });
    } catch (caught) {
      notify?.({ tone: 'bad', text: `Meta refused the switch. ${readReason(caught)}` });
    } finally {
      setBusy(false);
    }
  }

  /**
   * Deletes one language at Meta, then leaves the screen. The list is where the
   * row stops appearing, so returning to it is the only honest destination —
   * this screen is about a template that no longer exists.
   */
  async function remove() {
    setRemoving(true);

    try {
      await deleteTemplate(id);

      notify?.({
        tone: 'ok',
        text: `Deleted at Meta. ${facts?.name ?? 'The template'} is gone. Meta holds the name for 30 days, so a new template cannot reuse it before then.`,
      });

      onDeleted?.();
    } catch (caught) {
      notify?.({ tone: 'bad', text: `Meta refused the deletion. ${readReason(caught)}` });
    } finally {
      setRemoving(false);
    }
  }

  if (!facts) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <BackLink onBack={onBack} />
        {loading ? (
          <div
            style={{
              display: 'grid',
              height: 256,
              placeItems: 'center',
              borderRadius: 'var(--gl-r-lg)',
              border: '1px solid var(--gl-line)',
              background: 'var(--gl-surface)',
            }}
          >
            <Loader2 size={20} className="animate-spin" style={{ color: 'var(--gl-ink-muted)' }} />
          </div>
        ) : (
          <div
            style={{
              borderRadius: 'var(--gl-r-lg)',
              border: '1px solid var(--gl-line)',
              background: 'var(--gl-surface)',
              padding: 24,
            }}
          >
            <h2 style={{ margin: 0, fontSize: 14, fontWeight: 600, color: 'var(--gl-ink-strong)' }}>
              This template could not be read
            </h2>
            <p style={{ margin: '6px 0 0', maxWidth: 560, fontSize: 13, lineHeight: 1.6, color: 'var(--gl-ink-muted)' }}>
              {error ?? 'The request failed.'}
            </p>
            <button
              className="gl-btn gl-btn-secondary"
              onClick={() => {
                setLoading(true);
                setAttempt((count) => count + 1);
              }}
              type="button"
              style={{ marginTop: 16 }}
            >
              <RefreshCw size={15} aria-hidden="true" />
              Try again
            </button>
          </div>
        )}
      </div>
    );
  }

  const tone = statusTone(facts.status);
  // Meta refuses an edit while a template is in review or disabled, so the
  // control is absent rather than present and failing. The edit screen repeats
  // the check: a link is not a permission.
  const canEdit = editBlocker(facts) === null;
  const deletable = canDelete(facts);
  const money = (value) => moneyLabel(value, stats?.currency ?? null);
  const performance = stats?.performance;
  const watched = new Set(stats?.unavailable ?? []);
  // The window the figures were actually taken over. Meta answers with the
  // window it applied, so the captions follow the payload rather than the
  // button that was pressed — a label can never promise a period the numbers
  // do not cover.
  const windowDays = stats?.window?.days ?? days;

  const lines = [
    { label: 'Sent', color: CHART_COLORS.accent, points: countSeries(stats, (day) => day.sent) },
    { label: 'Delivered', color: CHART_COLORS.info, points: countSeries(stats, (day) => day.delivered) },
    { label: 'Read', color: CHART_COLORS.success, points: countSeries(stats, (day) => day.read) },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <BackLink onBack={onBack} />

        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
              <h1
                className="gl-mono"
                style={{
                  margin: 0,
                  fontSize: 20,
                  fontWeight: 600,
                  letterSpacing: '-0.01em',
                  color: 'var(--gl-ink-strong)',
                }}
              >
                {facts.name}
              </h1>
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  borderRadius: 'var(--gl-r-pill)',
                  border: `1px solid ${TONES[tone].border}`,
                  background: TONES[tone].background,
                  color: TONES[tone].color,
                  padding: '2px 8px',
                  fontSize: 11.5,
                  fontWeight: 500,
                  whiteSpace: 'nowrap',
                }}
              >
                {statusLabel(facts.status)}
              </span>
            </div>
            <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--gl-ink-muted)' }}>
              {categoryLabel(facts.category)} · {languageLabel(facts.language)} · updated{' '}
              {updatedLabel(facts.updatedAt)}
            </p>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'flex-end', gap: 8 }}>
            {canEdit ? (
              <button className="gl-btn gl-btn-secondary gl-btn-sm" onClick={onEdit} type="button">
                <Pencil size={14} aria-hidden="true" />
                Edit
              </button>
            ) : null}
            {deletable ? (
              <button
                className="gl-btn gl-btn-ghost gl-btn-sm"
                disabled={removing}
                onClick={() => setConfirmDelete(true)}
                type="button"
              >
                <Trash2 size={14} aria-hidden="true" />
                Delete
              </button>
            ) : null}
            <div
              aria-label="Reporting window"
              role="group"
              style={{
                display: 'flex',
                borderRadius: 'var(--gl-r-md)',
                border: '1px solid var(--gl-line)',
                background: 'var(--gl-surface)',
                padding: 2,
              }}
            >
              {WINDOWS.map((value) => (
                <button
                  aria-pressed={days === value}
                  key={value}
                  onClick={() => {
                    if (value === days) return;

                    // The old numbers stay on screen until the new window
                    // answers; the spinner is the only thing that moves.
                    setLoading(true);
                    setDays(value);
                  }}
                  type="button"
                  style={{
                    borderRadius: 'var(--gl-r-sm)',
                    border: 'none',
                    padding: '6px 10px',
                    fontSize: 12.5,
                    fontWeight: 600,
                    fontFamily: 'inherit',
                    cursor: 'pointer',
                    background: days === value ? 'var(--gl-surface-sunken)' : 'transparent',
                    color: days === value ? 'var(--gl-ink-strong)' : 'var(--gl-ink-muted)',
                    boxShadow: days === value ? 'var(--gl-shadow-1)' : 'none',
                  }}
                >
                  {value}d
                </button>
              ))}
            </div>
            <button
              className="gl-btn gl-btn-secondary gl-btn-sm"
              disabled={loading}
              onClick={() => {
                setLoading(true);
                setAttempt((count) => count + 1);
              }}
              type="button"
            >
              <RefreshCw size={14} className={loading ? 'animate-spin' : undefined} aria-hidden="true" />
              Refresh
            </button>
          </div>
        </div>
      </div>

      {confirmDelete ? (
        <div
          style={{
            borderRadius: 'var(--gl-r-lg)',
            border: '1px solid rgba(220,38,38,0.35)',
            background: 'var(--gl-error-soft)',
            padding: 16,
          }}
        >
          <h2
            style={{
              margin: 0,
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              fontSize: 13,
              fontWeight: 600,
              color: 'var(--gl-ink-strong)',
            }}
          >
            <Trash2 size={16} aria-hidden="true" style={{ color: 'var(--gl-error)' }} />
            Delete {facts.name}?
          </h2>
          <p
            style={{
              margin: '6px 0 0',
              maxWidth: 680,
              fontSize: 12.5,
              lineHeight: 1.6,
              color: 'var(--gl-ink-muted)',
            }}
          >
            This deletes the {languageLabel(facts.language)} version at Meta. Campaigns already sent keep their
            history, but anything still scheduled with this template will fail when it tries to send. Messages
            already queued keep going out until they are delivered, so the deletion can take up to 30 days to
            finish — and Meta then holds the name for another 30 days, so a new template cannot reuse it.
          </p>
          <div style={{ marginTop: 12, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
            <button
              className="gl-btn gl-btn-danger gl-btn-sm"
              disabled={removing}
              onClick={() => void remove()}
              type="button"
            >
              {removing ? (
                <>
                  <Loader2 size={14} className="animate-spin" aria-hidden="true" />
                  Deleting…
                </>
              ) : (
                'Delete at Meta'
              )}
            </button>
            <button
              className="gl-btn gl-btn-secondary gl-btn-sm"
              disabled={removing}
              onClick={() => setConfirmDelete(false)}
              type="button"
            >
              Keep it
            </button>
          </div>
        </div>
      ) : null}

      {error ? (
        <p
          role="alert"
          style={{
            margin: 0,
            borderRadius: 'var(--gl-r-md)',
            border: '1px solid rgba(220,38,38,0.35)',
            background: 'var(--gl-error-soft)',
            padding: '8px 12px',
            fontSize: 12.5,
            lineHeight: 1.55,
            color: 'var(--gl-ink)',
          }}
        >
          {error}
        </p>
      ) : null}

      <div className="xl:grid-cols-[minmax(0,24rem)_minmax(0,1fr)]" style={{ display: 'grid', gap: 20 }}>
        <aside style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <ul style={{ margin: 0, padding: 0, listStyle: 'none' }}>
            <TemplateCard row={facts} />
          </ul>

          <dl
            style={{
              margin: 0,
              borderRadius: 'var(--gl-r-lg)',
              border: '1px solid var(--gl-line)',
              background: 'var(--gl-surface)',
              padding: '12px 16px',
              fontSize: 13,
            }}
          >
            {[
              ['Template name', facts.name],
              ['Language', languageLabel(facts.language)],
              ['Category', categoryLabel(facts.category)],
              ['Meta template id', facts.metaId ?? 'not assigned yet'],
              ['Sample image', facts.hasMedia ? 'stored in this workspace' : 'none'],
              ['Last change', updatedLabel(facts.updatedAt)],
            ].map(([label, value], index, all) => (
              <div
                key={label}
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  justifyContent: 'space-between',
                  gap: 12,
                  borderBottom: index === all.length - 1 ? 'none' : '1px solid var(--gl-line)',
                  padding: index === 0 ? '4px 0 8px' : index === all.length - 1 ? '8px 0 4px' : '8px 0',
                }}
              >
                <dt style={{ flexShrink: 0, margin: 0, color: 'var(--gl-ink-muted)' }}>{label}</dt>
                <dd
                  style={{
                    margin: 0,
                    textAlign: 'right',
                    fontWeight: 500,
                    wordBreak: 'break-all',
                    color: 'var(--gl-ink)',
                  }}
                >
                  {value}
                </dd>
              </div>
            ))}
          </dl>
        </aside>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {stats?.warning ? (
            <p
              style={{
                margin: 0,
                display: 'flex',
                alignItems: 'flex-start',
                gap: 8,
                borderRadius: 'var(--gl-r-md)',
                border: '1px solid rgba(217,119,6,0.45)',
                background: 'var(--gl-warning-soft)',
                padding: '10px 12px',
                fontSize: 12.5,
                lineHeight: 1.6,
                color: 'var(--gl-ink)',
              }}
            >
              <CircleAlert size={16} aria-hidden="true" style={{ marginTop: 2, flexShrink: 0 }} />
              <span>
                {watched.size > 0 ? `Meta did not answer for ${[...watched].join(' and ').toLowerCase()}. ` : ''}
                {stats.warning}
              </span>
            </p>
          ) : null}

          {stats && !stats.insightsEnabled ? (
            <div
              style={{
                borderRadius: 'var(--gl-r-lg)',
                border: '1px solid var(--gl-accent-line)',
                background: 'var(--gl-accent-soft)',
                padding: 16,
              }}
            >
              <h2
                style={{
                  margin: 0,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  fontSize: 13,
                  fontWeight: 600,
                  color: 'var(--gl-ink-strong)',
                }}
              >
                <Sparkles size={16} aria-hidden="true" style={{ color: 'var(--gl-accent)' }} />
                Template insights are off
              </h2>
              <p
                style={{
                  margin: '6px 0 0',
                  maxWidth: 680,
                  fontSize: 12.5,
                  lineHeight: 1.6,
                  color: 'var(--gl-ink-muted)',
                }}
              >
                Meta only reports per-template performance once insights are switched on for the WhatsApp
                account. The switch is one-way and applies to every template on this number, so it is a decision
                rather than a toggle.
              </p>

              {confirming ? (
                <div style={{ marginTop: 12, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
                  <button className="gl-btn gl-btn-primary gl-btn-sm" disabled={busy} onClick={turnOnInsights} type="button">
                    {busy ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : null}
                    Yes, turn insights on
                  </button>
                  <button
                    className="gl-btn gl-btn-ghost gl-btn-sm"
                    disabled={busy}
                    onClick={() => setConfirming(false)}
                    type="button"
                  >
                    Not now
                  </button>
                </div>
              ) : (
                <button
                  className="gl-btn gl-btn-primary gl-btn-sm"
                  onClick={() => setConfirming(true)}
                  type="button"
                  style={{ marginTop: 12 }}
                >
                  <Sparkles size={14} aria-hidden="true" />
                  Enable template insights
                </button>
              )}
            </div>
          ) : null}

          <section aria-labelledby="cost-heading">
            <SectionHead id="cost-heading" text={`Cost · last ${windowDays} days`} />
            <div className="sm:grid-cols-3" style={{ display: 'grid', gap: 12 }}>
              <Card>
                <KpiTile
                  accent="brand"
                  hint={`Meta's charge for this template over ${windowDays} days${stats?.currency ? `, in ${stats.currency}` : ''}.`}
                  icon={Wallet}
                  label="Amount spent"
                  value={money(stats?.cost?.amountSpent ?? null)}
                />
              </Card>
              <Card>
                <KpiTile
                  accent="blue"
                  hint="Window spend ÷ messages delivered — recomputed, not an average of daily figures."
                  icon={Send}
                  label="Cost per delivered"
                  value={money(stats?.cost?.perDelivered ?? null)}
                />
              </Card>
              <Card>
                <KpiTile
                  accent="lime"
                  hint="Window spend ÷ URL-button clicks. Only URL buttons report clicks."
                  icon={MousePointerClick}
                  label="Cost per URL click"
                  value={money(stats?.cost?.perUrlClick ?? null)}
                />
              </Card>
            </div>
          </section>

          <section aria-labelledby="performance-heading">
            <SectionHead id="performance-heading" text={`Performance · last ${windowDays} days`} />
            <div className="grid-cols-2 lg:grid-cols-4" style={{ display: 'grid', gap: 12 }}>
              <Stat hint="Times this template was dispatched." icon={Send} label="Messages sent" value={performance?.sent} />
              <Stat
                hint="Reached the customer's phone."
                icon={CheckCheck}
                label="Message delivered"
                value={performance?.delivered}
              />
              <Stat hint="Opened by the customer." icon={Eye} label="Message read" value={performance?.read} />
              <Stat
                hint="Conversations that wrote back after this template was sent. Counted here, because Meta publishes no replies metric."
                icon={MessageCircle}
                label="Unique replies"
                value={performance?.uniqueReplies}
              />
            </div>
            <p style={{ margin: '8px 0 0', fontSize: 11.5, lineHeight: 1.6, color: 'var(--gl-ink-muted)' }}>
              {performance?.clicked
                ? `${performance.clicked.toLocaleString()} URL-button ${
                    performance.clicked === 1 ? 'click' : 'clicks'
                  } in these ${windowDays} days.`
                : `No URL-button clicks in these ${windowDays} days. Meta counts a click only for a URL button, and stops counting reads and clicks seven days after each send.`}{' '}
              {readAt
                ? `Re-read every minute · last at ${clockLabel(readAt)}.`
                : 'Re-read every minute while this screen is open.'}
            </p>
          </section>

          {stats && stats.series.length > 0 ? (
            <Card>
              <MultiTrendCard
                className="min-h-[19rem]"
                meta={<span style={{ fontSize: 11, color: 'var(--gl-ink-muted)' }}>daily · UTC</span>}
                note={`${stats.series.length} days`}
                series={lines}
                title="Messages per day"
              />
            </Card>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function BackLink({ onBack }) {
  return (
    <button className="gl-btn gl-btn-ghost gl-btn-sm" onClick={onBack} type="button" style={{ alignSelf: 'flex-start' }}>
      <ArrowLeft size={14} aria-hidden="true" />
      All templates
    </button>
  );
}

/** A bordered card that holds one chart or one tile. */
function Card({ children }) {
  return (
    <div
      style={{
        borderRadius: 'var(--gl-r-lg)',
        border: '1px solid var(--gl-line)',
        background: 'var(--gl-surface)',
        overflow: 'hidden',
      }}
    >
      {children}
    </div>
  );
}

function SectionHead({ id, text }) {
  return (
    <h2
      id={id}
      style={{
        margin: '0 0 8px',
        fontSize: 11,
        fontWeight: 600,
        letterSpacing: '0.1em',
        textTransform: 'uppercase',
        color: 'var(--gl-ink-muted)',
      }}
    >
      {text}
    </h2>
  );
}

/** One performance counter. Smaller than a KPI tile: four of them share a row. */
function Stat({ label, value, hint, icon: Icon }) {
  return (
    <div
      style={{
        borderRadius: 'var(--gl-r-lg)',
        border: '1px solid var(--gl-line)',
        background: 'var(--gl-surface)',
        padding: 14,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
        <p
          style={{
            margin: 0,
            fontSize: 10.5,
            fontWeight: 600,
            letterSpacing: '0.08em',
            textTransform: 'uppercase',
            color: 'var(--gl-ink-muted)',
          }}
        >
          {label}
        </p>
        <Icon size={14} aria-hidden="true" style={{ color: 'var(--gl-ink-muted)', flexShrink: 0 }} />
      </div>
      <p
        style={{
          margin: '8px 0 0',
          fontSize: 24,
          lineHeight: 1,
          fontWeight: 600,
          letterSpacing: '-0.02em',
          color: 'var(--gl-ink-strong)',
          fontVariantNumeric: 'tabular-nums',
          fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
        }}
      >
        {value === undefined || value === null ? '—' : value.toLocaleString()}
      </p>
      <p
        style={{
          margin: '6px 0 0',
          fontSize: 11,
          lineHeight: 1.4,
          color: 'var(--gl-ink-muted)',
          display: '-webkit-box',
          WebkitLineClamp: 2,
          WebkitBoxOrient: 'vertical',
          overflow: 'hidden',
        }}
      >
        {hint}
      </p>
    </div>
  );
}

function countSeries(stats, pick) {
  return (stats?.series ?? []).map((day) => ({
    label: shortDate(day.date),
    value: pick(day),
  }));
}

/** `2:32 pm` — when the figures above were last read from Meta. */
function clockLabel(at) {
  return new Date(at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

function shortDate(date) {
  const at = Date.parse(`${date}T00:00:00.000Z`);

  if (Number.isNaN(at)) return date;

  return new Date(at).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });
}

function readReason(caught) {
  return caught?.message || 'The request failed before the API answered.';
}
