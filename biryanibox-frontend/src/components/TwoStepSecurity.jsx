import React, { useState, useEffect, useCallback } from 'react';
import { ShieldCheck, Smartphone, Copy, Check, Loader, Lock } from 'lucide-react';
import { authAPI } from '../services/api';
import { useAuth } from '../context/useContextHooks';

// ── Two-step login (authenticator app TOTP) card ─────────────────────────────
// Reused in the customer ProfileHub (glass/white-on-dark styling) and in the
// staff Dashboard profile panel (gl-* design system), so every class that
// differs between the two themes is picked from the map below.
const THEMES = {
  glass: {
    card: 'bg-secondary/40 border border-white/10 rounded-3xl p-6 space-y-4',
    head: 'flex items-center justify-between gap-3',
    titleWrap: 'flex items-center gap-3 min-w-0',
    iconBox: 'w-10 h-10 rounded-xl bg-primary/15 border border-primary/30 text-primary flex items-center justify-center shrink-0',
    title: 'font-black text-white text-base',
    muted: 'text-xs text-white/50 leading-relaxed',
    label: 'text-[10px] font-black uppercase tracking-widest text-white/40 mb-2 block',
    input: 'w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-primary/50',
    codeInput: 'w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-lg font-black tracking-[0.4em] text-center text-white focus:outline-none focus:border-primary/50',
    primaryBtn: 'w-full py-3 bg-primary text-white font-black text-xs uppercase tracking-widest rounded-xl disabled:opacity-60 flex items-center justify-center gap-2 hover:bg-primary-hover transition-all',
    ghostBtn: 'w-full py-3 bg-secondary border border-white/20 text-white font-black text-xs uppercase tracking-widest rounded-xl disabled:opacity-60 flex items-center justify-center gap-2 hover:bg-white/10 transition-all',
    dangerBtn: 'w-full py-3 bg-red-500/10 border border-red-500/30 text-red-400 font-black text-xs uppercase tracking-widest rounded-xl disabled:opacity-60 flex items-center justify-center gap-2 hover:bg-red-500/20 transition-all',
    secretBox: 'bg-white/5 border border-white/10 rounded-xl p-3',
    secretText: 'text-xs font-bold text-white break-all',
    copyBtn: 'shrink-0 p-2 rounded-lg border border-white/10 bg-white/5 text-white/60 hover:text-white',
    okBox: 'px-4 py-3 bg-green-500/10 border border-green-500/20 rounded-xl text-green-400 text-xs font-bold',
    errBox: 'px-4 py-3 bg-red-500/10 border border-red-500/20 rounded-xl text-red-400 text-xs font-bold',
    badgeOn: 'shrink-0 text-[10px] font-black uppercase tracking-widest px-3 py-1.5 rounded-full bg-green-500/15 border border-green-500/30 text-green-400',
    badgeOff: 'shrink-0 text-[10px] font-black uppercase tracking-widest px-3 py-1.5 rounded-full bg-white/5 border border-white/10 text-white/50',
  },
  gl: {
    card: 'gl-panel',
    head: 'flex items-center justify-between gap-3 flex-wrap',
    titleWrap: 'flex items-center gap-3 min-w-0',
    iconBox: 'w-10 h-10 rounded-xl flex items-center justify-center shrink-0',
    title: 'gl-h3',
    muted: 'gl-muted',
    label: 'gl-label',
    input: 'gl-input',
    codeInput: 'gl-input text-center',
    primaryBtn: 'gl-btn gl-btn-primary',
    ghostBtn: 'gl-btn gl-btn-secondary',
    dangerBtn: 'gl-btn gl-btn-secondary',
    secretBox: '',
    secretText: 'text-xs font-bold break-all font-mono',
    copyBtn: 'shrink-0 p-2 rounded-lg',
    okBox: 'px-4 py-3 rounded-xl text-xs font-bold',
    errBox: 'px-4 py-3 rounded-xl text-xs font-bold',
    badgeOn: 'gl-badge gl-badge--success',
    badgeOff: 'gl-badge gl-badge--neutral',
  },
};

const GL_INLINE = {
  iconBox: { background: 'var(--gl-accent-soft)', border: '1px solid var(--gl-accent-line)', color: 'var(--gl-accent-hover)' },
  codeInput: { fontSize: 18, fontWeight: 800, letterSpacing: '.4em' },
  secretBox: { background: 'var(--gl-surface-sunken)', border: '1px solid var(--gl-line)', borderRadius: 'var(--gl-r-md)', padding: 12 },
  copyBtn: { border: '1px solid var(--gl-line)', background: 'var(--gl-surface)', color: 'var(--gl-ink-muted)' },
  okBox: { background: 'rgba(22,163,74,.1)', color: '#15803d', border: '1px solid rgba(22,163,74,.24)' },
  errBox: { background: 'rgba(220,38,38,.08)', color: '#b91c1c', border: '1px solid rgba(220,38,38,.22)' },
  dangerBtn: { color: '#b91c1c' },
};

