import React, { memo, useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Pagination } from './Pagination.jsx';
import { formatCurrency } from '../utils/cycle.js';

const CATEGORIES = ['Utilities', 'Internet', 'Groceries', 'Maintenance', 'Food', 'Other'];
const BILLS_PER_PAGE = 5;

export const CycleRentGrid = memo(function CycleRentGrid({
  dueDay,
  rows,
  roommates,
  extraExpenses,
  isAdmin,
  onTogglePaid,
  onAddExpense,
  onDeleteExpense,
  cycleKey,
}) {
  const activeRoommates = roommates.filter((r) => r.active);
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('Utilities');
  const [paidBy, setPaidBy] = useState('');
  const [splitMode, setSplitMode] = useState('all');
  const [selectedIds, setSelectedIds] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [billsPage, setBillsPage] = useState(1);

  const cycleExtras = extraExpenses.filter((e) => e.cycleKey === cycleKey);
  const totalBillPages = Math.max(1, Math.ceil(cycleExtras.length / BILLS_PER_PAGE));
  const safeBillsPage = Math.min(billsPage, totalBillPages);
  const pagedExtras = cycleExtras.slice(
    (safeBillsPage - 1) * BILLS_PER_PAGE,
    safeBillsPage * BILLS_PER_PAGE
  );

  useEffect(() => {
    setBillsPage(1);
  }, [cycleKey]);

  const nameById = new Map(roommates.map((r) => [r.id, r.name]));

  const toggleMember = (id) => {
    setSplitMode('custom');
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleAdd = async (e) => {
    e.preventDefault();
    if (!title.trim() || !amount || submitting) return;
    const splitAmong =
      splitMode === 'all' || selectedIds.length === 0 ? null : selectedIds;
    setSubmitting(true);
    try {
      await onAddExpense({
        cycleKey,
        title: title.trim(),
        amount: Number(amount),
        category,
        paidBy: paidBy || null,
        splitAmong,
      });
      setTitle('');
      setAmount('');
      setPaidBy('');
      setSplitMode('all');
      setSelectedIds([]);
      setBillsPage(1);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="section-block">
      <div className="section-head">
        <div className="section-title-group">
          <span className="section-num">02</span>
          <h2 className="section-title">Rent &amp; Room Bills</h2>
        </div>
        <span className="section-sub">Due on the {dueDay}th of each cycle</span>
      </div>

      <div className="rent-grid">
        {rows.map((row) => (
          <div className={`rent-card ${row.paid ? 'is-paid' : ''}`} key={row.person.id}>
            <div>
              <div className="rent-who">{row.person.name}</div>
              <div className="rent-total">{formatCurrency(row.netDue)}</div>
              <div className="rent-breakdown">
                Spend {formatCurrency(row.grossSpend)}
                {row.paidUpfront > 0 ? ` − Paid ${formatCurrency(row.paidUpfront)}` : ''}
              </div>
            </div>
            <button
              type="button"
              className={`status-pill ${row.paid ? 'paid' : ''}`}
              disabled={!isAdmin}
              onClick={() => onTogglePaid(row.person.id, !row.paid)}
              title={isAdmin ? 'Click to toggle Paid / Due' : 'Admin only'}
            >
              {row.paid ? 'Paid' : 'Due'}
            </button>
          </div>
        ))}
      </div>

      {(cycleExtras.length > 0 || isAdmin) && (
        <div className="extras-card">
          <div className="extras-header">
            <span className="extras-title">Room &amp; Shared Purchases</span>
            <span className="mono" style={{ fontSize: 12, color: 'var(--ink-secondary)' }}>
              {cycleExtras.length === 0
                ? 'No bills logged this cycle'
                : `${cycleExtras.length} item${cycleExtras.length === 1 ? '' : 's'} · ${formatCurrency(
                    cycleExtras.reduce((s, x) => s + x.amount, 0)
                  )}`}
            </span>
          </div>

          {cycleExtras.length > 0 && (
            <>
              <div className="extras-list">
                {pagedExtras.map((item) => {
                  const splitLabel =
                    item.splitAmong && item.splitAmong.length > 0
                      ? item.splitAmong.map((id) => nameById.get(id) || `#${id}`).join(', ')
                      : 'All roommates';
                  return (
                    <div className="extra-item" key={item.id}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <span className="breakdown-tag">{item.category || 'Utilities'}</span>
                        <strong>{item.title}</strong>
                        <span className="mono" style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                          for {splitLabel}
                          {item.paidBy ? ` · paid by ${item.paidBy}` : ''}
                        </span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span className="mono" style={{ fontWeight: 600 }}>
                          {formatCurrency(item.amount)}
                        </span>
                        {isAdmin && (
                          <button
                            type="button"
                            className="btn btn-danger-ghost btn-sm"
                            onClick={() => onDeleteExpense(item.id)}
                            aria-label={`Remove ${item.title}`}
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
              <Pagination
                page={safeBillsPage}
                totalPages={totalBillPages}
                totalItems={cycleExtras.length}
                label="bills"
                onPageChange={setBillsPage}
              />
            </>
          )}

          {isAdmin && (
            <form className="extras-form" onSubmit={handleAdd}>
              <div className="extras-form-row">
                <select
                  className="input"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  aria-label="Expense category"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  className="input"
                  style={{ flex: '2 1 170px' }}
                  placeholder="What for? (e.g. Wi-Fi, Water, Groceries)"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  required
                />
                <input
                  type="number"
                  className="input mono"
                  style={{ width: 115 }}
                  placeholder="₹ Amount"
                  min="1"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  required
                />
                <select
                  className="input"
                  style={{ flex: '1 1 130px' }}
                  value={paidBy}
                  onChange={(e) => setPaidBy(e.target.value)}
                  aria-label="Paid by"
                >
                  <option value="">Paid from pool</option>
                  {activeRoommates.map((r) => (
                    <option key={r.id} value={r.name}>
                      Paid by {r.name}
                    </option>
                  ))}
                </select>
                <button type="submit" className="btn btn-primary btn-sm" disabled={submitting}>
                  <Plus size={14} />
                  Add
                </button>
              </div>

              <div className="split-chips">
                <span className="mono" style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                  Split among:
                </span>
                <button
                  type="button"
                  className={`split-chip ${splitMode === 'all' ? 'selected' : ''}`}
                  onClick={() => {
                    setSplitMode('all');
                    setSelectedIds([]);
                  }}
                >
                  All ({activeRoommates.length})
                </button>
                {activeRoommates.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    className={`split-chip ${
                      splitMode === 'custom' && selectedIds.includes(r.id) ? 'selected' : ''
                    }`}
                    onClick={() => toggleMember(r.id)}
                  >
                    {r.name}
                  </button>
                ))}
              </div>
            </form>
          )}
        </div>
      )}
    </section>
  );
});
