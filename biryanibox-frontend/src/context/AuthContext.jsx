import React, { useState, useEffect } from 'react';
import { AuthContext } from './contexts';
import { authAPI } from '../services/api';

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem('bb_user');
      return saved ? JSON.parse(saved) : null;
    } catch { return null; }
  });
  const [loading,         setLoading]         = useState(false);
  const [error,           setError]           = useState(null);
  // authReady = true once the initial /me verification is done (or skipped)
  // ProtectedRoute waits for this before making redirect decisions
  const [authReady, setAuthReady] = useState(false);

  useEffect(() => {
    const token = localStorage.getItem('bb_token');
    if (!token) {
      setAuthReady(true);
      return;
    }
    authAPI.me()
      .then(res => {
        const u = normalizeUser(res.data);
        setUser(u);
        localStorage.setItem('bb_user', JSON.stringify(u));
      })
      .catch(() => {
        localStorage.removeItem('bb_token');
        localStorage.removeItem('bb_user');
        setUser(null);
      })
      .finally(() => {
        setAuthReady(true);
      });
  }, []);

  // Listen for global 401 signal from api.js interceptor
  // When any request gets 401, clear user state immediately
  useEffect(() => {
    const handle = () => {
      setUser(null);
      setAuthReady(true); // ensure ProtectedRoute can redirect
    };
    window.addEventListener('bb:unauthorized', handle);
    return () => window.removeEventListener('bb:unauthorized', handle);
  }, []);

  const normalizeUser = (data) => {
    const id = data._id || data.id;
    return {
      id,
      _id: id,
      name:          data.name,
      role:          data.role,
      email:         data.email,
      phone:         data.phone,
      avatar:        data.avatar_url || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(data.name || 'user')}`,
      avatar_url:    data.avatar_url,
      loyaltyPoints: data.loyalty_points || 0,
      loyalty_points:data.loyalty_points || 0,
      orderCount:    data.order_count    || 0,
      vehicleType:   data.vehicle_type,
      rating:        data.driver_rating,
      deliveries:    data.delivery_count || 0,
      is_active:     data.is_active,
      mfa_enabled:   !!data.mfa_enabled,
    };
  };

  const login = async (emailOrRole, password, rememberMe = false) => {
    setLoading(true);
    setError(null);
    try {
      const res = await authAPI.login({ email: emailOrRole, password, remember_me: !!rememberMe });
      // Two-step login: the password was right but the session is not issued yet.
      if (res.mfa_required) {
        return {
          success: true,
          mfaRequired: true,
          mfaToken: res.mfa_token,
          factorId: res.factor_id,
          challengeId: res.challenge_id,
        };
      }
      // Privileged role without an authenticator yet — must enroll first.
      if (res.mfa_setup_required) {
        return {
          success: true,
          mfaSetupRequired: true,
          setupToken: res.setup_token,
          message: res.message,
        };
      }
      const u = normalizeUser(res.user);
      // NOTE: We do NOT call authAPI.me() here. The login response already
      // contains full user data. A background me() call would race with the
      // role-mismatch check in Login.jsx and restore state after we clear it.
      // State is only committed after Login.jsx confirms the role is correct.
      return { success: true, user: u, token: res.token };
    } catch (err) {
      setError(err.message);
      return { success: false, error: err.message, code: err.code };
    } finally {
      setLoading(false);
    }
  };

  // Second step of the two-step login: exchanges the 6-digit authenticator
  // code (and the short-lived mfa_token from login) for a real session.
  const verifyMfa = async (mfaToken, code, rememberMe = false) => {
    setLoading(true);
    setError(null);
    try {
      const res = await authAPI.mfaVerify({ mfa_token: mfaToken, code, remember_me: !!rememberMe });
      const u = normalizeUser(res.user);
      return { success: true, user: u, token: res.token };
    } catch (err) {
      setError(err.message);
      return { success: false, error: err.message, code: err.code, data: err.data };
    } finally {
      setLoading(false);
    }
  };

  // Called by Login.jsx after role is confirmed correct
  const commitLogin = (user, token) => {
    localStorage.setItem('bb_token', token);
    localStorage.setItem('bb_user', JSON.stringify(user));
    setUser(user);
    window.dispatchEvent(new Event('bb:login'));
  };

  const register = async (name, email, phone, password) => {
    setLoading(true);
    setError(null);
    try {
      const res = await authAPI.register({ name, email, phone, password });
      const u = normalizeUser(res.user);
      localStorage.setItem('bb_token', res.token);
      localStorage.setItem('bb_user', JSON.stringify(u));
      setUser(u);
      authAPI.me().then(meRes => {
        const fullUser = normalizeUser(meRes.data);
        setUser(fullUser);
        localStorage.setItem('bb_user', JSON.stringify(fullUser));
      }).catch(() => {});
      return { success: true, user: u };
    } catch (err) {
      setError(err.message);
      return { success: false, error: err.message };
    } finally {
      setLoading(false);
    }
  };

  const logout = async () => {
    try { await authAPI.logout(); } catch (_) {}
    setUser(null);
    localStorage.removeItem('bb_token');
    localStorage.removeItem('bb_user');
    localStorage.removeItem('biryani_box_cart');
    localStorage.removeItem('biryani_box_table_carts');
  };

  // Update user fields in state + localStorage (called after profile save)
  const updateUser = (updates) => {
    setUser(prev => {
      if (!prev) return prev;
      const merged = { ...prev, ...updates };
      // Re-normalize avatar if avatar_url changed
      if (updates.avatar_url !== undefined) {
        merged.avatar = updates.avatar_url || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(merged.name || 'user')}`;
      }
      try { localStorage.setItem('bb_user', JSON.stringify(merged)); } catch {}
      return merged;
    });
  };

  return (
    <AuthContext.Provider value={{ user, loading, error, authReady, login, verifyMfa, commitLogin, register, logout, updateUser }}>
      {children}
    </AuthContext.Provider>
  );
};