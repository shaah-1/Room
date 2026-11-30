import React, { memo, useEffect, useMemo, useState } from 'react';
import { Phone, ShieldCheck, User, KeyRound, LogOut } from 'lucide-react';
import { api } from '../api.js';
import { Pagination } from './Pagination.jsx';
import {
  cycleKeyFromStart,
  cycleLabel,
  cycleStartForDate,
  formatCurrency,
} from '../utils/cycle.js';

const MEAL_DAYS_PER_PAGE = 5;
const CYCLES_PER_PAGE = 4;

export const ProfileSection = memo(function ProfileSection({
  user,
  snapshot,
  settings,
  rows,
  cycleStartStr,
  cycleEndStr,
  cycleLabelText,
  onLogout,
  onJumpToCycle,
  onJumpToDate,
}) {
  const activeRoommates = useMemo(
    () => (snapshot?.roommates || []).filter((r) => r.active),
    [snapshot?.roommates]
  );

  const storageKey = `room-ledger-linked-rm-${user?.userId || 'anon'}`;

  const [linkedId, setLinkedId] = useState(() => {
    const saved = window.localStorage.getItem(storageKey);
    if (saved) return Number(saved);
    return null;
  });

  const matchedRoommate = useMemo(() => {
    if (linkedId) {
      const found = activeRoommates.find((r) => r.id === linkedId);
      if (found) return found;
    }
    const uname = (user?.displayName || '').trim().toLowerCase();
    const byExact = activeRoommates.find((r) => r.name.toLowerCase() === uname);
    if (byExact) return byExact;
    const byPartial = activeRoommates.find(
      (r) => uname && (r.name.toLowerCase().includes(uname) || uname.includes(r.name.toLowerCase()))
    );
    return byPartial || activeRoommates[0] || null;
  }, [linkedId, activeRoommates, user?.displayName]);

  const handleSelectRoommate = (idStr) => {
    const id = Number(idStr);
    setLinkedId(id);
    window.localStorage.setItem(storageKey, String(id));
  };

  const myRow = useMemo(() => {
    if (!matchedRoommate) return null;
    return rows.find((r) => r.person.id === matchedRoommate.id) || null;
  }, [rows, matchedRoommate]);

  // Personal meal days in selected cycle
  const [mealDaysPage, setMealDaysPage] = useState(1);
  const myMealDays = useMemo(() => {
    if (!matchedRoommate || !snapshot?.meals) return [];
    const list = [];
    for (const [dateStr, dayEntries] of Object.entries(snapshot.meals)) {
      if (dateStr < cycleStartStr || dateStr > cycleEndStr) continue;
      const slots = dayEntries[matchedRoommate.id];
      if (!slots) continue;
      const labels = [
        slots.m ? 'Morning' : null,
        slots.a ? 'Afternoon' : null,
        slots.n ? 'Night' : null,
      ].filter(Boolean);
      if (labels.length === 0) continue;
      list.push({
        dateStr,
        labels,
        cost: labels.length * settings.mealPrice,
      });
    }
    list.sort((a, b) => (a.dateStr < b.dateStr ? 1 : -1));
    return list;
  }, [matchedRoommate, snapshot?.meals, cycleStartStr, cycleEndStr, settings.mealPrice]);

  useEffect(() => {
    setMealDaysPage(1);
  }, [matchedRoommate?.id, cycleStartStr]);

  const totalMealDayPages = Math.max(1, Math.ceil(myMealDays.length / MEAL_DAYS_PER_PAGE));
  const safeMealDayPage = Math.min(mealDaysPage, totalMealDayPages);
  const pagedMealDays = myMealDays.slice(
    (safeMealDayPage - 1) * MEAL_DAYS_PER_PAGE,
    safeMealDayPage * MEAL_DAYS_PER_PAGE
  );

  // Personal history across all recorded billing cycles
  const [cyclesPage, setCyclesPage] = useState(1);
  const cycleHistory = useMemo(() => {
    if (!matchedRoommate || !snapshot) return [];
    const cycleMap = new Map();

    const ensureCycle = (cKey) => {
      if (!cycleMap.has(cKey)) {
        const [yStr, mStr] = cKey.split('-');
        const start = new Date(Number(yStr), Number(mStr) - 1, settings.dueDay);
        cycleMap.set(cKey, {
          cycleKey: cKey,
          label: cycleLabel(start, settings.dueDay),
          start,
          mealsCount: 0,
          foodCost: 0,
          billsShare: 0,
          paidUpfront: 0,
          rent:
            matchedRoommate.customRent != null
              ? matchedRoommate.customRent
              : settings.rentPerPerson,
          paid: Boolean(snapshot.settlements?.[cKey]?.[matchedRoommate.id]?.paid),
        });
      }
      return cycleMap.get(cKey);
    };

    // Include current cycle always
    const curStart = cycleStartForDate(new Date(), settings.dueDay);
    ensureCycle(cycleKeyFromStart(curStart));

    for (const [dateStr, dayEntries] of Object.entries(snapshot.meals || {})) {
      const slots = dayEntries[matchedRoommate.id];
      if (!slots) continue;
      const cnt = (slots.m ? 1 : 0) + (slots.a ? 1 : 0) + (slots.n ? 1 : 0);
      if (cnt === 0) continue;
      const d = new Date(`${dateStr}T00:00:00`);
      const cKey = cycleKeyFromStart(cycleStartForDate(d, settings.dueDay));
      const entry = ensureCycle(cKey);
      entry.mealsCount += cnt;
      entry.foodCost += cnt * settings.mealPrice;
    }

    const activeIds = activeRoommates.map((r) => r.id);
    for (const exp of snapshot.extraExpenses || []) {
      const entry = ensureCycle(exp.cycleKey);
      const targets =
        Array.isArray(exp.splitAmong) && exp.splitAmong.length > 0
          ? exp.splitAmong.filter((id) => activeIds.includes(id))
          : activeIds;
      const effectiveTargets = targets.length > 0 ? targets : activeIds;
      if (effectiveTargets.includes(matchedRoommate.id)) {
        entry.billsShare += Math.round(exp.amount / (effectiveTargets.length || 1));
      }
      if (
        exp.paidBy &&
        exp.paidBy.trim().toLowerCase() === matchedRoommate.name.toLowerCase()
      ) {
        entry.paidUpfront += exp.amount;
      }
    }

    for (const cKey of Object.keys(snapshot.settlements || {})) {
      ensureCycle(cKey);
    }

    const result = Array.from(cycleMap.values()).map((c) => ({
      ...c,
      totalSpend: c.foodCost + c.rent + c.billsShare,
      netDue: c.foodCost + c.rent + c.billsShare - c.paidUpfront,
    }));
    result.sort((a, b) => (a.cycleKey < b.cycleKey ? 1 : -1));
    return result;
  }, [matchedRoommate, snapshot, settings, activeRoommates]);

  const totalCyclePages = Math.max(1, Math.ceil(cycleHistory.length / CYCLES_PER_PAGE));
  const safeCyclePage = Math.min(cyclesPage, totalCyclePages);
  const pagedCycles = cycleHistory.slice(
    (safeCyclePage - 1) * CYCLES_PER_PAGE,
    safeCyclePage * CYCLES_PER_PAGE
  );

  // Change own passcode state
  const [curPass, setCurPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [passMsg, setPassMsg] = useState('');
  const [passErr, setPassErr] = useState('');
  const [savingPass, setSavingPass] = useState(false);

  const handleChangePass = async (e) => {
    e.preventDefault();
    setPassErr('');
    setPassMsg('');
    setSavingPass(true);
    try {
      await api.changePassword(curPass, newPass);
      setCurPass('');
      setNewPass('');
      setPassMsg('Passcode updated.');
    } catch (err) {
      setPassErr(err.message || 'Could not update passcode.');
    } finally {
      setSavingPass(false);
    }
  };

  const initials = (user?.displayName || 'U').slice(0, 2).toUpperCase();

  return (
    <section className="section-block">
      <div className="section-head">
        <div className="section-title-group">
          <span className="section-num">ME</span>
          <h2 className="section-title">My Profile &amp; Expenses</h2>
        </div>
        <span className="section-sub">{cycleLabelText}</span>
      </div>

      {/* Account Card */}
      <div className="profile-header-card">
        <div className="profile-identity-row">
          <div className="person-identity">
            <div className="avatar-circle" style={{ width: 44, height: 44, fontSize: 15 }}>
              {initials}
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <strong style={{ fontSize: 17 }}>{user.displayName}</strong>
                <span className={`mode-pill ${user.isAdmin ? 'admin' : 'member'}`}>
                  {user.isAdmin ? <ShieldCheck size={11} /> : <User size={11} />}
                  {user.isAdmin ? 'Admin' : 'Member'}
                </span>
              </div>
              <div className="mono" style={{ fontSize: 12, color: 'var(--ink-secondary)', marginTop: 4, display: 'flex', alignItems: 'center', gap: 6 }}>
                <Phone size={12} />
                {user.phone || (user.username ? `@${user.username}` : 'Account')}
              </div>
            </div>
          </div>

          <button type="button" className="btn btn-ghost btn-sm" onClick={onLogout}>
            <LogOut size={13} />
            Sign Out
          </button>
        </div>

        {activeRoommates.length > 0 && (
          <div className="profile-link-row">
            <label htmlFor="profile-rm-select" className="mono" style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
              SHOWING EXPENSE RECORD FOR:
            </label>
            <select
              id="profile-rm-select"
              className="input"
              style={{ padding: '6px 10px', fontSize: 13 }}
              value={matchedRoommate?.id || ''}
              onChange={(e) => handleSelectRoommate(e.target.value)}
            >
              {activeRoommates.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Personal Cycle KPIs */}
      {myRow && (
        <div className="kpi-grid" style={{ marginTop: 14 }}>
          <div className="kpi-cell">
            <span className="kpi-label">My Total Spend</span>
            <span className="kpi-value">{formatCurrency(myRow.grossSpend)}</span>
            <span className="kpi-meta">{cycleLabelText}</span>
          </div>
          <div className="kpi-cell">
            <span className="kpi-label">My Meals</span>
            <span className="kpi-value">{formatCurrency(myRow.foodCost)}</span>
            <span className="kpi-meta">
              {myRow.mealsCount} meals ({myRow.slotCounts.m}M · {myRow.slotCounts.a}A · {myRow.slotCounts.n}N)
            </span>
          </div>
          <div className="kpi-cell">
            <span className="kpi-label">Rent &amp; Bills</span>
            <span className="kpi-value">{formatCurrency(myRow.rent + myRow.sharedShare)}</span>
            <span className="kpi-meta">
              Rent {formatCurrency(myRow.rent)} + Bills {formatCurrency(myRow.sharedShare)}
            </span>
          </div>
          <div className="kpi-cell">
            <span className="kpi-label">My Net Balance</span>
            <span className={`kpi-value ${myRow.paid ? 'paid' : 'due'}`}>
              {formatCurrency(myRow.netDue)}
            </span>
            <span className="kpi-meta">
              {myRow.paid ? 'Settled ✓' : 'Payment due'}
              {myRow.paidUpfront > 0 ? ` · Credited −${formatCurrency(myRow.paidUpfront)}` : ''}
            </span>
          </div>
        </div>
      )}

      {/* Detailed Breakdown + Meal Days */}
      <div className="profile-two-col">
        {myRow && (
          <div className="card" style={{ padding: 18 }}>
            <div className="summary-head" style={{ marginBottom: 12 }}>
              <span className="summary-label">What all I spent on</span>
              <span className="mono" style={{ fontSize: 12, fontWeight: 600 }}>
                {formatCurrency(myRow.grossSpend)}
              </span>
            </div>
            <div className="breakdown-list" style={{ borderTop: 'none', paddingTop: 0 }}>
              {myRow.slotCounts.m > 0 && (
                <div className="breakdown-item">
                  <div className="breakdown-left">
                    <span className="breakdown-tag">Meals</span>
                    <span className="breakdown-name">Morning ({myRow.slotCounts.m}×)</span>
                  </div>
                  <span className="breakdown-right">
                    {formatCurrency(myRow.slotCounts.m * settings.mealPrice)}
                  </span>
                </div>
              )}
              {myRow.slotCounts.a > 0 && (
                <div className="breakdown-item">
                  <div className="breakdown-left">
                    <span className="breakdown-tag">Meals</span>
                    <span className="breakdown-name">Afternoon ({myRow.slotCounts.a}×)</span>
                  </div>
                  <span className="breakdown-right">
                    {formatCurrency(myRow.slotCounts.a * settings.mealPrice)}
                  </span>
                </div>
              )}
              {myRow.slotCounts.n > 0 && (
                <div className="breakdown-item">
                  <div className="breakdown-left">
                    <span className="breakdown-tag">Meals</span>
                    <span className="breakdown-name">Night ({myRow.slotCounts.n}×)</span>
                  </div>
                  <span className="breakdown-right">
                    {formatCurrency(myRow.slotCounts.n * settings.mealPrice)}
                  </span>
                </div>
              )}
              <div className="breakdown-item">
                <div className="breakdown-left">
                  <span className="breakdown-tag">Rent</span>
                  <span className="breakdown-name">Monthly room rent</span>
                </div>
                <span className="breakdown-right">{formatCurrency(myRow.rent)}</span>
              </div>
              {myRow.billItems.map((item) => (
                <div className="breakdown-item" key={item.id}>
                  <div className="breakdown-left">
                    <span className="breakdown-tag">{item.category}</span>
                    <span className="breakdown-name">{item.title}</span>
                    <span className="breakdown-sub">
                      {item.splitCount === 1 ? 'personal' : `1/${item.splitCount}`}
                    </span>
                  </div>
                  <span className="breakdown-right">{formatCurrency(item.share)}</span>
                </div>
              ))}
              {myRow.paidUpfrontItems.map((item) => (
                <div className="breakdown-item" key={`up-${item.id}`}>
                  <div className="breakdown-left">
                    <span className="breakdown-tag">Credit</span>
                    <span className="breakdown-name">Paid upfront for {item.title}</span>
                  </div>
                  <span className="breakdown-right breakdown-credit">
                    −{formatCurrency(item.amount)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="card" style={{ padding: 18 }}>
          <div className="summary-head" style={{ marginBottom: 12 }}>
            <span className="summary-label">My meal days this cycle</span>
            <span className="summary-label">{myMealDays.length} days</span>
          </div>
          {myMealDays.length === 0 ? (
            <div className="mono" style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
              No meals logged for {matchedRoommate?.name || 'you'} in this cycle yet.
            </div>
          ) : (
            <>
              <div className="logged-days-list">
                {pagedMealDays.map((d) => (
                  <button
                    key={d.dateStr}
                    type="button"
                    className="logged-day-row"
                    onClick={() => onJumpToDate(d.dateStr)}
                  >
                    <div>
                      <span className="mono" style={{ fontWeight: 600 }}>
                        {d.dateStr}
                      </span>
                      <span className="mono" style={{ fontSize: 11, color: 'var(--ink-muted)', marginLeft: 8 }}>
                        {d.labels.join(' · ')}
                      </span>
                    </div>
                    <span className="mono" style={{ fontWeight: 600 }}>
                      {formatCurrency(d.cost)}
                    </span>
                  </button>
                ))}
              </div>
              <Pagination
                page={safeMealDayPage}
                totalPages={totalMealDayPages}
                totalItems={myMealDays.length}
                label="days"
                onPageChange={setMealDaysPage}
              />
            </>
          )}
        </div>
      </div>

      {/* All-Cycles History */}
      <div className="card" style={{ padding: 18, marginTop: 14 }}>
        <div className="summary-head" style={{ marginBottom: 12 }}>
          <span className="summary-label">My cycle history</span>
          <span className="summary-label">{cycleHistory.length} cycles</span>
        </div>
        <div className="table-scroll">
          <table className="ledger-table">
            <thead>
              <tr>
                <th>Cycle</th>
                <th className="num">Meals</th>
                <th className="num">Food</th>
                <th className="num">Bills</th>
                <th className="num">Rent</th>
                <th className="num">Net Due</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {pagedCycles.map((c) => (
                <tr
                  key={c.cycleKey}
                  style={{ cursor: 'pointer' }}
                  onClick={() => onJumpToCycle(c.start)}
                >
                  <td className="person-cell">
                    <span className="mono" style={{ fontSize: 12, fontWeight: 600 }}>
                      {c.label}
                    </span>
                  </td>
                  <td className="num mono">{c.mealsCount}</td>
                  <td className="num mono">{formatCurrency(c.foodCost)}</td>
                  <td className="num mono">{formatCurrency(c.billsShare)}</td>
                  <td className="num mono">{formatCurrency(c.rent)}</td>
                  <td className="num mono" style={{ fontWeight: 600 }}>
                    {formatCurrency(c.netDue)}
                  </td>
                  <td>
                    <span
                      className="mono"
                      style={{
                        fontSize: 12,
                        fontWeight: 600,
                        color: c.paid ? 'var(--paid)' : 'var(--due)',
                      }}
                    >
                      {c.paid ? 'Paid' : 'Due'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pagination
          page={safeCyclePage}
          totalPages={totalCyclePages}
          totalItems={cycleHistory.length}
          label="cycles"
          onPageChange={setCyclesPage}
        />
      </div>

      {/* Personal Passcode Change */}
      <div className="card" style={{ padding: 18, marginTop: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600, fontSize: 13, marginBottom: 10 }}>
          <KeyRound size={14} />
          Update My Passcode
        </div>
        {passErr && <div className="error-box">{passErr}</div>}
        {passMsg && <div className="success-box">{passMsg}</div>}
        <form onSubmit={handleChangePass} className="extras-form-row">
          <input
            type="password"
            className="input"
            style={{ flex: '1 1 160px' }}
            placeholder="Current passcode"
            value={curPass}
            onChange={(e) => setCurPass(e.target.value)}
            required
          />
          <input
            type="password"
            className="input"
            style={{ flex: '1 1 160px' }}
            placeholder="New passcode (min 6)"
            minLength={6}
            value={newPass}
            onChange={(e) => setNewPass(e.target.value)}
            required
          />
          <button type="submit" className="btn btn-primary btn-sm" disabled={savingPass}>
            {savingPass ? 'Updating…' : 'Update Passcode'}
          </button>
        </form>
      </div>
    </section>
  );
});
