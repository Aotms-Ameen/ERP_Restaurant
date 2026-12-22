import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { useAuth } from '../context/useContextHooks';
import { useNavigate } from 'react-router-dom';
import {
  LogIn,
  Mail,
  Lock,
  Eye,
  EyeOff,
  Loader,
  User,
  UserPlus,
  ShieldCheck,
  Smartphone,
  ArrowLeft,
  Copy,
  Check
} from 'lucide-react';
import { authAPI } from '../services/api';

// Google Identity Services — loaded on demand so the page stays fast and simply
// reports "not configured" when no client id is present.
const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID || '';
const GOOGLE_SCRIPT_SRC = 'https://accounts.google.com/gsi/client';

let googleScriptPromise = null;
const loadGoogleScript = () => {
  if (window.google?.accounts?.id) return Promise.resolve();
  if (googleScriptPromise) return googleScriptPromise;

  googleScriptPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${GOOGLE_SCRIPT_SRC}"]`);
    const script = existing || document.createElement('script');
    script.src = GOOGLE_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      googleScriptPromise = null;
      reject(new Error('Could not load Google sign-in. Check your connection and try again.'));
    };
    if (!existing) document.head.appendChild(script);
  });

  return googleScriptPromise;
};

// Google's four-colour mark, inlined so the button needs no icon dependency.
const GoogleMark = ({ size = 18 }) => (
  <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
  </svg>
);

