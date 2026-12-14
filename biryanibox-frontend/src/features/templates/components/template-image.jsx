// A template's header sample, fetched as a short-lived signed URL when it is
// about to be shown.
//
// The URL is never stored in the row: it dies in five minutes, and a cached one
// would render once and then fail silently. When the image cannot be fetched —
// the file was removed, storage is down, the row belongs to another workspace —
// the box keeps its WhatsApp grey and reports the failure in a tooltip, so a
// card still looks like a card instead of collapsing.
import { useEffect, useState } from 'react';
import { ImageIcon } from 'lucide-react';

import { fetchTemplateMediaUrl } from '../api';

/**
 * The server signs a link for five minutes. Refreshing a little sooner means a
 * card is never painted with a URL that expires mid-download.
 */
const CACHE_TTL_MS = 240_000;

// One link per template, shared by every place the image appears — the card,
// the detail screen, the builder — so a re-render or a remount costs nothing.
const links = new Map();
const pending = new Map();

function signedUrl(templateId, fresh) {
  const cached = links.get(templateId);

  if (!fresh && cached && cached.expires > Date.now()) {
    return Promise.resolve(cached.url);
  }

  const inflight = pending.get(templateId);

  if (!fresh && inflight) return inflight;

  const load = fetchTemplateMediaUrl(templateId)
    .then((link) => {
      links.set(templateId, { url: link.url, expires: Date.now() + CACHE_TTL_MS });
      return link.url;
    })
    .finally(() => {
      pending.delete(templateId);
    });

  pending.set(templateId, load);

  return load;
}

export function TemplateImage({ templateId, hasMedia, alt, style }) {
  const [url, setUrl] = useState(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!hasMedia) return undefined;

    let active = true;

    signedUrl(templateId, attempt > 0)
      .then((next) => {
        if (!active) return;
        setUrl(next);
        setFailed(false);
      })
      .catch(() => {
        if (!active) return;
        setFailed(true);
      });

    return () => {
      active = false;
    };
  }, [templateId, hasMedia, attempt]);

  if (!hasMedia || failed) {
    return (
      <div
        style={{ display: 'grid', placeItems: 'center', background: '#d1d7db', ...style }}
        title={failed ? 'The header image could not be loaded.' : undefined}
      >
        <ImageIcon size={16} aria-hidden="true" style={{ color: '#5b6b73' }} />
      </div>
    );
  }

  if (!url) {
    return <div aria-hidden="true" className="gl-skeleton" style={{ background: '#d1d7db', ...style }} />;
  }

  return (
    <img
      alt={alt}
      style={{ width: '100%', objectFit: 'cover', display: 'block', ...style }}
      onError={() => {
        // An expired link is the likeliest cause, so retry once with a fresh
        // signature before giving up on the image.
        setUrl(null);

        if (attempt === 0) {
          setAttempt(1);
        } else {
          setFailed(true);
        }
      }}
      src={url}
    />
  );
}
