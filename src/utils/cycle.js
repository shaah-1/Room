const inrFormatter = new Intl.NumberFormat('en-IN');

export function formatLocalDate(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function shiftDateStr(dateStr, deltaDays) {
  const d = new Date(`${dateStr}T00:00:00`);
  d.setDate(d.getDate() + deltaDays);
  return formatLocalDate(d);
}

export function cycleStartForDate(d, dueDay = 10) {
  let year = d.getFullYear();
  let month = d.getMonth();
  const day = d.getDate();
  if (day < dueDay) {
    month -= 1;
    if (month < 0) {
      month = 11;
      year -= 1;
    }
  }
  return new Date(year, month, dueDay);
}

export function cycleKeyFromStart(startDate) {
  const y = startDate.getFullYear();
  const m = String(startDate.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function cycleDateBounds(startDate, dueDay = 10) {
  const end = new Date(startDate.getFullYear(), startDate.getMonth() + 1, dueDay - 1);
  return {
    startStr: formatLocalDate(startDate),
    endStr: formatLocalDate(end),
  };
}

export function cycleLabel(startDate, dueDay = 10) {
  const end = new Date(startDate.getFullYear(), startDate.getMonth() + 1, dueDay - 1);
  const startStr = startDate.toLocaleDateString('en-IN', { month: 'short', day: 'numeric' });
  const endStr = end.toLocaleDateString('en-IN', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  return `${startStr} – ${endStr}`;
}

export function formatCurrency(amount) {
  return `₹${inrFormatter.format(Number(amount || 0))}`;
}

export function formatRelativeTime(isoString) {
  if (!isoString) return '';
  const date = new Date(isoString);
  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSec < 60) return 'just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return date.toLocaleDateString('en-IN', { month: 'short', day: 'numeric' });
}
