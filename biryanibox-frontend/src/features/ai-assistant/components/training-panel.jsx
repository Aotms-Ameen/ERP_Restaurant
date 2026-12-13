// Training tab — what the assistant has read, and how to add more.
//
// "Training" is indexing, not fine-tuning: nothing here submits a model job.
// A note is chunked, scored and searchable before the request returns, so the
// list is read from the screen's one state instead of being polled.
import { useState } from 'react';
import { Loader2, Plus } from 'lucide-react';

import { Field, INPUT, TEXTAREA } from '../../../components/whatsapp/ui';
import { addNote, readError } from '../api';
import { UploadDropzone } from './upload-dropzone';
import { SourceList } from './source-list';

/** Long enough for a paragraph of prices, short enough to stay a note. */
const MAX_NOTE = 40000;

export function TrainingPanel({ sources, readyCount, onChanged, onError, onNotice }) {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [saving, setSaving] = useState(false);

  // A source write answers with the row; the screen's one state is which
  // source list it belongs to, so a successful write asks the parent to
  // re-read rather than splicing two lists together.
  const report = () => onChanged(true);

  const add = async () => {
    if (saving) return;

    const trimmedTitle = title.trim();
    const trimmedBody = body.trim();

    if (!trimmedTitle || !trimmedBody) {
      onError('A note needs a title and text — both fields are required, the same as a file has a name.');
      return;
    }

    setSaving(true);
    try {
      const source = await addNote(trimmedTitle, trimmedBody);
      setTitle('');
      setBody('');
      report();
      onNotice(source.status === 'READY'
        ? `Note added — ${source.chunk_count} chunk(s) are searchable now.`
        : `Note added. ${source.error || 'It is being indexed now.'}`);
    } catch (caught) {
      onError(readError(caught, 'Nothing was saved.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="gl-stack" style={{ gap: 18 }}>
      <UploadDropzone
        onUploaded={report}
        onError={onError}
        onNotice={onNotice}
      />

      <section className="gl-panel" style={{ padding: 16 }}>
        <div className="gl-row" style={{ justifyContent: 'space-between', alignItems: 'flex-end', gap: 12 }}>
          <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--gl-ink)' }}>Or type it</span>
          <span className="gl-muted" style={{ fontSize: 11.5, fontVariantNumeric: 'tabular-nums' }}>
            {body.length.toLocaleString('en-IN')} / {MAX_NOTE.toLocaleString('en-IN')}
          </span>
        </div>

        <div style={{ marginTop: 6 }}>
          <input
            className={INPUT}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            maxLength={120}
            placeholder="Price list — retail"
            spellCheck={false}
            disabled={saving}
            aria-label="Note title"
          />
        </div>

        <div style={{ marginTop: 10 }}>
          <Field label="Note text" help="Indexed exactly like a file, and edited by deleting it and writing a new one.">
            <textarea
              className={TEXTAREA}
              rows={5}
              value={body}
              onChange={(event) => setBody(event.target.value)}
              maxLength={MAX_NOTE}
              placeholder={'Half kg ₹249; one kg ₹449. Delivery in Chennai in 24 hours, elsewhere 2–3 days. Cash on delivery available under ₹2,000.'}
              spellCheck={false}
              disabled={saving}
            />
          </Field>
        </div>

        <div className="gl-row" style={{ justifyContent: 'flex-end', marginTop: 8 }}>
          <button
            type="button"
            className="gl-btn gl-btn-secondary gl-btn-sm"
            onClick={add}
            disabled={saving || !title.trim() || !body.trim()}
          >
            {saving ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />} Add note
          </button>
        </div>
      </section>

      <div>
        <div className="gl-row" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
          <h4 className="gl-h3" style={{ fontSize: 13 }}>Training material</h4>
          <p className="gl-muted" style={{ margin: 0, fontSize: 11.5, fontVariantNumeric: 'tabular-nums' }}>
            {readyCount} of {sources.length} ready
          </p>
        </div>

        <SourceList
          sources={sources}
          onChanged={report}
          onError={onError}
          onNotice={onNotice}
        />
      </div>
    </div>
  );
}
