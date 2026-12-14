// One file, up to 25 MB, indexed as it uploads.
//
// The server extracts, splits and scores in the same request, so this reports
// "indexed" rather than "training started": by the time the row comes back it
// is READY or FAILED, and the list below shows which.
import { useRef, useState } from 'react';
import { Loader2, UploadCloud } from 'lucide-react';

import { ACCEPT_ATTRIBUTE, sizeRejection } from '../limits';
import { uploadSource, readError } from '../api';

export function UploadDropzone({ onUploaded, onError, onNotice }) {
  const input = useRef(null);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);

  const send = async (file) => {
    if (busy) return;

    const rejection = sizeRejection(file);
    if (rejection) {
      onError(rejection);
      return;
    }

    setBusy(true);
    try {
      const source = await uploadSource(file);
      onUploaded(source);
      onNotice(source.status === 'READY'
        ? `${source.title} is indexed and searchable.`
        : `${source.title} was added. ${source.error || 'It is being read now.'}`);
    } catch (caught) {
      onError(readError(caught, 'The file could not be uploaded.'));
    } finally {
      setBusy(false);

      // Cleared so choosing the same file again still fires a change.
      if (input.current) input.current.value = '';
    }
  };

  const tone = dragging ? 'var(--gl-accent)' : 'var(--gl-line-strong)';

  return (
    <div
      onDragLeave={() => setDragging(false)}
      onDragOver={(event) => {
        event.preventDefault();
        setDragging(true);
      }}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);

        const file = event.dataTransfer.files[0];
        if (file) send(file);
      }}
      style={{
        borderRadius: 'var(--gl-r-md)',
        border: `1px dashed ${tone}`,
        background: dragging ? 'var(--gl-accent-soft)' : 'var(--gl-glass-soft)',
        padding: '24px 16px',
        textAlign: 'center',
        opacity: busy ? 0.7 : 1,
      }}
    >
      {/* `hidden`, not visually-hidden: the button below is the control a
          person sees and tabs to, and a second focusable file input would be a
          stop with no name. A programmatic click still opens the picker. */}
      <input
        ref={input}
        type="file"
        accept={ACCEPT_ATTRIBUTE}
        hidden
        disabled={busy}
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) send(file);
        }}
      />

      <button
        type="button"
        onClick={() => input.current?.click()}
        disabled={busy}
        style={{
          display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8,
          margin: '0 auto', background: 'transparent', border: 'none', cursor: busy ? 'default' : 'pointer',
          font: 'inherit',
        }}
      >
        <span
          style={{
            display: 'grid', placeItems: 'center', width: 40, height: 40,
            borderRadius: 'var(--gl-r-md)', background: 'var(--gl-accent-soft)', color: 'var(--gl-accent-hover)',
          }}
        >
          {busy
            ? <Loader2 size={20} className="animate-spin" />
            : <UploadCloud size={20} aria-hidden="true" />}
        </span>
        <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--gl-ink-strong)' }}>
          {busy ? 'Reading the file…' : 'Drop a file, or choose one'}
        </span>
        <span className="gl-muted" style={{ fontSize: 11.5, maxWidth: 460 }}>
          PDF, Word, Excel, CSV and text up to 25 MB. Text is read from the file; a
          scan or a picture is refused with a sentence saying why.
        </span>
      </button>
    </div>
  );
}
