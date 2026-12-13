// The edit screen's gate.
//
// The builder wants a row it can write whole, so this wrapper reads the row,
// decides whether this build can, and only then paints the form. A template
// still in review, disabled by Meta, or carrying a component the builder
// cannot write gets the reason instead of a form that would fail on submit.
import { useEffect, useState } from 'react';
import { ArrowLeft, Loader2, TriangleAlert } from 'lucide-react';

import { fetchTemplate, fetchTemplateMediaUrl } from '../api';
import { editBlocker } from '../edit-draft';
import { TemplateBuilder } from './template-builder';

export function TemplateEditor({ id, onBack, onFinished, notify }) {
  const [facts, setFacts] = useState(null);
  const [imageUrl, setImageUrl] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;

    void (async () => {
      try {
        const row = await fetchTemplate(id);
        if (!active) return;

        setFacts(row);

        if (!row.hasMedia) return;

        // A signed URL dies in five minutes, so it is asked for on mount and
        // never stored. Losing it costs the preview only: the path in the row
        // is what the form sends back, and the API re-mints from its own copy.
        try {
          const media = await fetchTemplateMediaUrl(id);
          if (active) setImageUrl(media.url);
        } catch {
          if (active) setImageUrl(null);
        }
      } catch (caught) {
        if (!active) return;

        setError(caught?.message || 'That template could not be read.');
      }
    })();

    return () => {
      active = false;
    };
  }, [id]);

  if (error) {
    return <Notice body={error} onBack={onBack} title="This template could not be read" />;
  }

  if (!facts) {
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

  const blocked = editBlocker(facts);

  if (blocked) {
    return <Notice body={blocked} onBack={onBack} title="This template cannot be edited here" />;
  }

  return (
    <TemplateBuilder
      editing={{ facts, imageUrl }}
      notify={notify}
      onCancelled={onBack}
      onFinished={onFinished}
    />
  );
}

/** Why the form is not on screen, and the way back to the template itself. */
function Notice({ title, body, onBack }) {
  return (
    <div
      style={{
        borderRadius: 'var(--gl-r-lg)',
        border: '1px solid var(--gl-line)',
        background: 'var(--gl-surface)',
        padding: 24,
      }}
    >
      <h2
        style={{
          margin: 0,
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          fontSize: 14,
          fontWeight: 600,
          color: 'var(--gl-ink-strong)',
        }}
      >
        <TriangleAlert size={16} aria-hidden="true" style={{ color: 'var(--gl-warning)' }} />
        {title}
      </h2>
      <p style={{ margin: '6px 0 0', maxWidth: 560, fontSize: 13, lineHeight: 1.6, color: 'var(--gl-ink-muted)' }}>
        {body}
      </p>
      <button className="gl-btn gl-btn-secondary" onClick={onBack} type="button" style={{ marginTop: 16 }}>
        <ArrowLeft size={15} aria-hidden="true" />
        Back to template
      </button>
    </div>
  );
}
