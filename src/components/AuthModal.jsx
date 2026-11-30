import React, { useState } from 'react';
import { X, Phone, User, Lock, ShieldCheck } from 'lucide-react';

export function AuthModal({ onClose, onLogin, onRegister, showDefaultHint }) {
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
      onClose();
    } catch (err) {
      setError(err.message || 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal auth-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
            <div className="brand-icon" style={{ width: 26, height: 26, borderRadius: 7 }}>
              <ShieldCheck size={14} />
            </div>
            <div>
              <h2 className="modal-title" style={{ fontSize: 16 }}>
                {mode === 'login' ? 'Sign In' : 'Create Account'}
              </h2>
            </div>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="tabs" style={{ marginBottom: 16 }}>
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

        <p style={{ margin: '0 0 16px', fontSize: 13, color: 'var(--ink-secondary)', lineHeight: 1.5 }}>
          {mode === 'login'
            ? 'Sign in with your phone number (or admin ID) and passcode.'
            : 'Register with your name and phone number. Only room admins can edit expenses.'}
        </p>

        {mode === 'login' && showDefaultHint && (
          <div
            style={{
              background: 'var(--warn-bg)',
              border: '1px solid rgba(217, 119, 6, 0.25)',
              color: 'var(--warn)',
              borderRadius: 10,
              padding: '9px 12px',
              fontSize: 12,
              marginBottom: 14,
              lineHeight: 1.45,
            }}
          >
            Initial admin: <span className="mono"><strong>shahid</strong></span> · passcode{' '}
            <span className="mono"><strong>room1234</strong></span>
          </div>
        )}

        {error && <div className="error-box">{error}</div>}

        <form onSubmit={handleSubmit}>
          {mode === 'register' && (
            <div className="field">
              <label htmlFor="auth-name">Full Name</label>
              <div className="input-with-icon">
                <User size={14} className="input-icon" />
                <input
                  id="auth-name"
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
            <label htmlFor="auth-phone">
              {mode === 'login' ? 'Phone Number or Admin ID' : 'Phone Number'}
            </label>
            <div className="input-with-icon">
              <Phone size={14} className="input-icon" />
              <input
                id="auth-phone"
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
            <label htmlFor="auth-pass">Passcode</label>
            <div className="input-with-icon">
              <Lock size={14} className="input-icon" />
              <input
                id="auth-pass"
                type="password"
                className="input"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === 'register' ? 'Min 6 characters' : 'Enter passcode'}
                minLength={6}
                required
              />
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 20 }}>
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={loading}>
              {loading
                ? mode === 'login'
                  ? 'Signing in…'
                  : 'Creating…'
                : mode === 'login'
                ? 'Sign In'
                : 'Create Account'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
