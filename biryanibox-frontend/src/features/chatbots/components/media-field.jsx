// Pictures and files on a card.
//
// Both are a list of addresses backed by the card library: an upload lands in
// the workspace bucket first, so it can be reused on another card and survives
// this screen. The fields differ only in what they accept and in what the first
// entry means — a card's first picture is its header, every other one is a
// message of its own.
import { useRef, useState } from 'react';
import { FileText, Upload, X } from 'lucide-react';

import { Field } from '../../../components/whatsapp/ui';
import { readError } from '../api';

const PICKER_ID = (suffix) => `bot-media-${suffix}`;

export function MediaField({
  label,
  help,
  mode,
  images = [],
  files = [],
  max,
  library,
  onUpload,
  onChange,
}) {
  const input = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pictures = mode === 'images';
  const values = pictures ? images : files;
  const full = values.length >= max;

  // The library arrives from the network and is filtered while this renders, so
  // anything that is not a list is treated as an empty one — a shape that drifted
  // must not take the whole card editor down with it.
  const usable = (Array.isArray(library) ? library : []).filter((asset) => (
    pictures
      ? asset.kind === 'image'
      : asset.kind === 'video' || (asset.kind === 'document' && /pdf$/i.test(asset.mime || ''))
  ));

  const addUrl = (url) => {
    if (!url || full) return;
    onChange(pictures ? [...images, url] : [...files, { url, name: nameOf(url), kind: kindOf(url) }]);
  };

  const upload = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setBusy(true);
    setError('');
    try {
      const asset = await onUpload(file);
      if (asset) addUrl(asset.url);
    } catch (caught) {
      setError(readError(caught, 'That file could not be uploaded.'));
    } finally {
      setBusy(false);
    }
  };

  const remove = (index) => onChange(values.filter((_, at) => at !== index));

  return (
    <Field label={`${label} (${values.length}/${max})`} help={help}>
      <div className="gl-stack" style={{ gap: 6 }}>
        {values.map((entry, index) => {
          const url = pictures ? entry : entry.url;
          return (
            <div
              key={`${url}-${index}`}
              className="gl-row"
              style={{
                gap: 8, padding: '6px 8px', borderRadius: 'var(--gl-r-sm)',
                border: '1px solid var(--gl-line)', background: 'var(--gl-surface)', alignItems: 'center',
              }}
            >
              {pictures ? (
                <img
                  src={url}
                  alt=""
                  style={{ width: 34, height: 34, borderRadius: 6, objectFit: 'cover', flexShrink: 0 }}
                />
              ) : (
                <FileText size={16} style={{ color: 'var(--gl-ink-faint)', flexShrink: 0 }} />
              )}
              <span className="gl-muted" style={{ flex: 1, minWidth: 0, fontSize: 11.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {pictures ? (index === 0 ? 'Header picture' : `Picture ${index + 1}`) : entry.name}
              </span>
              <button
                type="button"
                className="gl-btn gl-btn-ghost gl-btn-sm"
                onClick={() => remove(index)}
                aria-label={`Remove ${pictures ? 'picture' : entry.name}`}
              >
                <X size={13} />
              </button>
            </div>
          );
        })}

        {values.length === 0 && (
          <span className="gl-help">{pictures ? 'No picture — the heading becomes the header.' : 'No files attached.'}</span>
        )}

        <div className="gl-row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="gl-btn gl-btn-secondary gl-btn-sm"
            disabled={busy || full}
            onClick={() => input.current?.click()}
          >
            <Upload size={14} />
            {busy ? 'Uploading…' : 'Upload'}
          </button>

          <label htmlFor={PICKER_ID(mode)} className="gl-help" style={{ display: 'none' }}>Pick from library</label>
          <select
            id={PICKER_ID(mode)}
            className="gl-select"
            value=""
            disabled={full || usable.length === 0}
            onChange={(event) => addUrl(event.target.value)}
            style={{ width: 'auto', maxWidth: 220, fontSize: 12 }}
          >
            <option value="">
              {usable.length ? 'Add from library…' : 'Library is empty'}
            </option>
            {usable.map((asset) => (
              <option key={asset.path} value={asset.url}>{asset.name}</option>
            ))}
          </select>

          <input
            ref={input}
            type="file"
            accept={pictures ? 'image/jpeg,image/png,image/webp,image/avif' : 'application/pdf,video/mp4,video/3gpp'}
            onChange={upload}
            style={{ display: 'none' }}
          />
        </div>

        {error && <span className="gl-help" style={{ color: 'var(--gl-error)' }}>{error}</span>}
      </div>
    </Field>
  );
}

function nameOf(url) {
  const base = String(url).split(/[?#]/)[0].split('/').pop() || 'file';
  try {
    return decodeURIComponent(base);
  } catch {
    return base;
  }
}

const kindOf = (url) => (/\.(mp4|3gp)$/i.test(url) ? 'video' : 'document');
