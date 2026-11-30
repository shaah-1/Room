import React, { useState } from 'react';
import { Phone, User, Lock, Sun, Moon, ArrowRight } from 'lucide-react';

export function AuthGate({
  settings,
  theme,
  onToggleTheme,
  onLogin,
  onRegister,
  showDefaultHint,
}) {
  const [mode, setMode] = useState('login'); // 'login' | 'register'
  const [fullName, setFullName] = useState('');
  const [phoneOrId, setPhoneOrId] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const switchMode = (next) => {
    setMode(next);
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (mode === 'login') {
        await onLogin(phoneOrId.trim(), password);
      } else {
        await onRegister({
          fullName: fullName.trim(),
          phone: phoneOrId.trim(),
          password,
        });
      }
    } catch (err) {
      setError(err.message || 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-gate">
      <div className="auth-gate-top">
        <div className="brand-mark">
          <div className="brand-icon" aria-hidden="true">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d="M4 19V5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v14" />
              <path d="M9 21v-6h6v6" />
              <path d="M2 19h20" />
            </svg>
          </div>
          <span className="brand-name">{settings.roomTitle}</span>
        </div>

        <button
          type="button"
          className="icon-btn"
          onClick={onToggleTheme}
          aria-label="Toggle theme"
          title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
        >
          {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
        </button>
      </div>

      <div className="auth-gate-center">
        <div className="auth-card">
          <div className="auth-card-head">
            <span className="hero-eyebrow" style={{ marginBottom: 6 }}>
              {settings.roomSubtitle}
            </span>
            <h1 className="auth-title">
              {mode === 'login' ? 'Welcome back' : 'Join your room'}
            </h1>
            <p className="auth-subtitle">
              {mode === 'login'
                ? 'Sign in with your phone number to view daily meals, bills, and balances.'
                : 'Register with your name and phone number to access the room ledger.'}
            </p>
          </div>

          <div className="tabs" style={{ marginBottom: 18 }}>
            <button
              type="button"
              className={`tab-btn ${mode === 'login' ? 'active' : ''}`}
              style={{ flex: 1 }}
              onClick={() => switchMode('login')}
            >
              Sign In
            </button>
            <button
              type="button"
              className={`tab-btn ${mode === 'register' ? 'active' : ''}`}
              style={{ flex: 1 }}
              onClick={() => switchMode('register')}
            >
              Register
            </button>
          </div>

          {mode === 'login' && showDefaultHint && (
            <div className="notice-banner" style={{ marginBottom: 16, fontSize: 12, padding: '9px 12px' }}>
              <span>
                First-time admin: <span className="mono"><strong>shahid</strong></span> · passcode{' '}
                <span className="mono"><strong>room1234</strong></span>
              </span>
            </div>
          )}

          {error && <div className="error-box">{error}</div>}

          <form onSubmit={handleSubmit}>
            {mode === 'register' && (
              <div className="field">
                <label htmlFor="gate-name">Full Name</label>
                <div className="input-with-icon">
                  <User size={14} className="input-icon" />
                  <input
                    id="gate-name"
                    type="text"
                    className="input"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Adwaid"
                    autoFocus
                    required
                  />
                </div>
              </div>
            )}

            <div className="field">
              <label htmlFor="gate-phone">
                {mode === 'login' ? 'Phone Number or Admin ID' : 'Phone Number'}
              </label>
              <div className="input-with-icon">
                <Phone size={14} className="input-icon" />
                <input
                  id="gate-phone"
                  type={mode === 'register' ? 'tel' : 'text'}
                  inputMode={mode === 'register' ? 'tel' : 'text'}
                  className="input mono"
                  value={phoneOrId}
                  onChange={(e) => setPhoneOrId(e.target.value)}
                  placeholder={mode === 'login' ? 'e.g. 9876543210 or shahid' : 'e.g. 9876543210'}
                  autoFocus={mode === 'login'}
                  required
                />
              </div>
            </div>

            <div className="field">
              <label htmlFor="gate-pass">Passcode</label>
              <div className="input-with-icon">
                <Lock size={14} className="input-icon" />
                <input
                  id="gate-pass"
                  type="password"
                  className="input"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={mode === 'register' ? 'Create 6+ char passcode' : 'Enter passcode'}
                  minLength={6}
                  required
                />
              </div>
            </div>

            <button
              type="submit"
              className="btn btn-primary"
              style={{ width: '100%', padding: '11px 16px', marginTop: 6 }}
              disabled={loading}
            >
              {loading
                ? mode === 'login'
                  ? 'Signing in…'
                  : 'Creating account…'
                : mode === 'login'
                ? 'Continue to Ledger'
                : 'Register & Continue'}
              {!loading && <ArrowRight size={15} />}
            </button>
          </form>

          <p className="auth-footnote">
            Only designated room admins can edit expenses &amp; settlements.
          </p>
        </div>
      </div>
    </div>
  );
}
