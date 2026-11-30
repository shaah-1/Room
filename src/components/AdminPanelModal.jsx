import React, { useEffect, useState } from 'react';
import { X, Trash2, UserPlus, Download, Upload, KeyRound } from 'lucide-react';
import { api } from '../api.js';
import { formatRelativeTime } from '../utils/cycle.js';

export function AdminPanelModal({
  onClose,
  admin,
  roommates,
  settings,
  onSnapshotUpdate,
}) {
  const [tab, setTab] = useState('roommates');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Roommate form
  const [newName, setNewName] = useState('');
  const [newRole, setNewRole] = useState('Roommate');
  const [newRent, setNewRent] = useState('');

  // Settings form
  const [roomTitle, setRoomTitle] = useState(settings.roomTitle);
  const [roomSubtitle, setRoomSubtitle] = useState(settings.roomSubtitle);
  const [mealPrice, setMealPrice] = useState(String(settings.mealPrice));
  const [rentPerPerson, setRentPerPerson] = useState(String(settings.rentPerPerson));
  const [dueDay, setDueDay] = useState(String(settings.dueDay));

  // Admins
  const [adminsList, setAdminsList] = useState([]);
  const [adminUser, setAdminUser] = useState('');
  const [adminDisplay, setAdminDisplay] = useState('');
  const [adminPass, setAdminPass] = useState('');

  // Password change
  const [currentPass, setCurrentPass] = useState('');
  const [nextPass, setNextPass] = useState('');

  // Audit logs
  const [logs, setLogs] = useState([]);

  // Legacy localStorage check
  const hasLegacyLocal = Boolean(window.localStorage.getItem('dorm-ledger-data-v3'));

  useEffect(() => {
    setError('');
    setNotice('');
    if (tab === 'admins') {
      api.getAdmins().then((res) => setAdminsList(res.admins)).catch((e) => setError(e.message));
    } else if (tab === 'activity') {
      api.getAudit().then((res) => setLogs(res.logs)).catch((e) => setError(e.message));
    }
  }, [tab]);

  const clearFeedback = () => {
    setError('');
    setNotice('');
  };

  const handleAddRoommate = async (e) => {
    e.preventDefault();
    clearFeedback();
    try {
      const snap = await api.addRoommate({
        name: newName,
        roleLabel: newRole,
        customRent: newRent === '' ? null : Number(newRent),
      });
      onSnapshotUpdate(snap);
      setNewName('');
      setNewRent('');
      setNotice('Roommate added.');
    } catch (err) {
      setError(err.message);
    }
  };

  const handleToggleActive = async (person) => {
    clearFeedback();
    try {
      const snap = await api.updateRoommate(person.id, { active: !person.active });
      onSnapshotUpdate(snap);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDeleteRoommate = async (person) => {
    clearFeedback();
    try {
      const snap = await api.deleteRoommate(person.id);
      onSnapshotUpdate(snap);
      setNotice(`Removed ${person.name}.`);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    clearFeedback();
    try {
      const snap = await api.updateSettings({
        roomTitle,
        roomSubtitle,
        mealPrice: Number(mealPrice),
        rentPerPerson: Number(rentPerPerson),
        dueDay: Number(dueDay),
      });
      onSnapshotUpdate(snap);
      setNotice('Settings saved.');
    } catch (err) {
      setError(err.message);
    }
  };

  const handleAddAdmin = async (e) => {
    e.preventDefault();
    clearFeedback();
    try {
      const res = await api.addAdmin({
        username: adminUser,
        displayName: adminDisplay,
        password: adminPass,
      });
      setAdminsList(res.admins);
      setAdminUser('');
      setAdminDisplay('');
      setAdminPass('');
      setNotice('Admin added.');
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDeleteAdmin = async (target) => {
    clearFeedback();
    try {
      const res = await api.deleteAdmin(target.id);
      setAdminsList(res.admins);
      setNotice(`Removed admin ${target.displayName}.`);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    clearFeedback();
    try {
      await api.changePassword(currentPass, nextPass);
      const snap = await api.getLedger();
      onSnapshotUpdate(snap);
      setCurrentPass('');
      setNextPass('');
      setNotice('Passcode updated.');
    } catch (err) {
      setError(err.message);
    }
  };

  const handleExportBackup = async () => {
    clearFeedback();
    try {
      const snap = await api.getLedger();
      const blob = new Blob(
        [JSON.stringify({ exportedAt: new Date().toISOString(), ...snap }, null, 2)],
        { type: 'application/json' }
      );
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'room-ledger-backup.json';
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleImportLegacy = async () => {
    clearFeedback();
    try {
      const raw = window.localStorage.getItem('dorm-ledger-data-v3');
      if (!raw) return;
      const parsed = JSON.parse(raw);
      const res = await api.importLegacy(parsed);
      onSnapshotUpdate(res.snapshot);
      setNotice(`Imported ${res.importedDays} days and ${res.importedSettlements} settlement records.`);
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal wide" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="modal-header">
          <h2 className="modal-title">Manage Room &amp; Admins</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="tabs">
          {[
            ['roommates', 'Roommates'],
            ['admins', 'Admins'],
            ['settings', 'Rates & Cycle'],
            ['security', 'Security & Data'],
            ['activity', 'Activity Log'],
          ].map(([key, label]) => (
            <button
              key={key}
              type="button"
              className={`tab-btn ${tab === key ? 'active' : ''}`}
              onClick={() => setTab(key)}
            >
              {label}
            </button>
          ))}
        </div>

        {error && <div className="error-box">{error}</div>}
        {notice && <div className="success-box">{notice}</div>}

        {tab === 'roommates' && (
          <div>
            <div className="list-stack">
              {roommates.map((r) => (
                <div className="list-row" key={r.id}>
                  <div>
                    <strong style={{ fontSize: 14 }}>{r.name}</strong>
                    <span className="mono" style={{ fontSize: 11, color: 'var(--ink-muted)', marginLeft: 8 }}>
                      {r.roleLabel} · {r.customRent != null ? `Custom rent ₹${r.customRent}` : `Default rent ₹${settings.rentPerPerson}`}
                    </span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => handleToggleActive(r)}
                    >
                      {r.active ? 'Active' : 'Paused'}
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger-ghost btn-sm"
                      onClick={() => handleDeleteRoommate(r)}
                      aria-label={`Remove ${r.name}`}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <form onSubmit={handleAddRoommate}>
              <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 10 }}>Add Roommate</div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <input
                  type="text"
                  className="input"
                  style={{ flex: '1 1 140px' }}
                  placeholder="Name"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  required
                />
                <input
                  type="text"
                  className="input"
                  style={{ flex: '1 1 110px' }}
                  placeholder="Label (e.g. Roommate)"
                  value={newRole}
                  onChange={(e) => setNewRole(e.target.value)}
                />
                <input
                  type="number"
                  className="input mono"
                  style={{ width: 130 }}
                  placeholder="Custom rent (opt.)"
                  value={newRent}
                  onChange={(e) => setNewRent(e.target.value)}
                />
                <button type="submit" className="btn btn-primary btn-sm">
                  <UserPlus size={14} />
                  Add
                </button>
              </div>
            </form>
          </div>
        )}

        {tab === 'admins' && (
          <div>
            <p style={{ margin: '0 0 12px', fontSize: 13, color: 'var(--ink-secondary)' }}>
              Only people listed here can sign in and edit meals, settlements, or room configuration.
            </p>
            <div className="list-stack">
              {adminsList.map((a) => (
                <div className="list-row" key={a.id}>
                  <div>
                    <strong style={{ fontSize: 14 }}>{a.displayName}</strong>
                    <span className="mono" style={{ fontSize: 11, color: 'var(--ink-muted)', marginLeft: 8 }}>
                      @{a.username} · {a.role}
                    </span>
                  </div>
                  {a.id !== admin.id ? (
                    <button
                      type="button"
                      className="btn btn-danger-ghost btn-sm"
                      onClick={() => handleDeleteAdmin(a)}
                      aria-label={`Remove admin ${a.displayName}`}
                    >
                      <Trash2 size={14} />
                    </button>
                  ) : (
                    <span className="mono" style={{ fontSize: 11, color: 'var(--paid)' }}>
                      You
                    </span>
                  )}
                </div>
              ))}
            </div>

            <form onSubmit={handleAddAdmin}>
              <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 10 }}>Grant Admin Access</div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <input
                  type="text"
                  className="input"
                  style={{ flex: '1 1 130px' }}
                  placeholder="Username (e.g. adwaid)"
                  value={adminUser}
                  onChange={(e) => setAdminUser(e.target.value)}
                  required
                />
                <input
                  type="text"
                  className="input"
                  style={{ flex: '1 1 130px' }}
                  placeholder="Display name"
                  value={adminDisplay}
                  onChange={(e) => setAdminDisplay(e.target.value)}
                  required
                />
                <input
                  type="password"
                  className="input"
                  style={{ flex: '1 1 130px' }}
                  placeholder="Passcode (min 6 chars)"
                  value={adminPass}
                  onChange={(e) => setAdminPass(e.target.value)}
                  required
                />
                <button type="submit" className="btn btn-primary btn-sm">
                  Add Admin
                </button>
              </div>
            </form>
          </div>
        )}

        {tab === 'settings' && (
          <form onSubmit={handleSaveSettings}>
            <div className="field">
              <label>Room Ledger Title</label>
              <input
                type="text"
                className="input"
                value={roomTitle}
                onChange={(e) => setRoomTitle(e.target.value)}
              />
            </div>
            <div className="field">
              <label>Subtitle</label>
              <input
                type="text"
                className="input"
                value={roomSubtitle}
                onChange={(e) => setRoomSubtitle(e.target.value)}
              />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12 }}>
              <div className="field">
                <label>Meal Price (₹)</label>
                <input
                  type="number"
                  className="input mono"
                  value={mealPrice}
                  onChange={(e) => setMealPrice(e.target.value)}
                  min="0"
                />
              </div>
              <div className="field">
                <label>Default Rent (₹)</label>
                <input
                  type="number"
                  className="input mono"
                  value={rentPerPerson}
                  onChange={(e) => setRentPerPerson(e.target.value)}
                  min="0"
                />
              </div>
              <div className="field">
                <label>Cycle Due Day (1–28)</label>
                <input
                  type="number"
                  className="input mono"
                  value={dueDay}
                  onChange={(e) => setDueDay(e.target.value)}
                  min="1"
                  max="28"
                />
              </div>
            </div>
            <button type="submit" className="btn btn-primary">
              Save Settings
            </button>
          </form>
        )}

        {tab === 'security' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
            <form onSubmit={handleChangePassword}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600, fontSize: 13, marginBottom: 10 }}>
                <KeyRound size={14} />
                Change Your Passcode (@{admin.username})
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <input
                  type="password"
                  className="input"
                  style={{ flex: '1 1 150px' }}
                  placeholder="Current passcode"
                  value={currentPass}
                  onChange={(e) => setCurrentPass(e.target.value)}
                  required
                />
                <input
                  type="password"
                  className="input"
                  style={{ flex: '1 1 150px' }}
                  placeholder="New passcode (min 6)"
                  value={nextPass}
                  onChange={(e) => setNextPass(e.target.value)}
                  required
                />
                <button type="submit" className="btn btn-primary btn-sm">
                  Update Passcode
                </button>
              </div>
            </form>

            <div style={{ borderTop: '1px solid var(--border)', paddingTop: 16 }}>
              <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 8 }}>Database Backup &amp; Migration</div>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <button type="button" className="btn btn-ghost btn-sm" onClick={handleExportBackup}>
                  <Download size={14} />
                  Download JSON Backup
                </button>
                {hasLegacyLocal && (
                  <button type="button" className="btn btn-ghost btn-sm" onClick={handleImportLegacy}>
                    <Upload size={14} />
                    Import Old Browser Data
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {tab === 'activity' && (
          <div className="list-stack" style={{ marginBottom: 0 }}>
            {logs.length === 0 ? (
              <div className="mono" style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                No recorded edits yet.
              </div>
            ) : (
              logs.map((item) => (
                <div className="list-row" key={item.id}>
                  <div>
                    <strong style={{ fontSize: 13 }}>{item.actor}</strong>{' '}
                    <span style={{ fontSize: 13, color: 'var(--ink-secondary)' }}>{item.action}</span>
                    {item.details && (
                      <div className="mono" style={{ fontSize: 11, color: 'var(--ink-muted)', marginTop: 2 }}>
                        {item.details}
                      </div>
                    )}
                  </div>
                  <span className="mono" style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                    {formatRelativeTime(item.createdAt)}
                  </span>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}
