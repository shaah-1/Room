import React, { memo } from 'react';
import {
  ShieldCheck,
  Settings2,
  LogOut,
  Sun,
  Moon,
  ChevronLeft,
  ChevronRight,
  User,
  UtensilsCrossed,
  Receipt,
  PieChart,
  CheckCircle2,
  UserCircle2,
} from 'lucide-react';
import { formatCurrency } from '../utils/cycle.js';

export const TopBar = memo(function TopBar({
  settings,
  user,
  theme,
  onToggleTheme,
  onOpenManage,
  onOpenProfile,
  onLogout,
}) {
  const isAdmin = Boolean(user?.isAdmin);

  return (
    <header className="topbar">
      <div className="topbar-inner">
        <div className="brand-mark">
          <div className="brand-icon" aria-hidden="true">
            <img src="/icon-192.png" alt="" className="brand-img" />
          </div>
          <div className="brand-text">
            <span className="brand-eyebrow">{settings.roomSubtitle}</span>
            <span className="brand-name">{settings.roomTitle}</span>
          </div>
        </div>

        <div className="topbar-actions">
          <button
            type="button"
            className="icon-btn"
            onClick={onToggleTheme}
            aria-label="Toggle theme"
            title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          >
            {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
          </button>

          {user && (
            <>
              <button
                type="button"
                className={`mode-pill ${isAdmin ? 'admin' : 'member'}`}
                onClick={onOpenProfile}
                title="View my profile & expenses"
              >
                <span className="mode-dot" />
                {isAdmin ? <ShieldCheck size={12} /> : <User size={12} />}
                <span className="mode-name">{user.displayName}</span>
              </button>
              {isAdmin && (
                <button className="btn btn-ghost btn-sm" onClick={onOpenManage} aria-label="Manage">
                  <Settings2 size={13} />
                  <span className="hide-xs">Manage</span>
                </button>
              )}
              <button className="icon-btn" onClick={onLogout} title="Sign out" aria-label="Sign out">
                <LogOut size={14} />
              </button>
            </>
          )}
        </div>
      </div>
    </header>
  );
});

export const HeroCard = memo(function HeroCard({
  settings,
  cycleLabelText,
  onPrevCycle,
  onNextCycle,
  summary,
}) {
  return (
    <section className="hero-header">
      <div className="hero-top-row">
        <div style={{ minWidth: 0 }}>
          <div className="hero-eyebrow">
            <span>{settings.roomSubtitle}</span>
            <span>·</span>
            <span>Due on the {settings.dueDay}th</span>
          </div>
          <h1 className="hero-title">{settings.roomTitle}</h1>
          <p className="hero-sub">
            {formatCurrency(settings.mealPrice)}/meal · {formatCurrency(settings.rentPerPerson)} base rent · {summary.activeCount} roommates
          </p>
        </div>

        <div className="cycle-switcher-wrap">
          <div className="cycle-switcher">
            <button
              type="button"
              className="icon-btn"
              onClick={onPrevCycle}
              aria-label="Previous billing cycle"
            >
              <ChevronLeft size={15} />
            </button>
            <span className="cycle-label">{cycleLabelText}</span>
            <button
              type="button"
              className="icon-btn"
              onClick={onNextCycle}
              aria-label="Next billing cycle"
            >
              <ChevronRight size={15} />
            </button>
          </div>
        </div>
      </div>

      <div className="kpi-grid">
        <div className="kpi-cell">
          <span className="kpi-label">Total Spend</span>
          <span className="kpi-value">{formatCurrency(summary.totalGross)}</span>
          <span className="kpi-meta">All food, rent &amp; bills</span>
        </div>
        <div className="kpi-cell">
          <span className="kpi-label">Meals</span>
          <span className="kpi-value">{formatCurrency(summary.totalFood)}</span>
          <span className="kpi-meta">{summary.totalMeals} meals logged</span>
        </div>
        <div className="kpi-cell">
          <span className="kpi-label">Rent &amp; Bills</span>
          <span className="kpi-value">{formatCurrency(summary.totalRent + summary.totalShared)}</span>
          <span className="kpi-meta">
            Rent {formatCurrency(summary.totalRent)} · Bills {formatCurrency(summary.totalShared)}
          </span>
        </div>
        <div className="kpi-cell">
          <span className="kpi-label">Remaining Due</span>
          <span className={`kpi-value ${summary.outstanding > 0 ? 'due' : 'paid'}`}>
            {formatCurrency(summary.outstanding)}
          </span>
          <span className="kpi-meta">
            {summary.paidCount} of {summary.activeCount} settled
          </span>
        </div>
      </div>
    </section>
  );
});

const PAGES = [
  { id: 'meals', label: 'Meals', shortLabel: 'Meals', Icon: UtensilsCrossed },
  { id: 'bills', label: 'Bills & Rent', shortLabel: 'Bills', Icon: Receipt },
  { id: 'spending', label: 'Spending', shortLabel: 'Spend', Icon: PieChart },
  { id: 'settlement', label: 'Settlement', shortLabel: 'Settle', Icon: CheckCircle2 },
  { id: 'profile', label: 'My Profile', shortLabel: 'Profile', Icon: UserCircle2 },
];

export const PageNav = memo(function PageNav({ activePage, onSelectPage }) {
  return (
    <nav className="page-nav" aria-label="Ledger sections">
      <div className="page-nav-inner">
        {PAGES.map(({ id, label, shortLabel, Icon }) => {
          const active = activePage === id;
          return (
            <button
              key={id}
              type="button"
              className={`page-nav-btn ${active ? 'active' : ''}`}
              onClick={() => onSelectPage(id)}
              aria-current={active ? 'page' : undefined}
            >
              <Icon size={16} />
              <span className="nav-label-desktop">{label}</span>
              <span className="nav-label-mobile">{shortLabel}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
});
