// Testing or live: whether an automatic reply may reach a stranger.
//
// It sits above the tabs rather than inside one of them, because the switch
// that silences a real number has to be findable before anything else. The
// mode and the list are read and written together: the only dangerous state is
// one without the other — test mode with nobody listed answers nobody, and a
// list saved without test mode does nothing at all.
import { useState } from 'react';
import { Loader2, Save } from 'lucide-react';

import { Field, TEXTAREA } from '../../../components/whatsapp/ui';
import { saveReplyMode, readError } from '../api';

/** The server's floor, repeated here only to refuse before the round trip. */
const MIN_DIGITS = 7;

/** The server's cap, for the same reason. */
const MAX_NUMBERS = 50;

/**
 * What was typed, one number per line — or a pasted column, since a list of
 * numbers is what a spreadsheet hands you. Spaces inside an entry are kept and
 * stripped later: `+91 98765 43210` is one number, and splitting on whitespace
 * would turn it into three that each fail.
 */
function entriesOf(text) {
  return text
    .split(/[\n,;]+/)
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
}

const digitsOf = (entry) => entry.replace(/\D/g, '');

export function ReplyModeCard({ assistant, hasMaterial, onChanged, onError, onNotice }) {
  const [mode, setMode] = useState(assistant.reply_mode === 'TEST' ? 'TEST' : 'LIVE');
  const [text, setText] = useState((assistant.allowed_numbers || []).join('\n'));
  const [saving, setSaving] = useState(false);

  const entries = entriesOf(text);
  const short = entries.filter((entry) => digitsOf(entry).length < MIN_DIGITS);
  const normalised = entries.map(digitsOf).filter((entry) => entry.length > 0);
  const tooMany = entries.length > MAX_NUMBERS;
  const empty = mode === 'TEST' && entries.length === 0;

  const stored = {
    mode: assistant.reply_mode === 'TEST' ? 'TEST' : 'LIVE',
    numbers: [...(assistant.allowed_numbers || [])].map(digitsOf).join(','),
  };

  const dirty = mode !== stored.mode || normalised.join(',') !== stored.numbers;
  const blocked = short.length > 0 || tooMany || empty || !dirty;

  const save = async () => {
    if (saving || blocked) return;

    setSaving(true);
    try {
      const next = await saveReplyMode(mode, entries);

      // The answer, not the request: the numbers land normalised, so the form
      // shows the digits that will be compared from now on.
      const saved = next?.assistant || {};
      setMode(saved.reply_mode === 'TEST' ? 'TEST' : 'LIVE');
      setText((saved.allowed_numbers || []).join('\n'));
      onChanged(next);

      onNotice(saved.reply_mode === 'TEST'
        ? `Test mode is on — only ${(saved.allowed_numbers || []).length} listed number(s) are answered.`
        : 'Live mode is on — every customer who writes is answered.');
    } catch (caught) {
      onError(readError(caught, 'The setting did not change.'));
    } finally {
      setSaving(false);
    }
  };

  const note = short.length > 0
    ? `Needs the country code — at least ${MIN_DIGITS} digits: ${short.join(', ')}.`
    : tooMany
      ? `At most ${MAX_NUMBERS} numbers.`
      : empty
        ? 'Add at least one number, or switch test mode off.'
        : dirty
          ? 'Unsaved changes.'
          : 'Saved. The next message obeys this setting.';

  return (
    <section className="gl-panel" style={{ padding: '16px 18px' }}>
      <div className="gl-row" style={{ justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
        <div style={{ minWidth: 0 }}>
          <p style={{ margin: 0, fontSize: 13.5, fontWeight: 700, color: 'var(--gl-ink-strong)' }}>
            Who gets an automatic reply
          </p>
          <p className="gl-muted" style={{ margin: '4px 0 0', fontSize: 11.5, maxWidth: 620 }}>
            {mode === 'TEST'
              ? 'Only the numbers below. Anyone else still lands in the Inbox, unread, for your team to answer by hand.'
              : 'Every customer who writes is answered. Turn test mode on to answer only the numbers you list.'}
          </p>
        </div>

        <label
          className="gl-row"
          style={{ gap: 8, flexShrink: 0, cursor: 'pointer', fontSize: 12.5, fontWeight: 700, color: 'var(--gl-ink)' }}
          title={mode === 'TEST' ? 'Turn off to answer every customer again.' : 'Turn on to answer only the numbers you list.'}
        >
          <input
            type="checkbox"
            checked={mode === 'TEST'}
            disabled={saving}
            onChange={(event) => setMode(event.target.checked ? 'TEST' : 'LIVE')}
            style={{ width: 18, height: 18, accentColor: 'var(--gl-accent)' }}
          />
          Test mode
        </label>
      </div>

      {mode === 'TEST' && (
        <div style={{ marginTop: 12 }}>
          <Field
            label="Allowed numbers"
            help="One per line. Spaces, dashes and a leading plus are stripped before the number is compared; a ten-digit number is completed with 91. Type it the way WhatsApp shows it — 919876543210."
          >
            <textarea
              className={TEXTAREA}
              rows={3}
              value={text}
              onChange={(event) => setText(event.target.value)}
              placeholder={'919876543210\n919876543211'}
              spellCheck={false}
              disabled={saving}
            />
          </Field>
        </div>
      )}

      {!hasMaterial && (
        <p className="gl-help" style={{ margin: '10px 0 0' }}>
          The assistant cannot be switched on until one source has been indexed — add material on Training.
        </p>
      )}

      <div
        className="gl-row"
        style={{ justifyContent: 'space-between', gap: 12, marginTop: 12, borderTop: '1px solid var(--gl-line)', paddingTop: 12 }}
      >
        <p className={short.length > 0 ? 'gl-error-text' : 'gl-help'} style={{ margin: 0 }} role="status">
          {note}
        </p>
        <button type="button" className="gl-btn gl-btn-primary gl-btn-sm" onClick={save} disabled={saving || blocked}>
          {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />} Save
        </button>
      </div>
    </section>
  );
}
