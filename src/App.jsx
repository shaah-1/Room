import React, { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import { api, getCachedLedger, setCachedLedger } from './api.js';
import { TopBar, HeroCard, PageNav } from './components/Header.jsx';
import { AuthGate } from './components/AuthGate.jsx';
import { DailyMeals } from './components/DailyMeals.jsx';
import { CycleRentGrid } from './components/CycleRentGrid.jsx';
import { PersonSpending } from './components/PersonSpending.jsx';
import { SettlementTable } from './components/SettlementTable.jsx';
import { ProfileSection } from './components/ProfileSection.jsx';
import {
  cycleDateBounds,
  cycleKeyFromStart,
  cycleLabel,
  cycleStartForDate,
  formatLocalDate,
} from './utils/cycle.js';

const AdminPanelModal = lazy(() =>
  import('./components/AdminPanelModal.jsx').then((m) => ({ default: m.AdminPanelModal }))
);

const VALID_PAGES = new Set(['meals', 'bills', 'spending', 'settlement', 'profile']);

function getInitialPage() {
  const hash = window.location.hash.replace('#', '');
  return VALID_PAGES.has(hash) ? hash : 'meals';
}

export default function App() {
  const [snapshot, setSnapshot] = useState(() => getCachedLedger());
  const [authResolved, setAuthResolved] = useState(false);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');

  const [theme, setTheme] = useState(() => {
    const saved = window.localStorage.getItem('room-ledger-theme');
    if (saved === 'dark' || saved === 'light') return saved;
    return 'light';
  });

  const [activePage, setActivePage] = useState(getInitialPage);
  const [selectedDate, setSelectedDate] = useState(() => formatLocalDate(new Date()));
  const [cycleOffset, setCycleOffset] = useState(0);
  const [showManage, setShowManage] = useState(false);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    window.localStorage.setItem('room-ledger-theme', theme);
  }, [theme]);

  useEffect(() => {
    const onHash = () => setActivePage(getInitialPage());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const handleSelectPage = useCallback((pageId) => {
    setActivePage(pageId);
    if (window.location.hash !== `#${pageId}`) {
      window.history.replaceState(null, '', `#${pageId}`);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    api
      .getLedger()
      .then((data) => {
        setSnapshot(data);
        setAuthResolved(true);
      })
      .catch((err) => {
        if (!getCachedLedger()) {
          setError(err.message || 'Unable to connect to ledger database.');
        }
        setAuthResolved(true);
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

  const handleJumpToCycle = useCallback(
    (targetStart) => {
      const base = cycleStartForDate(new Date(), settings.dueDay);
      const diffMonths =
        (targetStart.getFullYear() - base.getFullYear()) * 12 +
        (targetStart.getMonth() - base.getMonth());
      setCycleOffset(diffMonths);
    },
    [settings.dueDay]
  );

  const handleJumpToDate = useCallback(
    (dateStr) => {
      setSelectedDate(dateStr);
      handleSelectPage('meals');
    },
    [handleSelectPage]
  );

  const handleLogin = useCallback(async (identifier, password) => {
    const res = await api.login(identifier, password);
    setSnapshot((prev) =>
      prev ? { ...prev, user: res.user, admin: res.user?.isAdmin ? res.user : null } : prev
    );
    if (!snapshot) {
      const fresh = await api.getLedger();
      setSnapshot(fresh);
    }
  }, [snapshot]);

  const handleRegister = useCallback(async (payload) => {
    const res = await api.register(payload);
    setSnapshot((prev) =>
      prev ? { ...prev, user: res.user, admin: res.user?.isAdmin ? res.user : null } : prev
    );
    if (!snapshot) {
      const fresh = await api.getLedger();
      setSnapshot(fresh);
    }
  }, [snapshot]);

  const handleLogout = useCallback(async () => {
    await api.logout();
    setShowManage(false);
    setSnapshot((prev) => (prev ? { ...prev, user: null, admin: null } : prev));
  }, []);

  const activeUser = snapshot?.user || snapshot?.admin || null;
  const isAdmin = Boolean(activeUser?.isAdmin);

  const handleSaveDay = useCallback(
    async (date, entries) => {
      setActionError('');
      const prevSnap = snapshot;
      const now = new Date().toISOString();
      const updatedBy = activeUser?.displayName || 'Admin';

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
        await api.saveMeals(date, entries, activeUser);
      } catch (err) {
        setSnapshot(prevSnap);
        setCachedLedger(prevSnap);
        setActionError(err.message || 'Failed to save meals.');
        throw err;
      }
    },
    [snapshot, activeUser]
  );

  const handleTogglePaid = useCallback(
    async (roommateId, paid) => {
      setActionError('');
      const prevSnap = snapshot;
      const person = snapshot?.roommates?.find((r) => r.id === roommateId);
      const updatedBy = activeUser?.displayName || 'Admin';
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
        await api.toggleSettlement(cycleKey, roommateId, paid, person?.name || '', activeUser);
      } catch (err) {
        setSnapshot(prevSnap);
        setCachedLedger(prevSnap);
        setActionError(err.message || 'Failed to update settlement.');
      }
    },
    [snapshot, cycleKey, activeUser]
  );

  const handleAddExpense = useCallback(
    async (payload) => {
      setActionError('');
      const prevSnap = snapshot;
      const tempId = -Date.now();
      const createdBy = activeUser?.displayName || 'Admin';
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
        const saved = await api.addExpense(payload, activeUser);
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
    [snapshot, activeUser]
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
        await api.deleteExpense(id, activeUser);
      } catch (err) {
        setSnapshot(prevSnap);
        setCachedLedger(prevSnap);
        setActionError(err.message || 'Failed to remove room bill.');
      }
    },
    [snapshot, activeUser]
  );

  if (!authResolved && !snapshot) {
    return (
      <div className="page-shell" style={{ textAlign: 'center', paddingTop: 120 }}>
        <span className="mono" style={{ fontSize: 13, color: 'var(--ink-muted)' }}>
          Loading room ledger…
        </span>
      </div>
    );
  }

  if (error && !snapshot) {
    return (
      <div className="page-shell" style={{ paddingTop: 70 }}>
        <div className="error-box">{error}</div>
      </div>
    );
  }

  // Require login / registration first when user is not signed in
  if (authResolved && !activeUser) {
    return (
      <AuthGate
        settings={settings}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        onLogin={handleLogin}
        onRegister={handleRegister}
        showDefaultHint={settings.defaultPinActive}
      />
    );
  }

  if (!authResolved) {
    return (
      <div className="page-shell" style={{ textAlign: 'center', paddingTop: 120 }}>
        <span className="mono" style={{ fontSize: 13, color: 'var(--ink-muted)' }}>
          Verifying session…
        </span>
      </div>
    );
  }

  return (
    <div className="app-layout">
      <TopBar
        settings={settings}
        user={activeUser}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        onOpenManage={() => setShowManage(true)}
        onOpenProfile={() => handleSelectPage('profile')}
        onLogout={handleLogout}
      />

      <main className="page-shell with-bottom-nav">
        {actionError && <div className="error-box">{actionError}</div>}

        {!isAdmin && (
          <div
            className="notice-banner"
            style={{
              background: 'var(--bg-subtle)',
              borderColor: 'var(--border)',
              color: 'var(--ink-secondary)',
            }}
          >
            <span>
              Signed in as <strong>{activeUser.displayName}</strong> (read-only). Ask an admin to grant edit access in <strong>Manage → Members &amp; Admins</strong>.
            </span>
          </div>
        )}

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

        <PageNav activePage={activePage} onSelectPage={handleSelectPage} />

        {activePage === 'meals' && (
          <DailyMeals
            roommates={snapshot.roommates}
            mealsByDate={snapshot.meals}
            mealPrice={settings.mealPrice}
            selectedDate={selectedDate}
            onChangeDate={setSelectedDate}
            cycleStartStr={startStr}
            cycleEndStr={endStr}
            isAdmin={isAdmin}
            onSaveDay={handleSaveDay}
          />
        )}

        {activePage === 'bills' && (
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
        )}

        {activePage === 'spending' && (
          <PersonSpending rows={rows} mealPrice={settings.mealPrice} />
        )}

        {activePage === 'settlement' && (
          <SettlementTable rows={rows} mealPrice={settings.mealPrice} summary={summary} />
        )}

        {activePage === 'profile' && (
          <ProfileSection
            user={activeUser}
            snapshot={snapshot}
            settings={settings}
            rows={rows}
            cycleStartStr={startStr}
            cycleEndStr={endStr}
            cycleLabelText={cycleLabelText}
            onLogout={handleLogout}
            onJumpToCycle={handleJumpToCycle}
            onJumpToDate={handleJumpToDate}
          />
        )}

        <footer className="footer">
          <span>Supabase Postgres · shared ledger</span>
          <span>
            {isAdmin
              ? `Admin · ${activeUser.displayName}`
              : `Member · ${activeUser.displayName}`}
          </span>
        </footer>
      </main>

      <Suspense fallback={null}>
        {showManage && isAdmin && (
          <AdminPanelModal
            onClose={() => setShowManage(false)}
            admin={activeUser}
            roommates={snapshot.roommates}
            settings={settings}
            onSnapshotUpdate={setSnapshot}
          />
        )}
      </Suspense>
    </div>
  );
}
