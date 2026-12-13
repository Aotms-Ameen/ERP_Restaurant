import { useMemo, useRef, useState } from 'react';
import {
  Download, FileSpreadsheet, Loader2, Plus, Trash2, Upload, X,
} from 'lucide-react';

import { SpreadsheetError } from '../spreadsheet';
import {
  normalisePhone, readRecipientFile, recipientTemplate,
} from '../recipients';

/** Rows drawn at once. Past this the list is a wall, and the count is the sum. */
const VISIBLE_ROWS = 50;

const EMPTY_ROW = { name: '', email: '', phone: '', identity: '' };

const FIELD = { height: 36, fontSize: 13, padding: '0 10px' };

/**
 * The number list of a campaign, while it can still change.
 *
 * Rows are added one at a time or in bulk from a spreadsheet, and nothing is
 * sent from here: the caller owns `rows` and decides when they become
 * recipients — with the campaign itself, or with an Add press on a campaign
 * that already exists.
 *
 * Duplicates are the point of the panel as much as the rows are. Every number
 * that repeats, in the file or against the campaign, is dropped as it arrives
 * and counted on screen, so nobody discovers a double send after it happened.
 */
export function RecipientEditor({
  rows,
  onChange,
  known,
  action,
  disabled = false,
}) {
  const fileRef = useRef(null);
  const [manual, setManual] = useState(false);
  const [draft, setDraft] = useState(EMPTY_ROW);
  const [report, setReport] = useState(null);
  const [error, setError] = useState(null);
  const [reading, setReading] = useState(false);

  const staged = useMemo(() => {
    const numbers = new Set(known ?? []);

    for (const row of rows) {
      const waId = normalisePhone(row.phone);

      if (waId) numbers.add(waId);
    }

    return numbers;
  }, [known, rows]);

  function addManual(event) {
    event.preventDefault();

    const phone = draft.phone.trim();

    if (phone.length === 0) {
      setError('A row needs a phone number.');
      return;
    }

    const waId = normalisePhone(phone);

    if (!waId) {
      setError(
        'That number cannot be sent to. Write it in digits with the country code, for example 919876543210.',
      );
      return;
    }

    if (staged.has(waId)) {
      setError(`${phone} is already in this list, so it was not added twice.`);
      return;
    }

    setError(null);
    setReport(null);
    onChange([
      ...rows,
      { name: draft.name.trim(), email: draft.email.trim(), phone, identity: draft.identity.trim() },
    ]);
    // The form stays open: a list is usually typed in one sitting.
    setDraft(EMPTY_ROW);
  }

  async function importFile(file) {
    setReading(true);
    setError(null);

    try {
      const parsed = await readRecipientFile(file, staged);

      setReport(parsed);
      onChange([...rows, ...parsed.rows]);
    } catch (caught) {
      setReport(null);
      setError(
        caught instanceof SpreadsheetError
          ? caught.message
          : 'That file could not be read. Save it as .xlsx or .csv and try again.',
      );
    } finally {
      setReading(false);
    }
  }

  function remove(index) {
    onChange(rows.filter((_, at) => at !== index));
  }

  return (
    <div className="gl-stack" style={{ gap: 10 }}>
      <div className="gl-row" style={{ flexWrap: 'wrap', gap: 8 }}>
        <input
          accept=".xlsx,.xlsm,.csv,.txt"
          className="sr-only"
          onChange={(event) => {
            const file = event.target.files?.[0];

            // Cleared so picking the same file again still fires a change.
            event.target.value = '';

            if (file) void importFile(file);
          }}
          ref={fileRef}
          style={{ display: 'none' }}
          type="file"
        />

        <button
          className={manual ? 'gl-btn gl-btn-secondary gl-btn-sm' : 'gl-btn gl-btn-secondary gl-btn-sm'}
          disabled={disabled || reading}
          onClick={() => setManual((open) => !open)}
          type="button"
        >
          {manual ? <X size={14} /> : <Plus size={14} />}
          {manual ? 'Close' : 'Add a row'}
        </button>

        <button
          className="gl-btn gl-btn-secondary gl-btn-sm"
          disabled={disabled || reading}
          onClick={() => fileRef.current?.click()}
          type="button"
        >
          {reading ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />}
          Import Excel or CSV
        </button>

        <button className="gl-btn gl-btn-ghost gl-btn-sm" onClick={download} type="button">
          <Download size={14} />
          Template
        </button>

        <span
          className="gl-muted"
          style={{ marginLeft: 'auto', fontSize: 12, fontVariantNumeric: 'tabular-nums' }}
        >
          {rows.length} number{rows.length === 1 ? '' : 's'} ready
        </span>
      </div>

      {manual ? (
        <form
          className="gl-panel"
          onSubmit={addManual}
          style={{ padding: 12, borderRadius: 'var(--gl-r-md)', boxShadow: 'none' }}
        >
          <div
            style={{
              display: 'grid',
              gap: 8,
              gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
            }}
          >
            <RowField
              id="recipient-name"
              label="Name"
              onChange={(value) => setDraft((current) => ({ ...current, name: value }))}
              placeholder="Ravi Kumar"
              value={draft.name}
            />
            <RowField
              id="recipient-email"
              label="Email"
              onChange={(value) => setDraft((current) => ({ ...current, email: value }))}
              placeholder="ravi@example.com"
              type="email"
              value={draft.email}
            />
            <RowField
              hint="Digits with the country code: 919876543210"
              id="recipient-phone"
              label="Phone"
              onChange={(value) => setDraft((current) => ({ ...current, phone: value }))}
              placeholder="919876543210"
              value={draft.phone}
            />
            <RowField
              hint="Any reference your team uses."
              id="recipient-identity"
              label="Identity"
              onChange={(value) => setDraft((current) => ({ ...current, identity: value }))}
              placeholder="CUST-1042"
              value={draft.identity}
            />
          </div>

          <div className="gl-row" style={{ justifyContent: 'flex-end', marginTop: 8 }}>
            <button className="gl-btn gl-btn-primary gl-btn-sm" disabled={disabled} type="submit">
              <Plus size={14} />
              Add to list
            </button>
          </div>
        </form>
      ) : null}

      {report ? <Report onDismiss={() => setReport(null)} report={report} /> : null}

      {error ? (
        <p
          role="alert"
          style={{
            margin: 0,
            borderRadius: 'var(--gl-r-md)',
            border: '1px solid rgba(220,38,38,0.35)',
            background: 'var(--gl-error-soft)',
            padding: '8px 12px',
            fontSize: 12,
            lineHeight: 1.55,
            color: 'var(--gl-ink)',
          }}
        >
          {error}
        </p>
      ) : null}

      {rows.length > 0 ? (
        <div className="gl-table-wrap">
          <div style={{ maxHeight: 260, overflowY: 'auto' }}>
            <table className="gl-table" style={{ fontSize: 12.5 }}>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Phone</th>
                  <th className="hidden sm:table-cell">Email</th>
                  <th className="hidden sm:table-cell">Identity</th>
                  <th style={{ width: 32 }} aria-label="Remove" />
                </tr>
              </thead>
              <tbody>
                {rows.slice(0, VISIBLE_ROWS).map((row, index) => (
                  <tr key={`${row.phone}-${index}`}>
                    <td style={{ maxWidth: 128, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--gl-ink-strong)' }}>
                      {row.name || '—'}
                    </td>
                    <td style={{ fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace', fontSize: 12, whiteSpace: 'nowrap' }}>
                      {row.phone}
                    </td>
                    <td
                      className="hidden sm:table-cell"
                      style={{ maxWidth: 160, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--gl-ink-muted)' }}
                    >
                      {row.email || '—'}
                    </td>
                    <td
                      className="hidden sm:table-cell"
                      style={{ maxWidth: 112, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--gl-ink-muted)' }}
                    >
                      {row.identity || '—'}
                    </td>
                    <td style={{ textAlign: 'right', padding: '4px 6px' }}>
                      <button
                        aria-label={`Remove ${row.phone}`}
                        className="gl-btn gl-btn-ghost gl-btn-sm"
                        disabled={disabled}
                        onClick={() => remove(index)}
                        style={{ padding: '0 6px' }}
                        type="button"
                      >
                        <Trash2 size={13} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {rows.length > VISIBLE_ROWS ? (
            <p
              className="gl-muted"
              style={{
                margin: 0,
                borderTop: '1px solid var(--gl-line)',
                background: 'var(--gl-surface-sunken)',
                padding: '6px 10px',
                fontSize: 11.5,
              }}
            >
              Showing the first {VISIBLE_ROWS} of {rows.length}. All of them are
              saved.
            </p>
          ) : null}
        </div>
      ) : null}

      {action ? (
        <div className="gl-row" style={{ justifyContent: 'flex-end', gap: 8 }}>
          <button
            className="gl-btn gl-btn-primary gl-btn-sm"
            disabled={disabled || action.disabled || action.busy}
            onClick={action.onClick}
            type="button"
          >
            {action.busy ? <Loader2 size={14} className="animate-spin" /> : <FileSpreadsheet size={14} />}
            {action.label}
          </button>
        </div>
      ) : null}
    </div>
  );
}

/** What an import did, said once, above the rows it changed. */
function Report({ report, onDismiss }) {
  const { rows, duplicates, invalid } = report;

  return (
    <div
      style={{
        borderRadius: 'var(--gl-r-md)',
        border: `1px solid ${rows.length > 0 ? 'rgba(22,163,74,0.35)' : 'rgba(217,119,6,0.4)'}`,
        background: rows.length > 0 ? 'var(--gl-success-soft)' : 'var(--gl-warning-soft)',
        padding: '8px 12px',
      }}
    >
      <div className="gl-row" style={{ alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
        <p className="gl-muted" style={{ margin: 0, fontSize: 12, color: 'var(--gl-ink)' }}>
          <strong>
            {rows.length} number{rows.length === 1 ? '' : 's'} added
          </strong>
          {duplicates.count > 0 ? (
            <>
              {' · '}
              {duplicates.count} duplicate
              {duplicates.count === 1 ? '' : 's'} removed automatically
            </>
          ) : null}
          {invalid.count > 0 ? (
            <>
              {' · '}
              {invalid.count} row{invalid.count === 1 ? '' : 's'} skipped
            </>
          ) : null}
        </p>
        <button
          aria-label="Dismiss the import summary"
          className="gl-btn gl-btn-ghost gl-btn-sm"
          onClick={onDismiss}
          style={{ height: 20, padding: '0 4px' }}
          type="button"
        >
          <X size={12} />
        </button>
      </div>

      {duplicates.count > 0 ? (
        <p className="gl-muted" style={{ margin: '4px 0 0', fontSize: 11.5 }}>
          Already in this list: {duplicates.phones.join(', ')}
          {duplicates.count > duplicates.phones.length
            ? ` and ${duplicates.count - duplicates.phones.length} more`
            : ''}
          .
        </p>
      ) : null}

      {invalid.count > 0 ? (
        <ul style={{ margin: '4px 0 0', paddingLeft: 16 }}>
          {invalid.rows.slice(0, 3).map((row, index) => (
            <li className="gl-muted" key={`${row.phone}-${index}`} style={{ fontSize: 11.5 }}>
              <span style={{ fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace', color: 'var(--gl-ink-strong)' }}>
                {row.phone || '(empty)'}
              </span>{' '}
              — {row.reason}
            </li>
          ))}
          {invalid.count > 3 ? (
            <li className="gl-muted" style={{ fontSize: 11.5 }}>and {invalid.count - 3} more.</li>
          ) : null}
        </ul>
      ) : null}
    </div>
  );
}

function RowField({
  id, label, value, placeholder, hint, type = 'text', onChange,
}) {
  return (
    <div className="gl-field">
      <label className="gl-label" htmlFor={id} style={{ fontSize: 11.5 }}>{label}</label>
      <input
        className="gl-input"
        id={id}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        spellCheck={false}
        style={FIELD}
        type={type}
        value={value}
      />
      {hint ? (
        <p className="gl-muted" style={{ margin: 0, fontSize: 10.5, lineHeight: 1.4 }}>{hint}</p>
      ) : null}
    </div>
  );
}

/** The template the panel offers: the headers, and two rows that show them. */
function download() {
  const blob = new Blob([recipientTemplate()], {
    type: 'text/csv;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');

  link.href = url;
  link.download = 'campaign-recipients-template.csv';
  link.click();
  URL.revokeObjectURL(url);
}