const Auth = () => {
  const { login, verifyMfa, commitLogin, loading } = useAuth();
  const navigate = useNavigate();

  // Sign In states
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);

  // Create Account states — email OTP first, then pending owner approval
  const [mode, setMode] = useState('signin'); // 'signin' | 'signup'
  const [suName, setSuName] = useState('');
  const [suEmail, setSuEmail] = useState('');
  const [suPassword, setSuPassword] = useState('');
  const [suConfirm, setSuConfirm] = useState('');
  const [suShowPass, setSuShowPass] = useState(false);
  const [suBusy, setSuBusy] = useState(false);
  const [suStep, setSuStep] = useState('form'); // 'form' | 'otp'
  const [suOtp, setSuOtp] = useState('');

  // Two-step login (authenticator app TOTP) states
  const [mfaStage, setMfaStage] = useState(null); // null | 'verify' | 'setup'
  const [mfaToken, setMfaToken] = useState('');
  const [mfaCode, setMfaCode] = useState('');
  const [mfaBusy, setMfaBusy] = useState(false);
  const [setupToken, setSetupToken] = useState('');
  const [setupData, setSetupData] = useState(null); // { factor_id, qr_code, secret, uri, account }
  const [setupCode, setSetupCode] = useState('');
  const [setupBusy, setSetupBusy] = useState(false);
  const [setupLoading, setSetupLoading] = useState(false);
  const [secretCopied, setSecretCopied] = useState(false);

  // Feedback states
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);

  // Forgot password states
  const [showFP, setShowFP] = useState(false);
  const [fpEmail, setFpEmail] = useState('');
  const [fpOtp, setFpOtp] = useState('');
  const [fpNew, setFpNew] = useState('');
  const [fpConfirm, setFpConfirm] = useState('');
  const [fpStep, setFpStep] = useState('email'); // 'email' | 'reset'

  // Redirect user based on returned role after login
  const redirectByRole = (userRole) => {
    if (['rider', 'delivery'].includes(userRole)) {
      navigate('/rider');
    } else if (['owner', 'manager', 'waiter', 'chef'].includes(userRole)) {
      navigate('/dashboard');
    } else {
      navigate('/');
    }
  };

  // ── TWO-STEP LOGIN HELPERS ──
  const resetMfaFlow = () => {
    setMfaStage(null);
    setMfaToken('');
    setMfaCode('');
    setSetupToken('');
    setSetupData(null);
    setSetupCode('');
    setSetupLoading(false);
    setSecretCopied(false);
  };

  const finishLogin = (user, token) => {
    resetMfaFlow();
    setPassword('');
    commitLogin(user, token);
    redirectByRole(user?.role);
  };

  // Starts the forced authenticator enrollment with the short-lived setup token.
  const beginMfaSetup = async (token) => {
    setMfaStage('setup');
    setSetupToken(token);
    setSetupData(null);
    setSetupCode('');
    setSecretCopied(false);
    setError('');
    setMsg('');
    setSetupLoading(true);
    try {
      const res = await authAPI.mfaSetup(token);
      if (!res?.factor_id) throw new Error('Could not create the authenticator setup');
      setSetupData(res);
    } catch (err) {
      resetMfaFlow();
      if (err.code === 'MFA_ALREADY_ENROLLED' || err.code === 'MFA_ALREADY_ENABLED') {
        setError('Two-step verification is already set up on this account. Sign in again to enter your code.');
      } else {
        setError(err.message || 'Could not start two-step verification setup. Please try again.');
      }
    } finally {
      setSetupLoading(false);
    }
  };

  // Shared gate for password + Google sign-in responses.
  const enterMfa = async (res) => {
    if (res?.mfa_required && res?.mfa_token) {
      setMfaToken(res.mfa_token);
      setMfaCode('');
      setMfaStage('verify');
      setError('');
      setMsg('');
      return true;
    }
    if (res?.mfa_setup_required && res?.setup_token) {
      await beginMfaSetup(res.setup_token);
      return true;
    }
    return false;
  };

  // ── SIGN IN HANDLER ──
  const handleSignIn = async (e) => {
    e.preventDefault();
    setError('');
    if (!email.trim()) return setError('Email is required');
    if (!password.trim()) return setError('Password is required');

    const result = await login(email.trim(), password);
    if (!result.success) {
      setError(result.error || 'Invalid credentials. Please check your email and password.');
      return;
    }

    if (result.mfaRequired) {
      setMfaToken(result.mfaToken || '');
      setMfaCode('');
      setMfaStage('verify');
      setMsg('');
      return;
    }
    if (result.mfaSetupRequired) {
      await beginMfaSetup(result.setupToken);
      return;
    }

    finishLogin(result.user, result.token);
  };

  // ── TWO-STEP VERIFY (login second step) ──
  const handleMfaVerify = async (e) => {
    e.preventDefault();
    setError('');
    const code = mfaCode.replace(/\D/g, '');
    if (code.length !== 6) return setError('Enter the 6-digit code from your authenticator app.');
    if (!mfaToken) {
      resetMfaFlow();
      return setError('Your sign-in session expired. Please sign in again.');
    }

    setMfaBusy(true);
    try {
      const result = await verifyMfa(mfaToken, code);
      if (result.success) {
        finishLogin(result.user, result.token);
        return;
      }

      if (result.code === 'MFA_CHALLENGE_EXPIRED') {
        // The Supabase challenge lapsed — swap it for a fresh one silently.
        try {
          const fresh = await authAPI.mfaChallenge({ mfa_token: mfaToken });
          if (fresh?.mfa_token) {
            setMfaToken(fresh.mfa_token);
            setMfaCode('');
            setError('The code window expired and was refreshed. Enter the current code from your authenticator app.');
            return;
          }
        } catch (refreshErr) {
          if (refreshErr.code === 'MFA_SESSION_EXPIRED' || refreshErr.status === 401) {
            resetMfaFlow();
            setError('Your sign-in session expired. Please sign in again.');
            return;
          }
          setError(refreshErr.message || result.error || 'Could not verify the code. Please try again.');
          return;
        }
      }

      if (result.code === 'MFA_SESSION_EXPIRED') {
        resetMfaFlow();
        setError(result.error || 'Your sign-in session expired. Please sign in again.');
        return;
      }
      setError(result.error || 'Invalid verification code. Check your authenticator app and try again.');
    } finally {
      setMfaBusy(false);
    }
  };

  // ── FORCED SETUP VERIFY (first code from the authenticator) ──
  const handleSetupVerify = async (e) => {
    e.preventDefault();
    setError('');
    const code = setupCode.replace(/\D/g, '');
    if (!setupData?.factor_id) return setError('Authenticator setup is not ready yet.');
    if (code.length !== 6) return setError('Enter the 6-digit code shown in your authenticator app.');

    setSetupBusy(true);
    try {
      const res = await authAPI.mfaSetupVerify({ factor_id: setupData.factor_id, code }, setupToken);
      if (!res?.token || !res?.user) throw new Error('Two-step verification did not return a session');
      finishLogin(res.user, res.token);
    } catch (err) {
      if (err.code === 'MFA_FACTOR_NOT_FOUND') {
        setError('This setup expired. Start again to get a new QR code.');
        resetMfaFlow();
        return;
      }
      if (err.status === 401) {
        resetMfaFlow();
        setError('Your setup session expired. Please sign in again.');
        return;
      }
      setError(err.message || 'Could not verify the code. Please try again.');
    } finally {
      setSetupBusy(false);
    }
  };

  const copySetupSecret = async () => {
    if (!setupData?.secret) return;
    try {
      await navigator.clipboard.writeText(setupData.secret);
      setSecretCopied(true);
      setTimeout(() => setSecretCopied(false), 1800);
    } catch { /* clipboard blocked — the key is still visible */ }
  };

  const backToSignIn = () => {
    resetMfaFlow();
    setPassword('');
    setError('');
    setMsg('');
  };

  const switchMode = (next) => {
    resetMfaFlow();
    setMode(next);
    setSuStep('form');
    setSuOtp('');
    setError('');
    setMsg('');
    setShowFP(false);
    setFpStep('email');
  };

  // ── CREATE ACCOUNT HANDLER (step 1: validate + email OTP) ──
  // Stores a pending account on the server and emails an OTP. The owner is
  // only notified after the code is verified in step 2.
  const handleCreateAccount = async (e) => {
    e.preventDefault();
    setError('');
    setMsg('');
    const name = suName.trim();
    const mail = suEmail.trim();
    if (!name) return setError('Name is required');
    if (!mail) return setError('Email is required');
    if (!/^\S+@\S+\.\S+$/.test(mail)) return setError('Enter a valid email address');
    if (suPassword.length < 6) return setError('Password must be at least 6 characters');
    if (suPassword !== suConfirm) return setError('Passwords do not match');

    setSuBusy(true);
    try {
      const res = await authAPI.registerRequestOTP({
        name,
        email: mail,
        password: suPassword,
        confirm_password: suConfirm,
      });
      setSuStep('otp');
      setSuOtp('');
      setMsg(res?.message || `We sent a 6-digit verification code to ${mail}.`);
    } catch (err) {
      setError(err.message || 'Could not send the verification code. Please try again.');
    } finally {
      setSuBusy(false);
    }
  };

  // ── CREATE ACCOUNT OTP VERIFY (step 2: code → owner approval) ──
  const handleVerifySignupOtp = async (e) => {
    e.preventDefault();
    setError('');
    const mail = suEmail.trim();
    const code = suOtp.replace(/\D/g, '');
    if (!mail) return setError('Email is required');
    if (code.length !== 6) return setError('Enter the 6-digit code sent to your email');

    setSuBusy(true);
    try {
      const res = await authAPI.registerRequestVerifyOTP({ email: mail, otp: code });
      setMsg(res?.message || 'Email verified. Your account request was sent to the owner — you can sign in once approved.');
      setMode('signin');
      setSuStep('form');
      setSuOtp('');
      setEmail(mail);
      setPassword('');
      setSuName('');
      setSuEmail('');
      setSuPassword('');
      setSuConfirm('');
    } catch (err) {
      setError(err.message || 'Could not verify the code. Please try again.');
    } finally {
      setSuBusy(false);
    }
  };

  // Resends the OTP for the details already entered (expired or lost email).
  const handleResendSignupOtp = async () => {
    setError('');
    setMsg('');
    const mail = suEmail.trim();
    setSuBusy(true);
    try {
      const res = await authAPI.registerRequestOTP({
        name: suName.trim(),
        email: mail,
        password: suPassword,
        confirm_password: suConfirm,
      });
      setSuOtp('');
      setMsg(res?.message || `We sent a new 6-digit code to ${mail}.`);
    } catch (err) {
      setError(err.message || 'Could not resend the code. Please try again.');
    } finally {
      setSuBusy(false);
    }
  };

  const backToSignupForm = () => {
    setSuStep('form');
    setSuOtp('');
    setError('');
    setMsg('');
  };

  // ── GOOGLE SIGN IN ──
  // The backend verifies the Google ID token and returns the same session shape
  // as /auth/login, so the rest of the app cannot tell the two flows apart.
  const handleGoogleCredential = async (googleResponse) => {
    if (!googleResponse?.credential) {
      setGoogleBusy(false);
      return;
    }

    setError('');
    setMsg('');
    try {
      const res = await authAPI.googleLogin({ credential: googleResponse.credential });
      if (await enterMfa(res)) return;
      if (!res?.token || !res?.user) throw new Error('Google sign-in did not return a session');
      finishLogin(res.user, res.token);
    } catch (err) {
      setError(err.message || 'Google sign-in failed. Please try again.');
    } finally {
      setGoogleBusy(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError('');
    setMsg('');

    if (!GOOGLE_CLIENT_ID) {
      setError('Google sign-in is not configured yet. Add VITE_GOOGLE_CLIENT_ID to the frontend .env and restart the dev server.');
      return;
    }

    setGoogleBusy(true);
    try {
      await loadGoogleScript();
      window.google.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: handleGoogleCredential,
        ux_mode: 'popup',
      });
      // A custom-styled button can only launch the account chooser through
      // prompt(); the moment callback tells us when the browser suppressed it.
      window.google.accounts.id.prompt((notification) => {
        const suppressed =
          notification?.isNotDisplayed?.() ||
          notification?.isSkippedMoment?.() ||
          notification?.isDismissedMoment?.();
        if (suppressed) {
          setGoogleBusy(false);
          setMsg('Google sign-in was closed. Try again, or use your email and password.');
        }
      });
    } catch (err) {
      setGoogleBusy(false);
      setError(err.message || 'Google sign-in is unavailable right now.');
    }
  };

  // ── FORGOT PASSWORD HANDLERS ──
  const handleSendFpOTP = async () => {
    setError('');
    setMsg('');
    if (!fpEmail.trim()) return setError('Enter your registered email');
    setBusy(true);
    try {
      await authAPI.forgotPasswordOTP(fpEmail.trim());
      setFpStep('reset');
      setMsg(`OTP sent to ${fpEmail.trim()}`);
    } catch (err) {
      setError(err.message || 'Failed to send OTP');
    } finally {
      setBusy(false);
    }
  };

  const handleResetFpPass = async (e) => {
    e.preventDefault();
    setError('');
    if (!fpOtp.trim()) return setError('Enter the OTP');
    if (fpNew.length < 6) return setError('Password must be at least 6 characters');
    if (fpNew !== fpConfirm) return setError('Passwords do not match');

    setBusy(true);
    try {
      await authAPI.resetPasswordOTP({
        email: fpEmail.trim(),
        otp: fpOtp.trim(),
        new_password: fpNew,
      });
      setMsg('Password updated! You can now sign in.');
      setShowFP(false);
      setFpStep('email');
      setFpOtp('');
      setFpNew('');
      setFpConfirm('');
    } catch (err) {
      setError(err.message || 'Failed to reset password');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 text-gray-900 p-6">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-md"
      >
        {/* Brand Header */}
        <div className="text-center mb-8">
          <h1 className="text-4xl font-black tracking-tight mb-1.5">
            <span className="text-amber-500">BIRYANI</span>
            <span className="text-gray-900">BOX</span>
          </h1>
          <p className="text-gray-500 text-sm font-medium">
            {mfaStage === 'verify'
              ? 'Two-step verification'
              : mfaStage === 'setup'
                ? 'Set up two-step verification'
                : (mode === 'signin'
                  ? 'Welcome back!'
                  : suStep === 'otp'
                    ? 'Verify your email'
                    : 'Create your account')}
          </p>
        </div>

        {/* Main White Card */}
        <div className="bg-white border border-gray-200 rounded-3xl shadow-sm p-7">
          {/* Sign In / Create Account switch */}
          {!mfaStage && (
          <div className="grid grid-cols-2 gap-1 bg-gray-100 rounded-2xl p-1 mb-5" role="tablist" aria-label="Account access">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signin'}
              onClick={() => switchMode('signin')}
              className={`py-2.5 rounded-xl text-xs font-extrabold uppercase tracking-wider transition-all ${mode === 'signin' ? 'bg-white text-amber-600 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
            >
              Sign In
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signup'}
              onClick={() => switchMode('signup')}
              className={`py-2.5 rounded-xl text-xs font-extrabold uppercase tracking-wider transition-all ${mode === 'signup' ? 'bg-white text-amber-600 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
            >
              Create Account
            </button>
          </div>
          )}

          {/* Alerts */}
          {error && (
            <div className="mb-5 p-3.5 bg-red-50 border border-red-200 rounded-2xl text-red-600 text-xs font-semibold">
              {error}
            </div>
          )}
          {msg && (
            <div className="mb-5 p-3.5 bg-green-50 border border-green-200 rounded-2xl text-green-700 text-xs font-semibold">
              {msg}
            </div>
          )}

          {mfaStage === 'verify' ? (
          /* ── TWO-STEP VERIFY FORM ── */
          <form onSubmit={handleMfaVerify} className="space-y-4">
            <div className="flex flex-col items-center text-center gap-2">
              <div className="w-14 h-14 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600">
                <ShieldCheck size={26} />
              </div>
              <h2 className="text-lg font-black tracking-tight text-gray-900">Enter your authenticator code</h2>
              <p className="text-xs text-gray-500 font-medium leading-relaxed">
                Open your authenticator app (Google Authenticator, Authy, Microsoft Authenticator…) and enter the 6-digit code for Biryani Box.
              </p>
            </div>

            <div>
              <label htmlFor="mfa-code" className="text-[11px] font-bold uppercase tracking-wider text-gray-500 mb-1.5 block text-center">
                6-digit code
              </label>
              <input
                id="mfa-code"
                name="code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={mfaCode}
                onChange={(e) => setMfaCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="••••••"
                autoFocus
                className="w-full bg-gray-50 border border-gray-200 rounded-2xl px-4 py-3.5 text-2xl font-black tracking-[0.45em] text-center text-gray-900 placeholder-gray-300 focus:bg-white focus:outline-none focus:border-amber-500 transition-all"
              />
            </div>

            <button
              type="submit"
              disabled={mfaBusy || mfaCode.length !== 6}
              className="w-full py-4 bg-amber-500 hover:bg-amber-600 text-white font-extrabold uppercase tracking-wider text-xs rounded-2xl transition-all flex items-center justify-center gap-2 disabled:opacity-50 mt-2 shadow-sm"
            >
              {mfaBusy ? <Loader size={16} className="animate-spin" /> : <ShieldCheck size={16} />}
              {mfaBusy ? 'Verifying…' : 'Verify & Sign In'}
            </button>

            <button
              type="button"
              onClick={backToSignIn}
              className="w-full text-center text-[11px] text-gray-500 hover:text-amber-600 font-bold uppercase tracking-wider transition-colors pt-1 flex items-center justify-center gap-1.5"
            >
              <ArrowLeft size={13} /> Use another account
            </button>
          </form>
          ) : mfaStage === 'setup' ? (
          /* ── FORCED TWO-STEP SETUP ── */
          <div className="space-y-4">
            <div className="flex flex-col items-center text-center gap-2">
              <div className="w-14 h-14 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600">
                <Smartphone size={26} />
              </div>
              <h2 className="text-lg font-black tracking-tight text-gray-900">Set up two-step verification</h2>
              <p className="text-xs text-gray-500 font-medium leading-relaxed">
                Your role requires an authenticator app. Scan the QR code with your app (Google Authenticator, Authy, Microsoft Authenticator…), then enter the 6-digit code it shows.
              </p>
            </div>

            {setupLoading ? (
              <div className="flex flex-col items-center gap-2 py-8 text-gray-500 text-xs font-semibold">
                <Loader size={22} className="animate-spin text-amber-500" />
                Preparing your QR code…
              </div>
            ) : setupData?.factor_id ? (
              <>
                {setupData.qr_code && (
                  <div className="flex justify-center">
                    <img
                      src={setupData.qr_code}
                      alt="Authenticator QR code"
                      className="w-48 h-48 rounded-2xl border border-gray-200 bg-white p-2"
                    />
                  </div>
                )}

                {setupData.secret && (
                  <div className="bg-gray-50 border border-gray-200 rounded-2xl p-3">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 mb-1">
                      Can't scan? Enter this key manually
                    </p>
                    <div className="flex items-center justify-between gap-2">
                      <code className="text-xs font-bold text-gray-900 break-all">{setupData.secret}</code>
                      <button
                        type="button"
                        onClick={copySetupSecret}
                        aria-label="Copy setup key"
                        className="shrink-0 p-2 rounded-xl border border-gray-200 bg-white text-gray-600 hover:text-amber-600"
                      >
                        {secretCopied ? <Check size={14} /> : <Copy size={14} />}
                      </button>
                    </div>
                  </div>
                )}

                <form onSubmit={handleSetupVerify} className="space-y-4">
                  <div>
                    <label htmlFor="setup-code" className="text-[11px] font-bold uppercase tracking-wider text-gray-500 mb-1.5 block text-center">
                      Code from your app
                    </label>
                    <input
                      id="setup-code"
                      name="code"
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={6}
                      value={setupCode}
                      onChange={(e) => setSetupCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="••••••"
                      className="w-full bg-gray-50 border border-gray-200 rounded-2xl px-4 py-3.5 text-2xl font-black tracking-[0.45em] text-center text-gray-900 placeholder-gray-300 focus:bg-white focus:outline-none focus:border-amber-500 transition-all"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={setupBusy || setupCode.length !== 6}
                    className="w-full py-4 bg-amber-500 hover:bg-amber-600 text-white font-extrabold uppercase tracking-wider text-xs rounded-2xl transition-all flex items-center justify-center gap-2 disabled:opacity-50 shadow-sm"
                  >
                    {setupBusy ? <Loader size={16} className="animate-spin" /> : <ShieldCheck size={16} />}
                    {setupBusy ? 'Verifying…' : 'Verify & Continue'}
                  </button>
                </form>
              </>
            ) : (
              <button
                type="button"
                onClick={() => beginMfaSetup(setupToken)}
                className="w-full py-3.5 bg-amber-50 border border-amber-300 text-amber-700 font-bold text-xs uppercase tracking-wider rounded-2xl hover:bg-amber-100 transition-all"
              >
                Try Again
              </button>
            )}

            <button
              type="button"
              onClick={backToSignIn}
              className="w-full text-center text-[11px] text-gray-500 hover:text-amber-600 font-bold uppercase tracking-wider transition-colors pt-1 flex items-center justify-center gap-1.5"
            >
              <ArrowLeft size={13} /> Use another account
            </button>
          </div>
          ) : mode === 'signin' ? (
          /* ── SIGN IN FORM ── */
          <form onSubmit={handleSignIn} className="space-y-4">
            {/* Google first — one click instead of typing a password */}
            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={googleBusy || loading}
              className="w-full py-3.5 bg-white hover:bg-gray-50 border border-gray-200 text-gray-700 font-bold text-xs uppercase tracking-wider rounded-2xl transition-all flex items-center justify-center gap-3 disabled:opacity-50 shadow-sm"
            >
              {googleBusy ? <Loader size={16} className="animate-spin" /> : <GoogleMark size={18} />}
              {googleBusy ? 'Opening Google…' : 'Continue with Google'}
            </button>

            <div className="flex items-center gap-3 py-1">
              <span className="h-px flex-1 bg-gray-200" />
              <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                or continue with email
              </span>
              <span className="h-px flex-1 bg-gray-200" />
            </div>

            <div>
              <label htmlFor="auth-email" className="text-[11px] font-bold uppercase tracking-wider text-gray-500 mb-1.5 block">
                Email
              </label>
              <div className="relative">
                <Mail size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  id="auth-email"
                  name="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Enter your email"
                  autoComplete="email"
                  className="w-full bg-gray-50 border border-gray-200 rounded-2xl pl-11 pr-4 py-3.5 text-sm text-gray-900 placeholder-gray-400 focus:bg-white focus:outline-none focus:border-amber-500 transition-all"
                />
              </div>
            </div>

            <div>
              <label htmlFor="auth-password" className="text-[11px] font-bold uppercase tracking-wider text-gray-500 mb-1.5 block">
                Password
              </label>
              <div className="relative">
                <Lock size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  id="auth-password"
                  name="password"
                  type={showPass ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  autoComplete="current-password"
                  className="w-full bg-gray-50 border border-gray-200 rounded-2xl pl-11 pr-11 py-3.5 text-sm text-gray-900 placeholder-gray-400 focus:bg-white focus:outline-none focus:border-amber-500 transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowPass((p) => !p)}
                  aria-label={showPass ? 'Hide password' : 'Show password'}
                  aria-pressed={showPass}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700"
                >
                  {showPass ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-4 bg-amber-500 hover:bg-amber-600 text-white font-extrabold uppercase tracking-wider text-xs rounded-2xl transition-all flex items-center justify-center gap-2 disabled:opacity-50 mt-2 shadow-sm"
            >
              <LogIn size={16} />
              {loading ? 'Signing In…' : 'Sign In'}
            </button>

            <button
              type="button"
              onClick={() => {
                setShowFP((p) => !p);
                setError('');
                setMsg('');
              }}
              className="w-full text-center text-[11px] text-gray-500 hover:text-amber-600 font-bold uppercase tracking-wider transition-colors pt-1"
            >
              Forgot Password?
            </button>
          </form>
          ) : suStep === 'otp' ? (
          /* ── CREATE ACCOUNT — EMAIL OTP STEP ── */
          <form onSubmit={handleVerifySignupOtp} className="space-y-4">
            <div className="flex flex-col items-center text-center gap-2">
              <div className="w-14 h-14 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600">
                <ShieldCheck size={26} />
              </div>
              <h2 className="text-lg font-black tracking-tight text-gray-900">Verify your email</h2>
              <p className="text-xs text-gray-500 font-medium leading-relaxed">
                Enter the 6-digit code we sent to <strong className="text-gray-700">{suEmail.trim()}</strong> to finish creating your account.
              </p>
            </div>

            <div>
              <label htmlFor="su-otp" className="text-[11px] font-bold uppercase tracking-wider text-gray-500 mb-1.5 block text-center">
                Email OTP
              </label>
              <input
                id="su-otp"
                name="otp"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={suOtp}
                onChange={(e) => setSuOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="••••••"
                autoFocus
                className="w-full bg-gray-50 border border-gray-200 rounded-2xl px-4 py-3.5 text-2xl font-black tracking-[0.45em] text-center text-gray-900 placeholder-gray-300 focus:bg-white focus:outline-none focus:border-amber-500 transition-all"
              />
            </div>

            <button
              type="submit"
              disabled={suBusy || suOtp.length !== 6}
              className="w-full py-4 bg-amber-500 hover:bg-amber-600 text-white font-extrabold uppercase tracking-wider text-xs rounded-2xl transition-all flex items-center justify-center gap-2 disabled:opacity-50 mt-2 shadow-sm"
            >
              {suBusy ? <Loader size={16} className="animate-spin" /> : <ShieldCheck size={16} />}
              {suBusy ? 'Verifying…' : 'Verify & Create Account'}
            </button>

            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                onClick={backToSignupForm}
                className="text-[11px] text-gray-500 hover:text-amber-600 font-bold uppercase tracking-wider transition-colors flex items-center gap-1.5"
              >
                <ArrowLeft size={13} /> Edit details
              </button>
              <button
                type="button"
                onClick={handleResendSignupOtp}
                disabled={suBusy}
                className="text-[11px] text-amber-600 hover:text-amber-700 font-bold uppercase tracking-wider transition-colors disabled:opacity-50"
              >
                Resend OTP
              </button>
            </div>
          </form>
          ) : (
          /* ── CREATE ACCOUNT FORM ── */
          <form onSubmit={handleCreateAccount} className="space-y-4">
            <div>
              <label htmlFor="su-name" className="text-[11px] font-bold uppercase tracking-wider text-gray-500 mb-1.5 block">
                Name
              </label>
              <div className="relative">
                <User size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  id="su-name"
                  name="name"
                  type="text"
                  value={suName}
                  onChange={(e) => setSuName(e.target.value)}
                  placeholder="Enter your full name"
                  autoComplete="name"
                  className="w-full bg-gray-50 border border-gray-200 rounded-2xl pl-11 pr-4 py-3.5 text-sm text-gray-900 placeholder-gray-400 focus:bg-white focus:outline-none focus:border-amber-500 transition-all"
                />
              </div>
            </div>

            <div>
              <label htmlFor="su-email" className="text-[11px] font-bold uppercase tracking-wider text-gray-500 mb-1.5 block">
                Email ID
              </label>
              <div className="relative">
                <Mail size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  id="su-email"
                  name="email"
                  type="email"
                  value={suEmail}
                  onChange={(e) => setSuEmail(e.target.value)}
                  placeholder="Enter your email"
                  autoComplete="email"
                  className="w-full bg-gray-50 border border-gray-200 rounded-2xl pl-11 pr-4 py-3.5 text-sm text-gray-900 placeholder-gray-400 focus:bg-white focus:outline-none focus:border-amber-500 transition-all"
                />
              </div>
            </div>

            <div>
              <label htmlFor="su-password" className="text-[11px] font-bold uppercase tracking-wider text-gray-500 mb-1.5 block">
                Password
              </label>
              <div className="relative">
                <Lock size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  id="su-password"
                  name="password"
                  type={suShowPass ? 'text' : 'password'}
                  value={suPassword}
                  onChange={(e) => setSuPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  autoComplete="new-password"
                  className="w-full bg-gray-50 border border-gray-200 rounded-2xl pl-11 pr-11 py-3.5 text-sm text-gray-900 placeholder-gray-400 focus:bg-white focus:outline-none focus:border-amber-500 transition-all"
                />
                <button
                  type="button"
                  onClick={() => setSuShowPass((p) => !p)}
                  aria-label={suShowPass ? 'Hide password' : 'Show password'}
                  aria-pressed={suShowPass}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700"
                >
                  {suShowPass ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <div>
              <label htmlFor="su-confirm" className="text-[11px] font-bold uppercase tracking-wider text-gray-500 mb-1.5 block">
                Confirm Password
              </label>
              <div className="relative">
                <Lock size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  id="su-confirm"
                  name="confirm_password"
                  type={suShowPass ? 'text' : 'password'}
                  value={suConfirm}
                  onChange={(e) => setSuConfirm(e.target.value)}
                  placeholder="Re-enter your password"
                  autoComplete="new-password"
                  className="w-full bg-gray-50 border border-gray-200 rounded-2xl pl-11 pr-4 py-3.5 text-sm text-gray-900 placeholder-gray-400 focus:bg-white focus:outline-none focus:border-amber-500 transition-all"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={suBusy}
              className="w-full py-4 bg-amber-500 hover:bg-amber-600 text-white font-extrabold uppercase tracking-wider text-xs rounded-2xl transition-all flex items-center justify-center gap-2 disabled:opacity-50 mt-2 shadow-sm"
            >
              {suBusy ? <Loader size={16} className="animate-spin" /> : <UserPlus size={16} />}
              {suBusy ? 'Sending OTP…' : 'Create Account'}
            </button>
            <p className="text-center text-[11px] text-gray-500 font-medium pt-1">
              We'll email you a 6-digit OTP to verify your email. After verification, your account details go to the owner for access approval.
            </p>
          </form>
          )}

          {/* ── FORGOT PASSWORD PANEL ── */}
          {showFP && mode === 'signin' && !mfaStage && (
            <div className="mt-5 bg-gray-50 border border-gray-200 rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-gray-700">
                  Reset Password
                </h3>
                <button
                  type="button"
                  onClick={() => setShowFP(false)}
                  aria-label="Close reset password"
                  className="text-gray-400 hover:text-gray-700 text-xs"
                >
                  ✕
                </button>
              </div>

              {fpStep === 'email' ? (
                <div className="space-y-3">
                  <input
                    id="fp-email"
                    name="email"
                    type="email"
                    value={fpEmail}
                    onChange={(e) => setFpEmail(e.target.value)}
                    placeholder="Enter your registered email"
                    aria-label="Registered email"
                    className="w-full bg-white border border-gray-200 rounded-xl px-4 py-3 text-sm text-gray-900 focus:outline-none focus:border-amber-500"
                  />
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleSendFpOTP}
                    className="w-full py-3 bg-amber-50 border border-amber-300 text-amber-700 font-bold text-xs uppercase tracking-wider rounded-xl hover:bg-amber-100 transition-all flex items-center justify-center gap-2"
                  >
                    {busy ? <Loader size={14} className="animate-spin" /> : <Mail size={14} />}
                    {busy ? 'Sending…' : 'Send OTP'}
                  </button>
                </div>
              ) : (
                <form onSubmit={handleResetFpPass} className="space-y-3">
                  <input
                    id="fp-otp"
                    name="otp"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={fpOtp}
                    onChange={(e) => setFpOtp(e.target.value.replace(/\D/g, ''))}
                    placeholder="6-digit OTP"
                    aria-label="6-digit OTP"
                    className="w-full bg-white border border-gray-200 rounded-xl px-4 py-3 text-sm text-center tracking-widest font-bold text-gray-900 focus:outline-none focus:border-amber-500"
                  />
                  <input
                    id="fp-new"
                    name="new_password"
                    type="password"
                    value={fpNew}
                    onChange={(e) => setFpNew(e.target.value)}
                    placeholder="New password (min 6 chars)"
                    aria-label="New password"
                    className="w-full bg-white border border-gray-200 rounded-xl px-4 py-3 text-sm text-gray-900 focus:outline-none focus:border-amber-500"
                  />
                  <input
                    id="fp-confirm"
                    name="confirm_password"
                    type="password"
                    value={fpConfirm}
                    onChange={(e) => setFpConfirm(e.target.value)}
                    placeholder="Confirm new password"
                    aria-label="Confirm new password"
                    className="w-full bg-white border border-gray-200 rounded-xl px-4 py-3 text-sm text-gray-900 focus:outline-none focus:border-amber-500"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full py-3 bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs uppercase tracking-wider rounded-xl transition-all"
                  >
                    {busy ? 'Updating…' : 'Reset Password'}
                  </button>
                </form>
              )}
            </div>
          )}

        </div>
        {/* Note: "Staff? Staff login here" section completely removed */}
      </motion.div>
    </div>
  );
};

export default Auth;