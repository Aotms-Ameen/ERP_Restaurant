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
  Loader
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
  const { login, commitLogin, loading } = useAuth();
  const navigate = useNavigate();

  // Sign In states
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);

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

  // ── SIGN IN HANDLER ──
  const handleSignIn = async (e) => {
    e.preventDefault();
    setError('');
    if (!email.trim()) return setError('Email is required');
    if (!password.trim()) return setError('Password is required');

    const result = await login(email.trim(), password);
    if (!result.success) {
      setError('Invalid credentials. Please check your email and password.');
      return;
    }

    commitLogin(result.user, result.token);
    redirectByRole(result.user?.role);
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
      if (!res?.token || !res?.user) throw new Error('Google sign-in did not return a session');
      commitLogin(res.user, res.token);
      redirectByRole(res.user?.role);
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
          <p className="text-gray-500 text-sm font-medium">Welcome back!</p>
        </div>

        {/* Main White Card */}
        <div className="bg-white border border-gray-200 rounded-3xl shadow-sm p-7">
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

          {/* ── SIGN IN FORM ── */}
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

          {/* ── FORGOT PASSWORD PANEL ── */}
          {showFP && (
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