// The template catalogue.
//
// It is Meta's list, cached for a minute: refresh forces the round trip, and a
// failed sync keeps the cards on screen with the reason attached. Templates
// deleted at Meta are hidden rather than listed as tombstones — nothing can be
// done with them here.
import { useRef, useState } from 'react';
import { FileText, Loader2, Plus, RefreshCw, Search } from 'lucide-react';

import { Empty, useLoader } from '../../../components/whatsapp/ui';
import { fetchTemplates } from '../api';
import { languageLabel } from '../languages';
import { TemplateRow } from './template-row';

const FILTERS = [
  { value: 'ALL', label: 'All' },
  { value: 'APPROVED', label: 'Approved' },
  { value: 'PENDING', label: 'In review' },
  { value: 'REJECTED', label: 'Rejected' },
];

export function TemplatesView({ owner = true, onOpen, onNew, onConnect }) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('ALL');
  const [attempt, setAttempt] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  // Refresh forces Meta's round trip; the minute-long cache answers everything
  // else. The flag is read by the loader, so a failed refresh leaves the cards
  // on screen with the reason attached, exactly like the first read.
  const forced = useRef(false);
  const list = useLoader(() => fetchTemplates(forced.current), [attempt]);

  async function refresh() {
    setRefreshing(true);
    forced.current = true;

    try {
      await list.reload(true);
    } finally {
      forced.current = false;
      setRefreshing(false);
    }
  }

  if (list.loading && !list.data) {
    return (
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
    );
  }

  if (list.error && !list.data) {
    return (
      <div
        style={{
          borderRadius: 'var(--gl-r-lg)',
          border: '1px solid var(--gl-line)',
          background: 'var(--gl-surface)',
          padding: 24,
        }}
      >
        <h2 style={{ margin: 0, fontSize: 14, fontWeight: 600, color: 'var(--gl-ink-strong)' }}>
          The templates could not be read
        </h2>
        <p style={{ margin: '6px 0 0', maxWidth: 560, fontSize: 13, lineHeight: 1.6, color: 'var(--gl-ink-muted)' }}>
          {list.error}
        </p>
        <button
          className="gl-btn gl-btn-secondary"
          onClick={() => {
            list.reload();
          }}
          type="button"
          style={{ marginTop: 16 }}
        >
          <RefreshCw size={15} aria-hidden="true" />
          Try again
        </button>
      </div>
    );
  }

  // Everything except the tombstones a sync leaves behind.
  const templates = (list.data?.templates ?? []).filter((row) => row.status !== 'DELETED');
  const hidden = (list.data?.templates.length ?? 0) - templates.length;

  if (list.data && !list.data.connected && templates.length === 0) {
    return (
      <Empty
        icon={FileText}
        title={owner ? 'Connect a WhatsApp number' : 'Waiting for the owner to connect'}
        body={
          owner
            ? 'Templates belong to a WhatsApp Business account: connect a number, and the ones already in Meta — including any made in WhatsApp Manager — appear here with their review status.'
            : 'Templates belong to the workspace\u2019s WhatsApp Business account. The owner has not connected the number yet, so there is nothing to list — nobody has to add an account of their own.'
        }
        action={
          owner && onConnect ? (
            <button className="gl-btn gl-btn-primary" onClick={onConnect} type="button">
              Connect WhatsApp
            </button>
          ) : null
        }
      />
    );
  }

  const needle = query.trim().toLowerCase();
  const shown = templates.filter((row) => {
    const matchesFilter = filter === 'ALL' || row.status === filter;
    const matchesQuery =
      needle.length === 0 ||
      row.name.toLowerCase().includes(needle) ||
      languageLabel(row.language).toLowerCase().includes(needle);

    return matchesFilter && matchesQuery;
  });

  const approved = templates.filter((row) => row.status === 'APPROVED').length;
  const pending = templates.filter((row) => row.status === 'PENDING').length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
        <div style={{ position: 'relative', minWidth: 176, flex: '1 1 220px', maxWidth: 320 }}>
          <Search
            size={16}
            aria-hidden="true"
            style={{
              position: 'absolute',
              top: '50%',
              left: 12,
              transform: 'translateY(-50%)',
              color: 'var(--gl-ink-muted)',
              pointerEvents: 'none',
            }}
          />
          <input
            aria-label="Search templates"
            className="gl-input"
            name="templates-search"
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search a name or a language"
            spellCheck={false}
            style={{ height: 40, paddingLeft: 36, fontSize: 13.5 }}
            type="search"
            value={query}
          />
        </div>

        <div
          aria-label="Filter by review status"
          role="group"
          style={{
            display: 'flex',
            borderRadius: 'var(--gl-r-md)',
            border: '1px solid var(--gl-line)',
            background: 'var(--gl-surface)',
            padding: 2,
          }}
        >
          {FILTERS.map((entry) => (
            <button
              aria-pressed={filter === entry.value}
              key={entry.value}
              onClick={() => setFilter(entry.value)}
              type="button"
              style={{
                borderRadius: 'var(--gl-r-sm)',
                border: 'none',
                padding: '6px 10px',
                fontSize: 12.5,
                fontWeight: 600,
                fontFamily: 'inherit',
                cursor: 'pointer',
                background: filter === entry.value ? 'var(--gl-surface-sunken)' : 'transparent',
                color: filter === entry.value ? 'var(--gl-ink-strong)' : 'var(--gl-ink-muted)',
                boxShadow: filter === entry.value ? 'var(--gl-shadow-1)' : 'none',
              }}
            >
              {entry.label}
            </button>
          ))}
        </div>

        <button
          className="gl-btn gl-btn-secondary gl-btn-sm"
          disabled={refreshing}
          onClick={refresh}
          type="button"
        >
          <RefreshCw size={14} className={refreshing ? 'animate-spin' : undefined} aria-hidden="true" />
          {refreshing ? 'Syncing…' : 'Refresh'}
        </button>
      </div>

      {list.error ? (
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
          {list.error}
        </p>
      ) : null}

      {list.data?.stale ? (
        <p
          style={{
            margin: 0,
            borderRadius: 'var(--gl-r-md)',
            border: '1px solid rgba(217,119,6,0.45)',
            background: 'var(--gl-warning-soft)',
            padding: '8px 12px',
            fontSize: 12.5,
            lineHeight: 1.55,
            color: 'var(--gl-ink)',
          }}
        >
          {list.data.warning
            ? `Showing the last synced list. ${list.data.warning}`
            : 'Showing the last synced list — Meta could not be reached just now.'}
        </p>
      ) : null}

      {list.data && !list.data.connected ? (
        <p
          style={{
            margin: 0,
            borderRadius: 'var(--gl-r-md)',
            border: '1px solid rgba(217,119,6,0.45)',
            background: 'var(--gl-warning-soft)',
            padding: '8px 12px',
            fontSize: 12.5,
            lineHeight: 1.55,
            color: 'var(--gl-ink)',
          }}
        >
          No number is connected, so this list cannot be refreshed from Meta. It is what was last read.
        </p>
      ) : null}

      <section>
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'baseline',
            justifyContent: 'space-between',
            gap: 8,
            borderBottom: '1px solid var(--gl-line)',
            paddingBottom: 12,
          }}
        >
          <h2 style={{ margin: 0, fontSize: 14, fontWeight: 600, color: 'var(--gl-ink-strong)' }}>
            {filter === 'ALL' ? 'All templates' : FILTERS.find((entry) => entry.value === filter)?.label}
          </h2>
          <p style={{ margin: 0, fontSize: 12, fontVariantNumeric: 'tabular-nums', color: 'var(--gl-ink-muted)' }}>
            {templates.length} total · {approved} approved · {pending} in review
          </p>
        </div>

        {shown.length === 0 ? (
          <div style={{ padding: '20px 0' }}>
            <Empty
              icon={FileText}
              title={templates.length === 0 ? 'No templates yet' : 'Nothing matches'}
              body={
                templates.length === 0
                  ? 'Meta reviews every template before it can be sent, so the first one starts as a draft here and a status there.'
                  : 'No template matches this search and status.'
              }
              action={
                templates.length === 0 ? (
                  <button className="gl-btn gl-btn-primary" onClick={onNew} type="button">
                    <Plus size={15} aria-hidden="true" />
                    Create the first template
                  </button>
                ) : (
                  <button
                    className="gl-btn gl-btn-secondary"
                    onClick={() => {
                      setQuery('');
                      setFilter('ALL');
                    }}
                    type="button"
                  >
                    Clear filters
                  </button>
                )
              }
            />
          </div>
        ) : (
          <div
            style={{
              marginTop: 12,
              overflow: 'hidden',
              borderRadius: 'var(--gl-r-lg)',
              border: '1px solid var(--gl-line)',
              background: 'var(--gl-surface)',
            }}
          >
            <ul style={{ margin: 0, padding: 0, listStyle: 'none' }}>
              {shown.map((row, index) => (
                <TemplateRow key={row.id} row={row} last={index === shown.length - 1} onOpen={onOpen} />
              ))}
            </ul>
          </div>
        )}

        <div
          style={{
            marginTop: 16,
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            borderTop: '1px solid var(--gl-line)',
            paddingTop: 12,
            fontSize: 11.5,
            color: 'var(--gl-ink-muted)',
          }}
        >
          <span>
            {list.data?.syncedAt ? `Synced from Meta at ${clockOf(list.data.syncedAt)}` : 'Not synced yet'}
          </span>
          {hidden > 0 ? <span>{hidden} deleted at Meta hidden</span> : null}
        </div>
      </section>
    </div>
  );
}

function clockOf(iso) {
  return new Date(iso).toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
  });
}
