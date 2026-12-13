import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Download, ExternalLink, QrCode, ShieldAlert } from 'lucide-react';
import {
  PUBLIC_URL_PLACEHOLDER,
  isValidPublicHttpsUrl,
  resolveDeployedSiteUrl,
} from '../../config/siteConfig';

const STORAGE_KEY = 'bb_deployed_url';

export default function QrAccessSection() {
  const [savedCustomUrl, setSavedCustomUrl] = useState(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY) || '';
      return isValidPublicHttpsUrl(stored) ? stored : '';
    } catch {
      return '';
    }
  });

  const [urlInput, setUrlInput] = useState(savedCustomUrl);
  const [inputError, setInputError] = useState('');
  const [pngDataUrl, setPngDataUrl] = useState('');
  const [svgMarkup, setSvgMarkup] = useState('');

  const activeUrl = resolveDeployedSiteUrl(savedCustomUrl);

  useEffect(() => {
    let cancelled = false;

    if (!activeUrl) {
      setPngDataUrl('');
      setSvgMarkup('');
      return () => {
        cancelled = true;
      };
    }

    const qrOptions = {
      errorCorrectionLevel: 'H',
      margin: 2,
      color: {
        dark: '#2A1F14',
        light: '#FFFDF8',
      },
    };

    Promise.all([
      QRCode.toDataURL(activeUrl, { ...qrOptions, width: 1024 }),
      QRCode.toString(activeUrl, { ...qrOptions, type: 'svg', width: 512 }),
    ])
      .then(([png, svg]) => {
        if (!cancelled) {
          setPngDataUrl(png);
          setSvgMarkup(svg);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setPngDataUrl('');
          setSvgMarkup('');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [activeUrl]);

  const handleApplyUrl = (e) => {
    e.preventDefault();
    const candidate = urlInput.trim();

    if (!isValidPublicHttpsUrl(candidate)) {
      setInputError(
        'Enter a valid public HTTPS URL (e.g. https://www.biryani-box.com). Localhost, 127.0.0.1, and private IPs are blocked.'
      );
      return;
    }

    const normalized = new URL(candidate).toString().replace(/\/+$/, '');
    setInputError('');
    setSavedCustomUrl(normalized);
    setUrlInput(normalized);
    try {
      localStorage.setItem(STORAGE_KEY, normalized);
    } catch {
      // Ignore storage quota errors
    }
  };

  const handleClearCustomUrl = () => {
    setSavedCustomUrl('');
    setUrlInput('');
    setInputError('');
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage quota errors
    }
  };

  const handleDownloadPng = () => {
    if (!pngDataUrl) return;
    const link = document.createElement('a');
    link.href = pngDataUrl;
    link.download = 'biryani-box-website-qr.png';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleDownloadSvg = () => {
    if (!svgMarkup) return;
    const blob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'biryani-box-website-qr-print.svg';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <section id="qr-access" className="bb-section bb-qr-section">
      <div className="bb-container">
        <div className="bb-qr-layout">
          <div className="bb-qr-copy">
            <span className="bb-eyebrow">INSTANT MOBILE ACCESS</span>
            <h2 className="bb-section-title">
              Scan to Visit
              <span className="bb-serif-italic"> Our Website.</span>
            </h2>
            <p className="bb-section-lead">
              Point any iPhone or Android camera at the Biryani Box QR code to open our live royal
              menu, interactive dish reveal, and ordering experience directly in your mobile
              browser.
            </p>

            <div className="bb-qr-url-box">
              <span className="bb-qr-url-label">
                {activeUrl ? 'Verified Public Website URL' : 'Deployment URL Placeholder'}
              </span>
              {activeUrl ? (
                <a
                  href={activeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="bb-qr-url-value"
                >
                  <span>{activeUrl}</span>
                  <ExternalLink size={14} strokeWidth={1.75} />
                </a>
              ) : (
                <div className="bb-qr-url-placeholder">
                  <span>{PUBLIC_URL_PLACEHOLDER}</span>
                  <small>Not yet deployed on a public HTTPS host</small>
                </div>
              )}
            </div>

            <form className="bb-qr-form" onSubmit={handleApplyUrl} noValidate>
              <label htmlFor="bb-deployed-url">
                <span>Final Deployed HTTPS URL</span>
                <div className="bb-qr-input-row">
                  <input
                    id="bb-deployed-url"
                    type="url"
                    placeholder="https://www.biryani-box.com"
                    value={urlInput}
                    onChange={(e) => {
                      setUrlInput(e.target.value);
                      if (inputError) setInputError('');
                    }}
                  />
                  <button type="submit" className="bb-btn-secondary bb-qr-apply-btn">
                    <Check size={14} strokeWidth={2} />
                    <span>Bind URL</span>
                  </button>
                </div>
              </label>
              {inputError && <p className="bb-qr-error">{inputError}</p>}
              {savedCustomUrl && (
                <button type="button" className="bb-qr-reset" onClick={handleClearCustomUrl}>
                  Clear bound URL
                </button>
              )}
            </form>
          </div>

          <div className="bb-qr-card-wrap">
            <div className="bb-qr-card">
              <div className="bb-qr-card-brand">
                <span className="bb-brand-mark" aria-hidden="true" />
                <span>BIRYANI BOX · VIJAYAWADA, AP</span>
              </div>

              {activeUrl && pngDataUrl ? (
                <>
                  <div className="bb-qr-frame">
                    <img
                      src={pngDataUrl}
                      alt={`QR code opening ${activeUrl}`}
                      className="bb-qr-image"
                    />
                  </div>
                  <p className="bb-qr-caption">
                    Scan with Camera app on iOS or Android · Opens directly
                  </p>
                  <div className="bb-qr-downloads">
                    <button type="button" className="bb-btn-primary" onClick={handleDownloadPng}>
                      <Download size={15} strokeWidth={1.75} />
                      <span>Download PNG</span>
                    </button>
                    <button type="button" className="bb-btn-secondary" onClick={handleDownloadSvg}>
                      <QrCode size={15} strokeWidth={1.75} />
                      <span>Print SVG</span>
                    </button>
                  </div>
                </>
              ) : (
                <div className="bb-qr-pending">
                  <div className="bb-qr-pending-icon">
                    <ShieldAlert size={28} strokeWidth={1.6} />
                  </div>
                  <h3>QR Code Paused Until Deployment</h3>
                  <p>
                    To prevent a broken or misleading QR code, localhost and private IP addresses
                    are disabled. Deploy your site over HTTPS or enter your live domain on the left
                    to generate downloadable PNG and SVG codes.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
