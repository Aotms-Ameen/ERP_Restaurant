import React, { useCallback, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import QRCode from 'qrcode';
import { Download, Copy, Printer, X, QrCode as QrIcon, Check, Loader, ExternalLink, RefreshCw, ShieldCheck } from 'lucide-react';
import { tablesAPI } from '../services/api';

// Where a scanned table QR should land.
// Set VITE_PUBLIC_URL in a deployed environment so QRs generated from a local
// dashboard still point at the live storefront.
const storefrontOrigin = () => {
  const configured = import.meta.env?.VITE_PUBLIC_URL;
  if (configured) return configured.replace(/\/+$/, '');
  return window.location.origin;
};

// ── Table tokens ───────────────────────────────────────────────────────────
// One request feeds every card on the tables screen. A token turns the printed
// link into /?table=N&qr=<token>; the server refuses a card once it expires.
let tokenCache = null;
let tokenRequest = null;

const loadTokens = (force = false) => {
  if (!force && tokenCache) return Promise.resolve(tokenCache);
  if (!force && tokenRequest) return tokenRequest;
  tokenRequest = tablesAPI.qrTokens()
    .then((res) => {
      tokenCache = new Map((res?.data || []).map((row) => [String(row.table_id), row]));
      tokenRequest = null;
      return tokenCache;
    })
    .catch(() => {
      // A chef or an expired session simply gets the token-less link.
      tokenCache = new Map();
      tokenRequest = null;
      return tokenCache;
    });
  return tokenRequest;
};

const tableKeyOf = (table) => String(table?.id || table?._id || table?.table_number || '');

const expiryLabel = (iso) => {
  if (!iso) return '';
  return new Date(iso).toLocaleString([], { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
};

export const tableMenuUrl = (table, token) => {
  const ref = table?.table_number ?? table?.label ?? '';
  const base = `${storefrontOrigin()}/?table=${encodeURIComponent(ref)}`;
  return token ? `${base}&qr=${encodeURIComponent(token)}` : base;
};

export const tableDisplayName = (table) => {
  if (!table) return 'Table';
  const lbl = table.label || String(table.table_number || '');
  const n = parseInt(lbl, 10);
  return (!isNaN(n) && String(n) === lbl.trim()) ? `Table ${n}` : lbl;
};

// Crisp white QR preview button shown on each table card in the dashboard.
export const TableQRThumb = ({ table, onOpen }) => {
  const [src, setSrc] = useState('');
  const [token, setToken] = useState('');
  const url = table ? tableMenuUrl(table, token) : '';

  useEffect(() => {
    let cancelled = false;
    loadTokens().then((map) => {
      if (cancelled) return;
      const row = map.get(tableKeyOf(table));
      setToken(row && !row.expired ? row.qr_token : '');
    });
    return () => { cancelled = true; };
  }, [table]);

  useEffect(() => {
    if (!url) return;
    let cancelled = false;
    QRCode.toDataURL(url, { width: 192, margin: 1, color: { dark: '#0F172A', light: '#FFFFFF' } })
      .then(d => { if (!cancelled) setSrc(d); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [url]);

  return (
    <button
      type="button"
      onClick={onOpen}
      title={`${tableDisplayName(table)} QR — view / download`}
      className="w-9 h-9 rounded-xl bg-white flex items-center justify-center overflow-hidden border border-slate-200 shadow-sm hover:border-amber-500 hover:ring-2 hover:ring-amber-500/20 transition-all shrink-0 group/qr relative"
    >
      {src
        ? <img src={src} alt={`${tableDisplayName(table)} QR code`} className="w-full h-full object-contain p-0.5" />
        : <QrIcon size={14} className="text-slate-400" />}
      <span className="absolute inset-0 bg-slate-900/65 opacity-0 group-hover/qr:opacity-100 flex items-center justify-center transition-opacity admin-on-solid">
        <Download size={12} className="text-white" />
      </span>
    </button>
  );
};

const TableQRModal = ({ table, onClose }) => {
  const [dataUrl, setDataUrl] = useState('');
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [tokenRow, setTokenRow] = useState(null);
  const [rotating, setRotating] = useState(false);

  const liveToken = tokenRow && !tokenRow.expired ? tokenRow.qr_token : '';
  const url = table ? tableMenuUrl(table, liveToken) : '';
  const name = tableDisplayName(table);

  // Opening the sheet is the staff intent to print a code, so a table with no
  // token (or an expired one) gets a fresh token right away.
  useEffect(() => {
    if (!table) return undefined;
    let cancelled = false;
    (async () => {
      const map = await loadTokens();
      let row = map.get(tableKeyOf(table)) || null;
      if (!row || !row.qr_token || row.expired) {
        try {
          const res = await tablesAPI.mintQrToken(tableKeyOf(table));
          row = res?.data || row;
          tokenCache = null;
        } catch (err) {
          if (!cancelled) setError(err?.message || 'Could not create a table token — the link will still open the menu.');
        }
      }
      if (!cancelled) setTokenRow(row);
    })();
    return () => { cancelled = true; };
  }, [table]);

  const rotate = useCallback(async () => {
    if (!table || rotating) return;
    setRotating(true);
    setError('');
    try {
      const res = await tablesAPI.mintQrToken(tableKeyOf(table));
      tokenCache = null;
      setTokenRow(res?.data || null);
    } catch (err) {
      setError(err?.message || 'Could not generate a new code.');
    } finally {
      setRotating(false);
    }
  }, [table, rotating]);

  useEffect(() => {
    if (!table) return;
    let cancelled = false;
    setDataUrl(''); setError(''); setCopied(false);

    QRCode.toDataURL(url, {
      width: 900,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: { dark: '#0F172A', light: '#FFFFFF' },
    })
      .then(d => { if (!cancelled) setDataUrl(d); })
      .catch(e => { if (!cancelled) setError(e.message || 'Could not generate the QR code.'); });

    return () => { cancelled = true; };
  }, [table, url]);

  if (!table) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('Copy failed — select the link below and copy it manually.');
    }
  };

  const handlePrint = () => {
    if (!dataUrl) return;
    const win = window.open('', '_blank', 'width=460,height=640');
    if (!win) return;
    const doc = win.document;
    doc.title = `${name} — QR`;

    const wrap = doc.createElement('div');
    wrap.style.cssText = 'font-family:system-ui,sans-serif;text-align:center;padding:32px';

    const title = doc.createElement('h1');
    title.textContent = name;
    title.style.cssText = 'font-size:26px;margin:0 0 4px';

    const sub = doc.createElement('p');
    sub.textContent = 'Scan to view the menu & order';
    sub.style.cssText = 'color:#64748b;margin:0 0 24px;font-size:13px;letter-spacing:.08em;text-transform:uppercase';

    const img = doc.createElement('img');
    img.src = dataUrl;
    img.style.cssText = 'width:320px;height:320px;image-rendering:pixelated';

    const link = doc.createElement('p');
    link.textContent = url;
    link.style.cssText = 'font-size:11px;color:#64748b;margin-top:20px;word-break:break-all';

    wrap.append(title, sub, img, link);
    doc.body.appendChild(wrap);
    win.focus();
    win.print();
  };

  const handleDownload = () => {
    if (!dataUrl) return;
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `${name.replace(/\s+/g, '-').toLowerCase()}-qr.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  return (
    <motion.div
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-[60] flex items-center justify-center p-4 overflow-y-auto"
      onClick={onClose}
    >
      <motion.div
        initial={{ scale: 0.94, opacity: 0, y: 10 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.94, opacity: 0, y: 10 }}
        onClick={e => e.stopPropagation()}
        className="bg-white rounded-3xl border border-slate-200 w-full max-w-sm shadow-2xl overflow-hidden max-h-[92vh] flex flex-col my-auto"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50/70 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600">
              <QrIcon size={18} />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900 leading-tight">Table QR Code</h3>
              <p className="text-[11px] font-medium text-slate-500">Scan-to-order menu link</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-500 hover:text-slate-900 transition-all"
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-6 space-y-5 overflow-y-auto">
          <div className="text-center">
            <p className="text-xl font-extrabold text-slate-900">{name}</p>
            <p className="text-[11px] text-slate-500 font-semibold uppercase tracking-wider mt-1">
              {table.capacity ? `${table.capacity} seats` : 'Dining Table'}
              {table.type && table.type !== 'regular' ? ` · ${table.type}` : ''}
            </p>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-5 flex items-center justify-center min-h-[220px]">
            {error ? (
              <p className="text-rose-600 text-xs font-bold text-center px-4">{error}</p>
            ) : dataUrl ? (
              <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-sm">
                <img src={dataUrl} alt={`${name} QR code`} className="w-full max-w-[190px] h-auto" />
              </div>
            ) : (
              <Loader size={26} className="animate-spin text-amber-500" />
            )}
          </div>

          {/* Token status — a printed code stops working at this timestamp */}
          <div className="rounded-2xl border border-slate-200 bg-white px-3.5 py-2.5 space-y-1.5">
            <div className="flex items-center justify-between gap-3">
              <span className="flex min-w-0 items-center gap-2 text-[11px] font-bold text-slate-600">
                <ShieldCheck size={14} className={liveToken ? 'text-emerald-600 shrink-0' : 'text-slate-400 shrink-0'} />
                <span className="min-w-0 truncate">
                  {tokenRow === null
                    ? 'Checking table code…'
                    : liveToken
                      ? `Code valid till ${expiryLabel(tokenRow.qr_token_expires_at)}`
                      : 'No active code — using the plain table link'}
                </span>
              </span>
              <button
                type="button"
                onClick={rotate}
                disabled={rotating}
                className="shrink-0 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[10px] font-black uppercase tracking-wider text-slate-600 hover:border-amber-400 hover:text-amber-700 disabled:opacity-50 transition-all"
              >
                {rotating ? <Loader size={12} className="animate-spin" /> : <RefreshCw size={12} />} New code
              </button>
            </div>
            <p className="text-[10px] leading-snug text-slate-400">
              Any previously printed copy stops working once its code expires.
            </p>
          </div>

          <div className="text-center bg-slate-50 border border-slate-200/80 rounded-2xl p-3.5">
            <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest mb-1">Scan Opens</p>
            <p className="text-[11px] text-slate-700 break-all font-mono font-medium">{url}</p>
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 mt-2.5 text-[11px] font-bold text-amber-600 hover:text-amber-700 hover:underline"
            >
              <ExternalLink size={12} /> Preview live table menu
            </a>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              onClick={handleDownload}
              disabled={!dataUrl}
              className="flex items-center justify-center gap-2 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition-all disabled:opacity-40"
            >
              <Download size={14} /> Download PNG
            </button>
            <button
              onClick={handlePrint}
              disabled={!dataUrl}
              className="flex items-center justify-center gap-2 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition-all disabled:opacity-40"
            >
              <Printer size={14} /> Print Card
            </button>
          </div>

          <button
            onClick={handleCopy}
            className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 hover:border-slate-300 text-slate-700 text-xs font-bold transition-all"
          >
            {copied
              ? <><Check size={14} className="text-emerald-600" /> Link Copied</>
              : <><Copy size={14} /> Copy Menu Link</>}
          </button>

          <button
            onClick={onClose}
            className="w-full py-3 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white rounded-2xl text-xs font-extrabold uppercase tracking-wider transition-all shadow-md shadow-amber-500/25 admin-on-solid"
          >
            Done
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
};

export default TableQRModal;
