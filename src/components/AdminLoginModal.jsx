import React, { useState } from 'react';
import { X, ShieldCheck } from 'lucide-react';

export function AdminLoginModal({ onClose, onLogin, showDefaultHint }) {
  const [username, setUsername] = useState('shahid');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await onLogin(username.trim(), password);
      onClose();
    } catch (err) {
      setError(err.message || 'Sign-in failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <ShieldCheck size={18} />
            <h2 className="modal-title">Admin Sign In</h2>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <p style={{ margin: '0 0 16px', fontSize: 13, color: 'var(--ink-secondary)', lineHeight: 1.5 }}>
          Only designated room admins can edit daily meals, mark settlements, or change room settings.
        </p>

        {showDefaultHint && (
          <div
            style={{
              background: 'var(--warn-bg)',
              border: '1px solid rgba(180, 83, 9, 0.2)',
              color: '#78350f',
              borderRadius: 10,
              padding: '10px 12px',
              fontSize: 12,
              marginBottom: 14,
              lineHeight: 1.45,
            }}
          >
            First-time default admin: <span className="mono"><strong>shahid</strong></span> · passcode{' '}
            <span className="mono"><strong>room1234</strong></span>. Please update it in Manage → Security after signing in.
          </div>
        )}

        {error && <div className="error-box">{error}</div>}

        <form onSubmit={handleSubmit}>
          <div className="field">
            <label htmlFor="admin-user">Admin Username</label>
            <input
              id="admin-user"
              type="text"
              className="input"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="e.g. shahid"
              autoFocus
              required
            />
          </div>

          <div className="field">
            <label htmlFor="admin-pass">Passcode</label>
            <input
              id="admin-pass"
              type="password"
              className="input"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter admin passcode"
              required
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 18 }}>
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={loading}>
              {loading ? 'Signing in…' : 'Sign In'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
