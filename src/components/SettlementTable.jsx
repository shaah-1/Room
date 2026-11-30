import React, { memo } from 'react';
import { formatCurrency } from '../utils/cycle.js';

export const SettlementTable = memo(function SettlementTable({ rows, mealPrice, summary }) {
  const hasShared = rows.some((r) => r.sharedShare > 0);
  const hasCredits = rows.some((r) => r.paidUpfront > 0);

  return (
    <section className="section-block">
      <div className="section-head">
        <div className="section-title-group">
          <span className="section-num">04</span>
          <h2 className="section-title">Settlement Summary</h2>
        </div>
        <span className="section-sub">Final balances for cycle</span>
      </div>

      <div className="card">
        <div className="table-scroll">
          <table className="ledger-table">
            <thead>
              <tr>
                <th>Roommate</th>
                <th className="num">Meals</th>
                <th className="num">Food ({formatCurrency(mealPrice)})</th>
                {hasShared && <th className="num">Bills</th>}
                <th className="num">Rent</th>
                {hasCredits && <th className="num">Paid Upfront</th>}
                <th className="num">Net Due</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.person.id}>
                  <td className="person-cell">
                    <span className="person-name">{row.person.name}</span>
                  </td>
                  <td className="num mono">{row.mealsCount}</td>
                  <td className="num mono">{formatCurrency(row.foodCost)}</td>
                  {hasShared && <td className="num mono">{formatCurrency(row.sharedShare)}</td>}
                  <td className="num mono">{formatCurrency(row.rent)}</td>
                  {hasCredits && (
                    <td className="num mono" style={{ color: row.paidUpfront > 0 ? 'var(--paid)' : 'var(--ink-muted)' }}>
                      {row.paidUpfront > 0 ? `−${formatCurrency(row.paidUpfront)}` : '—'}
                    </td>
                  )}
                  <td className="num mono" style={{ fontWeight: 700 }}>
                    {formatCurrency(row.netDue)}
                  </td>
                  <td>
                    <span
                      className="mono"
                      style={{
                        fontSize: 12,
                        fontWeight: 600,
                        color: row.paid ? 'var(--paid)' : 'var(--due)',
                      }}
                    >
                      {row.paid ? 'Paid' : 'Due'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td className="person-cell">Cycle Totals</td>
                <td className="num mono">{summary.totalMeals}</td>
                <td className="num mono">{formatCurrency(summary.totalFood)}</td>
                {hasShared && <td className="num mono">{formatCurrency(summary.totalShared)}</td>}
                <td className="num mono">{formatCurrency(summary.totalRent)}</td>
                {hasCredits && (
                  <td className="num mono" style={{ color: 'var(--paid)' }}>
                    −{formatCurrency(summary.totalUpfront)}
                  </td>
                )}
                <td className="num mono">{formatCurrency(summary.totalNetDue)}</td>
                <td className="mono" style={{ fontSize: 11, color: 'var(--ink-secondary)' }}>
                  {summary.paidCount}/{summary.activeCount} paid
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </section>
  );
});
