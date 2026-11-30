import React, { memo, useEffect, useState } from 'react';
import { Pagination } from './Pagination.jsx';
import { formatCurrency } from '../utils/cycle.js';

const CATEGORY_COLORS = {
  Meals: 'var(--cat-meals)',
  Rent: 'var(--cat-rent)',
  Utilities: 'var(--cat-utilities)',
  Internet: 'var(--cat-internet)',
  Groceries: 'var(--cat-groceries)',
  Maintenance: 'var(--cat-maintenance)',
  Food: 'var(--cat-meals)',
  Other: 'var(--cat-other)',
};

const PEOPLE_PER_PAGE = 4;

export const PersonSpending = memo(function PersonSpending({ rows, mealPrice }) {
  const [selectedPersonId, setSelectedPersonId] = useState('all');
  const [page, setPage] = useState(1);

  const filteredRows =
    selectedPersonId === 'all'
      ? rows
      : rows.filter((r) => String(r.person.id) === String(selectedPersonId));

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / PEOPLE_PER_PAGE));
  const safePage = Math.min(page, totalPages);
  const visibleRows = filteredRows.slice(
    (safePage - 1) * PEOPLE_PER_PAGE,
    safePage * PEOPLE_PER_PAGE
  );

  useEffect(() => {
    setPage(1);
  }, [selectedPersonId, rows.length]);

  return (
    <section className="section-block">
      <div className="section-head">
        <div className="section-title-group">
          <span className="section-num">03</span>
          <h2 className="section-title">Spending by Person</h2>
        </div>
        <span className="section-sub">Itemized breakdown for what all each roommate spent</span>
      </div>

      <div className="filter-pills">
        <button
          type="button"
          className={`filter-pill ${selectedPersonId === 'all' ? 'active' : ''}`}
          onClick={() => setSelectedPersonId('all')}
        >
          All ({rows.length})
        </button>
        {rows.map((r) => (
          <button
            key={r.person.id}
            type="button"
            className={`filter-pill ${String(selectedPersonId) === String(r.person.id) ? 'active' : ''}`}
            onClick={() => setSelectedPersonId(String(r.person.id))}
          >
            {r.person.name} · {formatCurrency(r.grossSpend)}
          </button>
        ))}
      </div>

      <div className="person-spending-grid">
        {visibleRows.map((row) => {
          const initials = row.person.name.slice(0, 2).toUpperCase();
          const total = row.grossSpend || 1;

          const catTotals = {};
          if (row.foodCost > 0) catTotals.Meals = row.foodCost;
          if (row.rent > 0) catTotals.Rent = row.rent;
          for (const item of row.billItems) {
            const cat = item.category || 'Utilities';
            catTotals[cat] = (catTotals[cat] || 0) + item.share;
          }
          const segments = Object.entries(catTotals).filter(([, amt]) => amt > 0);

          return (
            <article className="person-spend-card" key={row.person.id}>
              <div className="person-spend-head">
                <div className="person-identity">
                  <div className="avatar-circle">{initials}</div>
                  <div>
                    <div className="person-name">{row.person.name}</div>
                    <div className="person-role">
                      {row.mealsCount} meal{row.mealsCount === 1 ? '' : 's'} ·{' '}
                      <span style={{ color: row.paid ? 'var(--paid)' : 'var(--due)' }}>
                        {row.paid ? 'Settled' : 'Due'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="person-spend-total">
                  <div className="person-spend-amount">{formatCurrency(row.grossSpend)}</div>
                  <div className="person-spend-net">
                    {row.paidUpfront > 0
                      ? `Net due ${formatCurrency(row.netDue)}`
                      : 'Total for cycle'}
                  </div>
                </div>
              </div>

              <div className="stacked-bar" aria-label="Spending distribution">
                {segments.map(([cat, amt]) => (
                  <div
                    key={cat}
                    className="stacked-seg"
                    style={{
                      width: `${Math.max(3, (amt / total) * 100)}%`,
                      background: CATEGORY_COLORS[cat] || 'var(--cat-other)',
                    }}
                    title={`${cat}: ${formatCurrency(amt)}`}
                  />
                ))}
              </div>

              <div className="cat-legend">
                {segments.map(([cat, amt]) => (
                  <span key={cat}>
                    <span
                      className="cat-dot"
                      style={{ background: CATEGORY_COLORS[cat] || 'var(--cat-other)' }}
                    />
                    {cat} {formatCurrency(amt)}
                  </span>
                ))}
              </div>

              <div className="breakdown-list">
                {row.slotCounts.m > 0 && (
                  <div className="breakdown-item">
                    <div className="breakdown-left">
                      <span className="breakdown-tag">Meals</span>
                      <span className="breakdown-name">Morning</span>
                      <span className="breakdown-sub">
                        {row.slotCounts.m} × {formatCurrency(mealPrice)}
                      </span>
                    </div>
                    <span className="breakdown-right">
                      {formatCurrency(row.slotCounts.m * mealPrice)}
                    </span>
                  </div>
                )}

                {row.slotCounts.a > 0 && (
                  <div className="breakdown-item">
                    <div className="breakdown-left">
                      <span className="breakdown-tag">Meals</span>
                      <span className="breakdown-name">Afternoon</span>
                      <span className="breakdown-sub">
                        {row.slotCounts.a} × {formatCurrency(mealPrice)}
                      </span>
                    </div>
                    <span className="breakdown-right">
                      {formatCurrency(row.slotCounts.a * mealPrice)}
                    </span>
                  </div>
                )}

                {row.slotCounts.n > 0 && (
                  <div className="breakdown-item">
                    <div className="breakdown-left">
                      <span className="breakdown-tag">Meals</span>
                      <span className="breakdown-name">Night</span>
                      <span className="breakdown-sub">
                        {row.slotCounts.n} × {formatCurrency(mealPrice)}
                      </span>
                    </div>
                    <span className="breakdown-right">
                      {formatCurrency(row.slotCounts.n * mealPrice)}
                    </span>
                  </div>
                )}

                {row.mealsCount === 0 && (
                  <div className="breakdown-item">
                    <div className="breakdown-left">
                      <span className="breakdown-tag">Meals</span>
                      <span className="breakdown-sub">No meals recorded in this cycle</span>
                    </div>
                    <span className="breakdown-right">{formatCurrency(0)}</span>
                  </div>
                )}

                <div className="breakdown-item">
                  <div className="breakdown-left">
                    <span className="breakdown-tag">Rent</span>
                    <span className="breakdown-name">Monthly room rent</span>
                  </div>
                  <span className="breakdown-right">{formatCurrency(row.rent)}</span>
                </div>

                {row.billItems.map((item) => (
                  <div className="breakdown-item" key={item.id}>
                    <div className="breakdown-left">
                      <span className="breakdown-tag">{item.category}</span>
                      <span className="breakdown-name">{item.title}</span>
                      <span className="breakdown-sub">
                        {item.splitCount === 1 ? 'personal' : `1/${item.splitCount} split`}
                      </span>
                    </div>
                    <span className="breakdown-right">{formatCurrency(item.share)}</span>
                  </div>
                ))}

                {row.paidUpfrontItems.map((item) => (
                  <div className="breakdown-item" key={`credit-${item.id}`}>
                    <div className="breakdown-left">
                      <span className="breakdown-tag">Credit</span>
                      <span className="breakdown-name">Paid for {item.title}</span>
                    </div>
                    <span className="breakdown-right breakdown-credit">
                      −{formatCurrency(item.amount)}
                    </span>
                  </div>
                ))}
              </div>
            </article>
          );
        })}
      </div>

      <Pagination
        page={safePage}
        totalPages={totalPages}
        totalItems={filteredRows.length}
        label="roommates"
        onPageChange={setPage}
      />
    </section>
  );
});
