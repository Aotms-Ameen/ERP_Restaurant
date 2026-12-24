import React, { useCallback, useEffect, useRef, useState } from 'react';

// Wraps any real download call. Status only becomes 'done' after the promise
// resolves (i.e. the file has actually been fetched + handed to the browser).
export function useDownloadFX(resetAfter = 2600) {
  const [status, setStatus] = useState('idle'); // idle | busy | done | error
  const timer = useRef(0);
  const busyRef = useRef(false);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const run = useCallback(
    async (downloadFn) => {
      if (busyRef.current) return false;
      busyRef.current = true;
      window.clearTimeout(timer.current);
      setStatus('busy');
      try {
        const result = await downloadFn();
        // Allow callers to explicitly signal a failed download.
        if (result === false) {
          setStatus('error');
          timer.current = window.setTimeout(() => setStatus('idle'), resetAfter);
          return false;
        }
        setStatus('done');
        timer.current = window.setTimeout(() => setStatus('idle'), resetAfter);
        return true;
      } catch (err) {
        setStatus('error');
        timer.current = window.setTimeout(() => setStatus('idle'), resetAfter);
        throw err;
      } finally {
        busyRef.current = false;
      }
    },
    [resetAfter]
  );

  return { status, run, reset: () => setStatus('idle') };
}

// Inline SVG icon that replaces the Download icon while a file is being
// generated, then shows a check only once the download actually succeeded.
export function DownloadStatusIcon({ status, size = 14 }) {
  if (status === 'busy') {
    return (
      <svg
        className="micro-ring micro-ring--spin"
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.25" strokeWidth="2.4" />
        <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
      </svg>
    );
  }
  if (status === 'done') {
    return (
      <svg className="micro-ring micro-ring--done" width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M4.5 12.5 L9.5 17.5 L19.5 7" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  if (status === 'error') {
    return (
      <svg className="micro-ring" width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M6 6 L18 18 M18 6 L6 18" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
      </svg>
    );
  }
  return null;
}

export function downloadStatusLabel(status, defaultLabel) {
  if (status === 'busy') return 'Downloading…';
  if (status === 'done') return 'Downloaded ✓';
  if (status === 'error') return 'Failed — retry';
  return defaultLabel;
}