const TwoStepSecurity = ({ variant = 'glass' }) => {
  const { updateUser } = useAuth() || {};
  const T = THEMES[variant] || THEMES.glass;
  const isGl = variant === 'gl';

  const [status, setStatus] = useState(null); // { enabled, required, available }
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Enrollment (QR + first code)
  const [setupData, setSetupData] = useState(null);
  const [code, setCode] = useState('');
  const [copied, setCopied] = useState(false);

  // Disable
  const [showDisable, setShowDisable] = useState(false);
  const [password, setPassword] = useState('');

  const loadStatus = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authAPI.mfaStatus();
      setStatus({ enabled: !!res.enabled, required: !!res.required, available: !!res.available });
      setError('');
    } catch (err) {
      setError(err.message || 'Could not load two-step login settings.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadStatus(); }, [loadStatus]);

  const startSetup = async () => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await authAPI.mfaSetup();
      if (!res?.factor_id) throw new Error('Could not create the authenticator setup');
      setSetupData(res);
      setCode('');
      setCopied(false);
    } catch (err) {
      if (err.code === 'MFA_ALREADY_ENABLED' || err.code === 'MFA_ALREADY_ENROLLED') {
        setStatus(prev => ({ ...(prev || {}), enabled: true }));
        setError('Two-step login is already enabled on this account.');
      } else {
        setError(err.message || 'Could not start authenticator setup.');
      }
    } finally {
      setBusy(false);
    }
  };

  const verifySetup = async (e) => {
    e.preventDefault();
    setError('');
    setNotice('');
    if (!setupData?.factor_id) return setError('Restart the authenticator setup.');
    if (code.length !== 6) return setError('Enter the 6-digit code shown in your authenticator app.');
    setBusy(true);
    try {
      const res = await authAPI.mfaSetupVerify({ factor_id: setupData.factor_id, code });
      setStatus(prev => ({ ...(prev || {}), enabled: true }));
      setSetupData(null);
      setCode('');
      setNotice(res?.message || 'Two-step verification is on.');
      if (updateUser) updateUser({ mfa_enabled: true });
    } catch (err) {
      if (err.code === 'MFA_FACTOR_NOT_FOUND' || err.code === 'MFA_ALREADY_ENABLED') {
        setSetupData(null);
        setCode('');
        loadStatus();
      }
      setError(err.message || 'Could not verify the code. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const cancelSetup = () => {
    setSetupData(null);
    setCode('');
    setError('');
  };

  const copySecret = async () => {
    if (!setupData?.secret) return;
    try {
      await navigator.clipboard.writeText(setupData.secret);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch { /* clipboard blocked — key still visible */ }
  };

  const disableMfa = async (e) => {
    e.preventDefault();
    setError('');
    setNotice('');
    if (!password) return setError('Enter your current password to turn off two-step login.');
    setBusy(true);
    try {
      const res = await authAPI.mfaDisable({ password });
      setStatus(prev => ({ ...(prev || {}), enabled: false }));
      setShowDisable(false);
      setPassword('');
      setNotice(res?.message || 'Two-step login turned off.');
      if (updateUser) updateUser({ mfa_enabled: false });
    } catch (err) {
      setError(err.message || 'Could not turn off two-step login.');
    } finally {
      setBusy(false);
    }
  };

  const style = (key) => (isGl ? GL_INLINE[key] : undefined);

  return (
    <div className={T.card}>
      <div className={T.head}>
        <div className={T.titleWrap}>
          <div className={T.iconBox} style={style('iconBox')}>
            <ShieldCheck size={18} />
          </div>
          <div className="min-w-0">
            <h3 className={T.title}>Two-step verification</h3>
            <p className={T.muted} style={{ fontSize: 12 }}>
              Protect your account with the 6-digit code from an authenticator app.
            </p>
          </div>
        </div>
        {status && (
          <span className={status.enabled ? T.badgeOn : T.badgeOff}>
            {status.enabled ? 'On' : 'Off'}
          </span>
        )}
      </div>

      {error && <div className={T.errBox} style={style('errBox')}>{error}</div>}
      {notice && <div className={T.okBox} style={style('okBox')}>{notice}</div>}

      {loading ? (
        <div className={`flex items-center gap-2 py-2 ${variant === 'glass' ? 'text-white/50' : 'gl-muted'}`} style={{ fontSize: 12 }}>
          <Loader size={14} className="animate-spin" /> Loading…
        </div>
      ) : !status ? (
        <button type="button" onClick={loadStatus} className={T.ghostBtn}>Retry</button>
      ) : !status.available ? (
        <p className={T.muted} style={{ fontSize: 12 }}>
          Two-step verification is not available on this server right now.
        </p>
      ) : setupData ? (
        /* ── Enrollment in progress ── */
        <div className="space-y-4">
          <p className={T.muted} style={{ fontSize: 12 }}>
            Scan this QR code with Google Authenticator, Authy, Microsoft Authenticator or any TOTP app, then enter the 6-digit code it shows.
          </p>
          {setupData.qr_code && (
            <div className="flex justify-center">
              <img
                src={setupData.qr_code}
                alt="Authenticator QR code"
                className="w-44 h-44 rounded-2xl bg-white p-2"
                style={{ border: isGl ? '1px solid var(--gl-line)' : '1px solid rgba(255,255,255,0.1)' }}
              />
            </div>
          )}
          {setupData.secret && (
            <div className={T.secretBox} style={style('secretBox')}>
              <p className={T.label} style={{ marginBottom: 6 }}>Can't scan? Enter this key manually</p>
              <div className="flex items-center justify-between gap-2">
                <code className={T.secretText}>{setupData.secret}</code>
                <button type="button" onClick={copySecret} aria-label="Copy setup key" className={T.copyBtn} style={style('copyBtn')}>
                  {copied ? <Check size={14} /> : <Copy size={14} />}
                </button>
              </div>
            </div>
          )}
          <form onSubmit={verifySetup} className="space-y-3">
            <div>
              <label htmlFor={`tfa-code-${variant}`} className={T.label}>Code from your app</label>
              <input
                id={`tfa-code-${variant}`}
                name="code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="••••••"
                className={T.codeInput}
                style={style('codeInput')}
              />
            </div>
            <div className="flex gap-2 flex-wrap">
              <button type="submit" disabled={busy || code.length !== 6} className={T.primaryBtn} style={{ flex: 1 }}>
                {busy ? <Loader size={14} className="animate-spin" /> : <ShieldCheck size={14} />}
                {busy ? 'Verifying…' : 'Verify & Enable'}
              </button>
              <button type="button" onClick={cancelSetup} disabled={busy} className={T.ghostBtn} style={{ flex: 1 }}>
                Cancel
              </button>
            </div>
          </form>
        </div>
      ) : status.enabled ? (
        /* ── Enabled ── */
        <div className="space-y-3">
          <p className={T.muted} style={{ fontSize: 12 }}>
            Signing in asks for a 6-digit code from your authenticator app after your password.
            {status.required && ' Two-step verification is required for your role.'}
          </p>
          {showDisable ? (
            <form onSubmit={disableMfa} className="space-y-3">
              <div>
                <label htmlFor={`tfa-password-${variant}`} className={T.label}>Current password</label>
                <div className="relative">
                  <Lock size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 opacity-50" />
                  <input
                    id={`tfa-password-${variant}`}
                    name="password"
                    type="password"
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Confirm with your password"
                    className={T.input}
                    style={{ paddingLeft: 36 }}
                  />
                </div>
              </div>
              <div className="flex gap-2 flex-wrap">
                <button type="submit" disabled={busy || !password} className={T.dangerBtn} style={{ flex: 1, ...(style('dangerBtn') || {}) }}>
                  {busy ? <Loader size={14} className="animate-spin" /> : <Smartphone size={14} />}
                  {busy ? 'Turning off…' : 'Turn off'}
                </button>
                <button type="button" onClick={() => { setShowDisable(false); setPassword(''); setError(''); }} disabled={busy} className={T.ghostBtn} style={{ flex: 1 }}>
                  Cancel
                </button>
              </div>
            </form>
          ) : (
            <button type="button" onClick={() => { setShowDisable(true); setNotice(''); setError(''); }} className={T.ghostBtn}>
              <Smartphone size={14} /> Turn off two-step login
            </button>
          )}
        </div>
      ) : (
        /* ── Disabled ── */
        <div className="space-y-3">
          <p className={T.muted} style={{ fontSize: 12 }}>
            {status.required
              ? 'Your role requires two-step verification. Set it up now to secure dashboard access.'
              : 'Two-step verification is off. Add an authenticator app for extra protection.'}
          </p>
          <button type="button" onClick={startSetup} disabled={busy} className={T.primaryBtn}>
            {busy ? <Loader size={14} className="animate-spin" /> : <Smartphone size={14} />}
            {busy ? 'Preparing…' : 'Set up authenticator app'}
          </button>
        </div>
      )}
    </div>
  );
};

export default TwoStepSecurity;
