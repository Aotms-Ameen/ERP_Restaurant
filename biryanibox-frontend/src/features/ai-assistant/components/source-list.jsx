// One row per source. The status word is the state; the failure reason sits
// under it, because "Failed" alone tells nobody what to do next.
//
// A replacement is a second row that names the first one. The old copy keeps
// answering until the new one is READY, so the list explains which of the two
// is live rather than hiding one of them.
import { useMemo, useRef, useState } from 'react';
import {
  Download, FileText, FileSpreadsheet, Loader2, RefreshCw, Trash2, Upload,
} from 'lucide-react';

import { ACCEPT_ATTRIBUTE, sizeRejection } from '../limits';
import { removeSource, replaceSource, retrySource, sourceDownloadUrl, readError } from '../api';

const STATUS = {
  PENDING: { label: 'Queued', tone: 'neutral' },
  PROCESSING: { label: 'Indexing', tone: 'info' },
  READY: { label: 'Ready', tone: 'success' },
  FAILED: { label: 'Failed', tone: 'error' },
};

function sizeOf(bytes) {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/**
 * What the extractor found about the file's shape: how many pages, or which
 * sheets and how many rows.
 *
 * A CSV is stored as a one-sheet table named `CSV`, so its rows are described
 * as records — the same distinction the citation labels make, decided by the
 * `csv` flag the server sets and never by the sheet name.
 */
function metaOf(source) {
  const meta = source.meta;
  if (!meta) return '';

  if (meta.kind === 'document') {
    if (!meta.pages) return '';
    return `${meta.pages} page${meta.pages === 1 ? '' : 's'}`;
  }

  const sheets = Array.isArray(meta.sheets) ? meta.sheets : [];
  const rows = sheets.reduce((total, sheet) => total + (sheet.rowCount || 0), 0);
  if (rows === 0) return '';

  if (meta.csv || source.mime === 'text/csv') return `${rows.toLocaleString('en-IN')} records`;

  return `${sheets.length} sheet${sheets.length === 1 ? '' : 's'} · ${rows.toLocaleString('en-IN')} rows`;
}

export function SourceList({ sources, onChanged, onError, onNotice }) {
  const [armed, setArmed] = useState(null);
  const [busy, setBusy] = useState(null);
  const [downloading, setDownloading] = useState(null);
  // The signed link a blocked tab left behind, held until the row is clicked.
  const [fallback, setFallback] = useState(null);

  // One picker for the whole list: which row asked is remembered here, because
  // the file dialog answers long after the click that opened it.
  const picker = useRef(null);
  const target = useRef(null);

  const byId = useMemo(() => {
    const map = new Map();
    for (const source of sources) map.set(source.id, source);
    return map;
  }, [sources]);

  /** The replacement each source is being retired by, while it is still live. */
  const successors = useMemo(() => {
    const map = new Map();

    for (const source of sources) {
      if (!source.replaces_source_id) continue;

      // Newest first, so the first one listed is the one to believe — unless
      // it failed, in which case an older successor may still be the live one.
      const seen = map.get(source.replaces_source_id);
      if (!seen || seen.status === 'FAILED') map.set(source.replaces_source_id, source);
    }

    return map;
  }, [sources]);

  const remove = async (source) => {
    setBusy(source.id);
    try {
      await removeSource(source.id);
      setArmed(null);
      onChanged();
      onNotice(`${source.title} and everything indexed from it are gone.`);
    } catch (caught) {
      onError(readError(caught, 'The source stayed.'));
    } finally {
      setBusy(null);
    }
  };

  const retry = async (source) => {
    setBusy(source.id);
    try {
      await retrySource(source.id);
      onChanged();
      onNotice(`${source.title} was read again.`);
    } catch (caught) {
      onError(readError(caught, 'Nothing changed.'));
    } finally {
      setBusy(null);
    }
  };

  /** Opens the picker for one row; the change handler below does the work. */
  const choose = (source) => {
    target.current = source.id;
    picker.current?.click();
  };

  const swap = async (file) => {
    const sourceId = target.current;
    target.current = null;
    if (!sourceId) return;

    const rejection = sizeRejection(file);
    if (rejection) {
      onError(rejection);
      return;
    }

    const replaced = byId.get(sourceId) || null;
    setBusy(sourceId);
    try {
      const source = await replaceSource(sourceId, file);

      // The server retires the predecessor only once this row is READY.
      onChanged();
      setArmed(null);
      onNotice(replaced
        ? `${source.title} is indexed. ${replaced.title} kept answering until it was.`
        : `${source.title} is indexed.`);
    } catch (caught) {
      onError(readError(caught, 'Nothing changed.'));
    } finally {
      setBusy(null);
    }
  };

  const download = async (source) => {
    // Opened during the click, before the await: afterwards the browser no
    // longer counts this as a user gesture and blocks the tab. Nothing
    // credential-bearing rides in the URL — the signed link is navigated to,
    // never fetched.
    const tab = window.open('', '_blank');
    if (tab) tab.opener = null;

    setFallback(null);
    setDownloading(source.id);
    try {
      const { url } = await sourceDownloadUrl(source.id);

      if (tab && !tab.closed) {
        tab.location.replace(url);
        return;
      }

      // The browser refused the tab; the link is offered in the row instead,
      // where a fresh click is a gesture it cannot take away.
      setFallback({ id: source.id, url });
      onError('The browser blocked the new tab. Use Open file in the row.');
    } catch (caught) {
      tab?.close();
      onError(readError(caught, 'The link was not issued.'));
    } finally {
      setDownloading(null);
    }
  };

  if (sources.length === 0) {
    return (
      <div className="gl-empty" style={{ padding: '20px 16px', textAlign: 'left', alignItems: 'flex-start' }}>
        <p className="gl-muted" style={{ margin: 0, fontSize: 12.5 }}>
          No material yet. Add a price list, a policy or an FAQ — the assistant cannot be
          switched on until one source is ready.
        </p>
      </div>
    );
  }

  return (
    <>
      <div style={{ border: '1px solid var(--gl-line)', borderRadius: 'var(--gl-r-md)', background: 'var(--gl-surface)', overflow: 'hidden' }}>
        {sources.map((source, index) => {
          const style = STATUS[source.status] || { label: source.status, tone: 'neutral' };
          const Icon = source.mime === 'text/csv' || String(source.mime || '').includes('spreadsheet') ? FileSpreadsheet : FileText;
          const working = busy === source.id;
          const pending = source.status === 'PENDING' || source.status === 'PROCESSING';
          const meta = metaOf(source);
          const successor = successors.get(source.id) || null;
          const predecessor = source.replaces_source_id ? byId.get(source.replaces_source_id) || null : null;
          // A failed replacement never retires its predecessor and never locks
          // a new attempt, so only a live one blocks the button.
          const liveSuccessor = successor !== null && successor.status !== 'FAILED';
          const swappable = source.kind === 'FILE' && !pending && !liveSuccessor;

          return (
            <div
              key={source.id}
              className="gl-row"
              style={{
                alignItems: 'flex-start', gap: 12, padding: '12px 14px', flexWrap: 'nowrap',
                borderTop: index === 0 ? 'none' : '1px solid var(--gl-line)',
              }}
            >
              <span
                style={{
                  display: 'grid', placeItems: 'center', width: 32, height: 32, flexShrink: 0,
                  borderRadius: 'var(--gl-r-xs)', background: 'var(--gl-surface-sunken)', color: 'var(--gl-ink-muted)',
                }}
              >
                <Icon size={16} aria-hidden="true" />
              </span>

              <div style={{ minWidth: 0, flex: 1 }}>
                <div className="gl-row" style={{ gap: 8 }}>
                  <p style={{ margin: 0, fontSize: 13, fontWeight: 700, color: 'var(--gl-ink-strong)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '100%' }}>
                    {source.title}
                  </p>
                  <span className={`gl-badge gl-badge--${style.tone}`}>{style.label}</span>
                  {source.replaces_source_id && <span className="gl-badge gl-badge--accent">New version</span>}
                </div>

                <p className="gl-muted" style={{ margin: '2px 0 0', fontSize: 11.5, fontVariantNumeric: 'tabular-nums' }}>
                  {[
                    sizeOf(source.size),
                    meta,
                    source.char_count ? `${Number(source.char_count).toLocaleString('en-IN')} chars` : '',
                    source.chunk_count ? `${source.chunk_count} chunks` : '',
                    source.status === 'READY' ? 'searchable' : '',
                  ].filter(Boolean).join(' · ')}
                </p>

                {source.error && (
                  <p className="gl-error-text" style={{ margin: '4px 0 0', lineHeight: 1.5 }}>{source.error}</p>
                )}

                {successor && (
                  <p className="gl-muted" style={{ margin: '4px 0 0', fontSize: 11.5 }}>
                    {successor.status === 'READY'
                      ? `Replaced by ${successor.title}. This older copy has been removed.`
                      : successor.status === 'FAILED'
                        ? `A replacement, ${successor.title}, failed to index. This copy still answers.`
                        : `Being replaced by ${successor.title}. This copy keeps answering until the new one is ready.`}
                  </p>
                )}

                {!successor && predecessor && (
                  <p className="gl-muted" style={{ margin: '4px 0 0', fontSize: 11.5 }}>
                    Replaces {predecessor.title}, which kept answering until this one was ready.
                  </p>
                )}
              </div>

              <div className="gl-row" style={{ gap: 4, flexShrink: 0 }}>
                {source.kind === 'FILE' && fallback?.id === source.id && (
                  <a
                    href={fallback.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="gl-btn gl-btn-ghost gl-btn-sm"
                    onClick={() => window.setTimeout(() => setFallback(null), 0)}
                  >
                    Open file
                  </a>
                )}

                {source.kind === 'FILE' && fallback?.id !== source.id && (
                  <button
                    type="button"
                    className="gl-btn gl-btn-ghost gl-btn-sm"
                    onClick={() => download(source)}
                    disabled={downloading === source.id}
                    aria-label={`Download ${source.title}`}
                    title="Download the original file"
                    style={{ padding: '0 8px' }}
                  >
                    {downloading === source.id ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
                  </button>
                )}

                {swappable && (
                  <button
                    type="button"
                    className="gl-btn gl-btn-ghost gl-btn-sm"
                    onClick={() => choose(source)}
                    disabled={working}
                    aria-label={`Replace ${source.title}`}
                    title="Upload a new version of this file"
                    style={{ padding: '0 8px' }}
                  >
                    {working ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />}
                  </button>
                )}

                {source.status === 'FAILED' && (
                  <button
                    type="button"
                    className="gl-btn gl-btn-ghost gl-btn-sm"
                    onClick={() => retry(source)}
                    disabled={working}
                  >
                    {working ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />} Retry
                  </button>
                )}

                {armed === source.id ? (
                  <>
                    <button
                      type="button"
                      className="gl-btn gl-btn-sm"
                      onClick={() => remove(source)}
                      disabled={working}
                      style={{ background: 'var(--gl-error-soft)', color: '#b91c1c', borderColor: 'rgba(220,38,38,0.24)' }}
                    >
                      {working ? <Loader2 size={14} className="animate-spin" /> : null} Delete
                    </button>
                    <button type="button" className="gl-btn gl-btn-ghost gl-btn-sm" onClick={() => setArmed(null)}>
                      Cancel
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    className="gl-btn gl-btn-ghost gl-btn-sm"
                    onClick={() => setArmed(source.id)}
                    disabled={working || pending}
                    aria-label={`Remove ${source.title}`}
                    style={{ padding: '0 8px' }}
                  >
                    <Trash2 size={14} style={{ color: 'var(--gl-error)' }} />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* One picker for every row: the replacement control only names a target. */}
      <input
        ref={picker}
        type="file"
        accept={ACCEPT_ATTRIBUTE}
        hidden
        tabIndex={-1}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) swap(file);
        }}
      />
    </>
  );
}
