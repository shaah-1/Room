import React, { memo, useEffect, useMemo, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Lock } from 'lucide-react';
import { Pagination } from './Pagination.jsx';
import { formatCurrency, formatLocalDate, formatRelativeTime, shiftDateStr } from '../utils/cycle.js';

const DAYS_PER_PAGE = 5;

export const DailyMeals = memo(function DailyMeals({
  roommates,
  mealsByDate,
  mealPrice,
  selectedDate,
  onChangeDate,
  cycleStartStr,
  cycleEndStr,
  isAdmin,
  onSaveDay,
}) {
  const activeRoommates = roommates.filter((r) => r.active);
  const savedForDate = mealsByDate[selectedDate] || null;

  const buildDraft = () => {
    const next = {};
    for (const r of activeRoommates) {
      const existing = savedForDate?.[r.id];
      next[r.id] = {
        m: Boolean(existing?.m),
        a: Boolean(existing?.a),
        n: Boolean(existing?.n),
      };
    }
    return next;
  };

  const [draft, setDraft] = useState(buildDraft);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const [daysPage, setDaysPage] = useState(1);

  useEffect(() => {
    setDraft(buildDraft());
    setDirty(false);
    setJustSaved(false);
  }, [selectedDate, mealsByDate, roommates]);

  const loggedDays = useMemo(() => {
    const list = [];
    for (const [dateStr, dayEntries] of Object.entries(mealsByDate)) {
      if (cycleStartStr && (dateStr < cycleStartStr || dateStr > cycleEndStr)) continue;
      let count = 0;
      let updatedBy = '';
      for (const r of activeRoommates) {
        const slots = dayEntries[r.id];
        if (!slots) continue;
        count += (slots.m ? 1 : 0) + (slots.a ? 1 : 0) + (slots.n ? 1 : 0);
        if (!updatedBy && slots.updatedBy) updatedBy = slots.updatedBy;
      }
      if (count > 0) {
        list.push({ dateStr, count, total: count * mealPrice, updatedBy });
      }
    }
    list.sort((a, b) => (a.dateStr < b.dateStr ? 1 : -1));
    return list;
  }, [mealsByDate, activeRoommates, mealPrice, cycleStartStr, cycleEndStr]);

  const totalDayPages = Math.max(1, Math.ceil(loggedDays.length / DAYS_PER_PAGE));
  const safeDaysPage = Math.min(daysPage, totalDayPages);
  const pagedDays = loggedDays.slice(
    (safeDaysPage - 1) * DAYS_PER_PAGE,
    safeDaysPage * DAYS_PER_PAGE
  );

  useEffect(() => {
    setDaysPage(1);
  }, [cycleStartStr, cycleEndStr]);

  const toggleSlot = (roommateId, slot) => {
    if (!isAdmin) return;
    setDraft((prev) => ({
      ...prev,
      [roommateId]: {
        ...(prev[roommateId] || { m: false, a: false, n: false }),
        [slot]: !prev[roommateId]?.[slot],
      },
    }));
    setDirty(true);
    setJustSaved(false);
  };

  const handleSave = async () => {
    if (!isAdmin || saving) return;
    setSaving(true);
    try {
      await onSaveDay(selectedDate, draft);
      setDirty(false);
      setJustSaved(true);
      setTimeout(() => setJustSaved(false), 2200);
    } finally {
      setSaving(false);
    }
  };

  let daySpend = 0;
  for (const r of activeRoommates) {
    const row = draft[r.id] || { m: false, a: false, n: false };
    const count = (row.m ? 1 : 0) + (row.a ? 1 : 0) + (row.n ? 1 : 0);
    daySpend += count * mealPrice;
  }

  let savedGrand = 0;
  let lastMeta = null;
  if (savedForDate) {
    for (const r of activeRoommates) {
      const row = savedForDate[r.id];
      if (!row) continue;
      savedGrand += ((row.m ? 1 : 0) + (row.a ? 1 : 0) + (row.n ? 1 : 0)) * mealPrice;
      if (row.updatedAt && (!lastMeta || row.updatedAt > lastMeta.updatedAt)) {
        lastMeta = { updatedBy: row.updatedBy, updatedAt: row.updatedAt };
      }
    }
  }

  return (
    <section className="section-block">
      <div className="section-head">
        <div className="section-title-group">
          <span className="section-num">01</span>
          <h2 className="section-title">Daily Meals</h2>
        </div>
        <span className="section-sub">{formatCurrency(mealPrice)} per slot</span>
      </div>

      <div className="toolbar-row">
        <div className="date-nav">
          <button
            type="button"
            className="icon-btn"
            onClick={() => onChangeDate(shiftDateStr(selectedDate, -1))}
            aria-label="Previous day"
          >
            <ChevronLeft size={15} />
          </button>
          <input
            type="date"
            className="date-input"
            value={selectedDate}
            onChange={(e) => e.target.value && onChangeDate(e.target.value)}
          />
          <button
            type="button"
            className="icon-btn"
            onClick={() => onChangeDate(shiftDateStr(selectedDate, 1))}
            aria-label="Next day"
          >
            <ChevronRight size={15} />
          </button>
          <button
            type="button"
            className="today-chip"
            onClick={() => onChangeDate(formatLocalDate(new Date()))}
          >
            Today
          </button>
        </div>

        <div className="spend-pill">
          Day total <strong>{formatCurrency(daySpend)}</strong>
        </div>
      </div>

      <div className="card">
        <div className="table-scroll">
          <table className="ledger-table">
            <thead>
              <tr>
                <th>Roommate</th>
                <th>Morning</th>
                <th>Afternoon</th>
                <th>Night</th>
                <th className="num">Total</th>
              </tr>
            </thead>
            <tbody>
              {activeRoommates.map((person) => {
                const slots = draft[person.id] || { m: false, a: false, n: false };
                const count = (slots.m ? 1 : 0) + (slots.a ? 1 : 0) + (slots.n ? 1 : 0);
                return (
                  <tr key={person.id}>
                    <td className="person-cell">
                      <span className="person-name">{person.name}</span>
                      <span className="person-role">{person.roleLabel}</span>
                    </td>
                    {(['m', 'a', 'n']).map((slotKey) => {
                      const active = Boolean(slots[slotKey]);
                      return (
                        <td key={slotKey}>
                          <button
                            type="button"
                            className={`meal-toggle ${active ? 'checked' : ''}`}
                            disabled={!isAdmin}
                            onClick={() => toggleSlot(person.id, slotKey)}
                            aria-pressed={active}
                            aria-label={`${person.name} ${slotKey === 'm' ? 'Morning' : slotKey === 'a' ? 'Afternoon' : 'Night'}`}
                          >
                            <Check size={14} strokeWidth={2.5} />
                          </button>
                        </td>
                      );
                    })}
                    <td className="num mono" style={{ fontWeight: 600 }}>
                      {formatCurrency(count * mealPrice)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div className="action-bar">
        <div className="action-left">
          {isAdmin ? (
            <>
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleSave}
                disabled={saving}
              >
                {saving ? 'Saving…' : 'Save Meals'}
              </button>
              {dirty && <span className="unsaved-tag">Unsaved changes</span>}
              {justSaved && !dirty && <span className="saved-tag">Saved ✓</span>}
            </>
          ) : (
            <span className="readonly-hint">
              <Lock size={12} />
              Read-only · Admin sign-in required to edit
            </span>
          )}
        </div>
      </div>

      <div className="summary-box">
        <div className="summary-head">
          <span className="summary-label">Saved for {selectedDate}</span>
          {lastMeta?.updatedBy && (
            <span className="summary-label" style={{ letterSpacing: '0.03em' }}>
              {lastMeta.updatedBy} · {formatRelativeTime(lastMeta.updatedAt)}
            </span>
          )}
        </div>

        {!savedForDate ? (
          <div className="mono" style={{ fontSize: 12, color: 'var(--ink-secondary)' }}>
            No meals recorded for this date yet.
          </div>
        ) : (
          <div className="summary-rows">
            {activeRoommates.map((person) => {
              const row = savedForDate[person.id] || { m: false, a: false, n: false };
              const labels = [
                row.m ? 'morning' : null,
                row.a ? 'afternoon' : null,
                row.n ? 'night' : null,
              ].filter(Boolean);
              const cost = labels.length * mealPrice;
              return (
                <div className="summary-row" key={person.id}>
                  <span className="summary-row-who">{person.name}</span>
                  <span className="summary-row-detail">
                    {labels.length > 0 ? labels.join(' · ') : 'none'} — {formatCurrency(cost)}
                  </span>
                </div>
              );
            })}
            <div className="summary-grand">
              <span>Day total</span>
              <span className="mono">{formatCurrency(savedGrand)}</span>
            </div>
          </div>
        )}
      </div>

      {loggedDays.length > 0 && (
        <div className="summary-box" style={{ background: 'var(--bg-elevated)' }}>
          <div className="summary-head">
            <span className="summary-label">Logged days in cycle</span>
            <span className="summary-label">{loggedDays.length} days</span>
          </div>
          <div className="logged-days-list">
            {pagedDays.map((day) => (
              <button
                key={day.dateStr}
                type="button"
                className={`logged-day-row ${day.dateStr === selectedDate ? 'active' : ''}`}
                onClick={() => onChangeDate(day.dateStr)}
              >
                <span className="mono" style={{ fontWeight: 600 }}>
                  {day.dateStr}
                </span>
                <span className="mono" style={{ color: 'var(--ink-secondary)', fontSize: 12 }}>
                  {day.count} meal{day.count === 1 ? '' : 's'} · {formatCurrency(day.total)}
                </span>
              </button>
            ))}
          </div>
          <Pagination
            page={safeDaysPage}
            totalPages={totalDayPages}
            totalItems={loggedDays.length}
            label="days"
            onPageChange={setDaysPage}
          />
        </div>
      )}
    </section>
  );
});
