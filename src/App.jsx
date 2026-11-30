import React, { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import { api, getCachedLedger, setCachedLedger } from './api.js';
import { TopBar, HeroCard } from './components/Header.jsx';
import { DailyMeals } from './components/DailyMeals.jsx';
import { CycleRentGrid } from './components/CycleRentGrid.jsx';
import { PersonSpending } from './components/PersonSpending.jsx';
import { SettlementTable } from './components/SettlementTable.jsx';
import {
  cycleDateBounds,
  cycleKeyFromStart,
  cycleLabel,
  cycleStartForDate,
  formatLocalDate,
} from './utils/cycle.js';

const AdminLoginModal = lazy(() =>
  import('./components/AdminLoginModal.jsx').then((m) => ({ default: m.AdminLoginModal }))
);
const AdminPanelModal = lazy(() =>
  import('./components/AdminPanelModal.jsx').then((m) => ({ default: m.AdminPanelModal }))
);

export default function App() {
  const [snapshot, setSnapshot] = useState(() => getCachedLedger());
  const [loading, setLoading] = useState(() => !getCachedLedger());
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');

  const [theme, setTheme] = useState(() => {
    const saved = window.localStorage.getItem('room-ledger-theme');
    if (saved === 'dark' || saved === 'light') return saved;
    return 'light';
  });

  const [selectedDate, setSelectedDate] = useState(() => formatLocalDate(new Date()));
  const [cycleOffset, setCycleOffset] = useState(0);

  const [showLogin, setShowLogin] = useState(false);
  const [showManage, setShowManage] = useState(false);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    window.localStorage.setItem('room-ledger-theme', theme);
  }, [theme]);

  useEffect(() => {
    api
      .getLedger()
      .then((data) => {
        setSnapshot(data);
        setLoading(false);
      })
      .catch((err) => {
        if (!getCachedLedger()) {
          setError(err.message || 'Unable to connect to ledger database.');
        }
        setLoading(false);
      });
  }, []);

  const settings = snapshot?.settings || {
    roomTitle: 'Our Room — Ledger',
    roomSubtitle: 'Dormitory Record',
    mealPrice: 40,
    rentPerPerson: 2200,
    dueDay: 10,
    defaultPinActive: false,
  };

  const viewCycleStart = useMemo(() => {
    const base = cycleStartForDate(new Date(), settings.dueDay);
    return new Date(base.getFullYear(), base.getMonth() + cycleOffset, settings.dueDay);
  }, [settings.dueDay, cycleOffset]);

  const cycleKey = useMemo(() => cycleKeyFromStart(viewCycleStart), [viewCycleStart]);
  const { startStr, endStr } = useMemo(
    () => cycleDateBounds(viewCycleStart, settings.dueDay),
    [viewCycleStart, settings.dueDay]
  );
  const cycleLabelText = useMemo(
    () => cycleLabel(viewCycleStart, settings.dueDay),
    [viewCycleStart, settings.dueDay]
  );

  const { rows, summary } = useMemo(() => {
    if (!snapshot) {
      return {
        rows: [],
        summary: {
          totalMeals: 0,
          totalFood: 0,
          totalShared: 0,
          totalRent: 0,
          totalGross: 0,
          totalUpfront: 0,
          totalNetDue: 0,
          collected: 0,
          outstanding: 0,
          paidCount: 0,
          activeCount: 0,
        },
      };
    }

    const activeRoommates = snapshot.roommates.filter((r) => r.active);
    const activeIds = activeRoommates.map((r) => r.id);
    const cycleExtras = snapshot.extraExpenses.filter((e) => e.cycleKey === cycleKey);

    const slotCountsByPerson = {};
    for (const r of activeRoommates) {
      slotCountsByPerson[r.id] = { m: 0, a: 0, n: 0 };
    }

    for (const [dateStr, dayEntries] of Object.entries(snapshot.meals)) {
      if (dateStr < startStr || dateStr > endStr) continue;
      for (const r of activeRoommates) {
        const slots = dayEntries[r.id];
        if (!slots) continue;
        if (slots.m) slotCountsByPerson[r.id].m += 1;
        if (slots.a) slotCountsByPerson[r.id].a += 1;
        if (slots.n) slotCountsByPerson[r.id].n += 1;
      }
    }

    const billItemsByPerson = {};
    const paidUpfrontByPerson = {};
    for (const r of activeRoommates) {
      billItemsByPerson[r.id] = [];
      paidUpfrontByPerson[r.id] = [];
    }

    let totalShared = 0;
    for (const exp of cycleExtras) {
      totalShared += exp.amount;
      const targets =
        Array.isArray(exp.splitAmong) && exp.splitAmong.length > 0
          ? exp.splitAmong.filter((id) => activeIds.includes(id))
          : activeIds;
      const effectiveTargets = targets.length > 0 ? targets : activeIds;
      const splitCount = effectiveTargets.length || 1;
      const perShare = Math.round(exp.amount / splitCount);

      for (const targetId of effectiveTargets) {
        billItemsByPerson[targetId]?.push({
          id: exp.id,
          title: exp.title,
          category: exp.category || 'Utilities',
          share: perShare,
          splitCount,
        });
      }

      if (exp.paidBy) {
        const payer = activeRoommates.find(
          (r) => r.name.toLowerCase() === exp.paidBy.trim().toLowerCase()
        );
        if (payer) {
          paidUpfrontByPerson[payer.id].push({
            id: exp.id,
            title: exp.title,
            amount: exp.amount,
          });
        }
      }
    }

    const cycleSettlements = snapshot.settlements[cycleKey] || {};
    let totalMeals = 0;
    let totalFood = 0;
    let totalRent = 0;
    let totalGross = 0;
    let totalUpfront = 0;
    let totalNetDue = 0;
    let collected = 0;
    let paidCount = 0;

    const computedRows = activeRoommates.map((person) => {
      const slotCounts = slotCountsByPerson[person.id];
      const mealsCount = slotCounts.m + slotCounts.a + slotCounts.n;
      const foodCost = mealsCount * settings.mealPrice;
      const rent = person.customRent != null ? person.customRent : settings.rentPerPerson;
      const billItems = billItemsByPerson[person.id] || [];
      const sharedShare = billItems.reduce((s, x) => s + x.share, 0);
      const grossSpend = foodCost + rent + sharedShare;

      const paidUpfrontItems = paidUpfrontByPerson[person.id] || [];
      const paidUpfront = paidUpfrontItems.reduce((s, x) => s + x.amount, 0);
      const netDue = grossSpend - paidUpfront;
      const paid = Boolean(cycleSettlements[person.id]?.paid);

      totalMeals += mealsCount;
      totalFood += foodCost;
      totalRent += rent;
      totalGross += grossSpend;
      totalUpfront += paidUpfront;
      totalNetDue += netDue;
      if (paid) {
        collected += netDue;
        paidCount += 1;
      }

      return {
        person,
        slotCounts,
        mealsCount,
        foodCost,
        sharedShare,
        billItems,
        rent,
        grossSpend,
        paidUpfrontItems,
        paidUpfront,
        netDue,
        paid,
      };
    });

    return {
      rows: computedRows,
      summary: {
        totalMeals,
        totalFood,
        totalShared,
        totalRent,
        totalGross,
        totalUpfront,
        totalNetDue,
        collected,
        outstanding: totalNetDue - collected,
        paidCount,
        activeCount: activeRoommates.length,
      },
    };
  }, [snapshot, cycleKey, startStr, endStr, settings]);

  const handleToggleTheme = useCallback(() => {
    setTheme((t) => (t === 'dark' ? 'light' : 'dark'));
  }, []);

  const handlePrevCycle = useCallback(() => setCycleOffset((c) => c - 1), []);
  const handleNextCycle = useCallback(() => setCycleOffset((c) => c + 1), []);

  const handleLogin = useCallback(async (username, password) => {
    const res = await api.login(username, password);
    setSnapshot((prev) => (prev ? { ...prev, admin: res.admin } : prev));
  }, []);

  const handleLogout = useCallback(async () => {
    await api.logout();
    setShowManage(false);
    setSnapshot((prev) => (prev ? { ...prev, admin: null } : prev));
  }, []);

  const handleSaveDay = useCallback(
    async (date, entries) => {
      setActionError('');
      const prevSnap = snapshot;
      const now = new Date().toISOString();
      const updatedBy = snapshot?.admin?.displayName || 'Admin';

      setSnapshot((prev) => {
        if (!prev) return prev;
        const dayMap = {};
        for (const [rid, slots] of Object.entries(entries)) {
          dayMap[rid] = {
            m: Boolean(slots.m),
            a: Boolean(slots.a),
            n: Boolean(slots.n),
            updatedBy,
            updatedAt: now,
          };
        }
        const next = {
          ...prev,
          meals: { ...prev.meals, [date]: dayMap },
        };
        setCachedLedger(next);
        return next;
      });

      try {
        await api.saveMeals(date, entries, snapshot?.admin);
      } catch (err) {
        setSnapshot(prevSnap);
        setCachedLedger(prevSnap);
        setActionError(err.message || 'Failed to save meals.');
        throw err;
      }
    },
    [snapshot]
  );

  const handleTogglePaid = useCallback(
    async (roommateId, paid) => {
      setActionError('');
      const prevSnap = snapshot;
      const person = snapshot?.roommates?.find((r) => r.id === roommateId);
      const updatedBy = snapshot?.admin?.displayName || 'Admin';
      const paidAt = paid ? new Date().toISOString() : null;

      setSnapshot((prev) => {
        if (!prev) return prev;
        const next = {
          ...prev,
          settlements: {
            ...prev.settlements,
            [cycleKey]: {
              ...(prev.settlements[cycleKey] || {}),
              [roommateId]: { paid, paidAt, updatedBy },
            },
          },
        };
        setCachedLedger(next);
        return next;
      });

      try {
        await api.toggleSettlement(cycleKey, roommateId, paid, person?.name || '', snapshot?.admin);
      } catch (err) {
        setSnapshot(prevSnap);
        setCachedLedger(prevSnap);
        setActionError(err.message || 'Failed to update settlement.');
      }
    },
    [snapshot, cycleKey]
  );

  const handleAddExpense = useCallback(
    async (payload) => {
      setActionError('');
      const prevSnap = snapshot;
      const tempId = -Date.now();
      const createdBy = snapshot?.admin?.displayName || 'Admin';
      const optimisticItem = {
        id: tempId,
        cycleKey: payload.cycleKey,
        title: payload.title,
        amount: Math.round(Number(payload.amount)),
        category: payload.category || 'Utilities',
        splitAmong: payload.splitAmong || null,
        paidBy: payload.paidBy || null,
        createdAt: new Date().toISOString(),
        createdBy,
      };

      setSnapshot((prev) => {
        if (!prev) return prev;
        return { ...prev, extraExpenses: [optimisticItem, ...prev.extraExpenses] };
      });

      try {
        const saved = await api.addExpense(payload, snapshot?.admin);
        setSnapshot((prev) => {
          if (!prev) return prev;
          const next = {
            ...prev,
            extraExpenses: prev.extraExpenses.map((e) => (e.id === tempId ? saved : e)),
          };
          setCachedLedger(next);
          return next;
        });
      } catch (err) {
        setSnapshot(prevSnap);
        setActionError(err.message || 'Failed to add room bill.');
        throw err;
      }
    },
    [snapshot]
  );

  const handleDeleteExpense = useCallback(
    async (id) => {
      setActionError('');
      const prevSnap = snapshot;
      setSnapshot((prev) => {
        if (!prev) return prev;
        const next = {
          ...prev,
          extraExpenses: prev.extraExpenses.filter((e) => e.id !== id),
        };
        setCachedLedger(next);
        return next;
      });

      try {
        await api.deleteExpense(id, snapshot?.admin);
      } catch (err) {
        setSnapshot(prevSnap);
        setCachedLedger(prevSnap);
        setActionError(err.message || 'Failed to remove room bill.');
      }
    },
    [snapshot]
  );

  if (loading) {
    return (
      <div className="page-shell" style={{ textAlign: 'center', paddingTop: 110 }}>
        <span className="mono" style={{ fontSize: 13, color: 'var(--ink-muted)' }}>
          Loading room ledger…
        </span>
      </div>
    );
  }

  if (error || !snapshot) {
    return (
      <div className="page-shell" style={{ paddingTop: 70 }}>
        <div className="error-box">{error || 'Could not load ledger.'}</div>
      </div>
    );
  }

  const isAdmin = Boolean(snapshot.admin);

  return (
    <div>
      <TopBar
        settings={settings}
        admin={snapshot.admin}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        onOpenLogin={() => setShowLogin(true)}
        onOpenManage={() => setShowManage(true)}
        onLogout={handleLogout}
      />

      <main className="page-shell">
        {actionError && <div className="error-box">{actionError}</div>}

        {isAdmin && settings.defaultPinActive && (
          <div className="notice-banner">
            <span>
              Using default admin passcode. Update it in <strong>Manage → Security &amp; Data</strong>.
            </span>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowManage(true)}>
              Open Security
            </button>
          </div>
        )}

        <HeroCard
          settings={settings}
          cycleLabelText={cycleLabelText}
          onPrevCycle={handlePrevCycle}
          onNextCycle={handleNextCycle}
          summary={summary}
        />

        <DailyMeals
          roommates={snapshot.roommates}
          mealsByDate={snapshot.meals}
          mealPrice={settings.mealPrice}
          selectedDate={selectedDate}
          onChangeDate={setSelectedDate}
          isAdmin={isAdmin}
          onSaveDay={handleSaveDay}
        />

        <CycleRentGrid
          dueDay={settings.dueDay}
          rows={rows}
          roommates={snapshot.roommates}
          extraExpenses={snapshot.extraExpenses}
          isAdmin={isAdmin}
          onTogglePaid={handleTogglePaid}
          onAddExpense={handleAddExpense}
          onDeleteExpense={handleDeleteExpense}
          cycleKey={cycleKey}
        />

        <PersonSpending rows={rows} mealPrice={settings.mealPrice} />

        <SettlementTable rows={rows} mealPrice={settings.mealPrice} summary={summary} />

        <footer className="footer">
          <span>Supabase Postgres · shared real-time ledger</span>
          <span>
            {isAdmin
              ? `Admin session · ${snapshot.admin.displayName}`
              : 'Read-only · Admin sign-in required to edit'}
          </span>
        </footer>
      </main>

      <Suspense fallback={null}>
        {showLogin && (
          <AdminLoginModal
            onClose={() => setShowLogin(false)}
            onLogin={handleLogin}
            showDefaultHint={settings.defaultPinActive}
          />
        )}

        {showManage && isAdmin && (
          <AdminPanelModal
            onClose={() => setShowManage(false)}
            admin={snapshot.admin}
            roommates={snapshot.roommates}
            settings={settings}
            onSnapshotUpdate={setSnapshot}
          />
        )}
      </Suspense>
    </div>
  );
}
