// Percentage, date, and random helpers.

// ---------- percent ----------

export type PercentMode = 'of' | 'iswhat' | 'change' | 'apply';

export interface PercentResult {
  value: number | null;
  unit: string; // suffix for display
  error?: string;
}

export function percentCalc(mode: PercentMode, a: number, b: number): PercentResult {
  if (!Number.isFinite(a) || !Number.isFinite(b)) {
    return { value: null, unit: '', error: 'Enter both numbers.' };
  }
  switch (mode) {
    case 'of':
      return { value: (a / 100) * b, unit: '' };
    case 'iswhat': {
      if (b === 0) return { value: null, unit: '%', error: 'The whole cannot be zero.' };
      return { value: (a / b) * 100, unit: '%' };
    }
    case 'change': {
      if (a === 0) return { value: null, unit: '%', error: 'The starting value cannot be zero.' };
      return { value: ((b - a) / Math.abs(a)) * 100, unit: '%' };
    }
    case 'apply': {
      const v = a * (1 + b / 100);
      return { value: v, unit: '' };
    }
  }
}

// ---------- dates ----------

export function parseDateInput(s: string): Date | null {
  const m = s.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  return dt;
}

export function formatDate(d: Date): string {
  const y = d.getUTCFullYear();
  const mo = String(d.getUTCMonth() + 1).padStart(2, '0');
  const da = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${mo}-${da}`;
}

export function addDate(d: Date, amount: number, unit: 'days' | 'weeks' | 'months' | 'years'): Date {
  const out = new Date(d.getTime());
  if (unit === 'days') out.setUTCDate(out.getUTCDate() + amount);
  else if (unit === 'weeks') out.setUTCDate(out.getUTCDate() + amount * 7);
  else if (unit === 'months') {
    const day = out.getUTCDate();
    out.setUTCDate(1);
    out.setUTCMonth(out.getUTCMonth() + amount);
    const daysInMonth = new Date(Date.UTC(out.getUTCFullYear(), out.getUTCMonth() + 1, 0)).getUTCDate();
    out.setUTCDate(Math.min(day, daysInMonth));
  } else if (unit === 'years') {
    const day = out.getUTCDate();
    out.setUTCDate(1);
    out.setUTCFullYear(out.getUTCFullYear() + amount);
    // clamp to the target month's length — Feb 29 → Feb 28 only when the target year is not a leap year
    const daysInTarget = new Date(Date.UTC(out.getUTCFullYear(), out.getUTCMonth() + 1, 0)).getUTCDate();
    out.setUTCDate(Math.min(day, daysInTarget));
  }
  return out;
}

export function dateDiff(a: Date, b: Date): { days: number; weeks: number; months: number; restDays: number } {
  const ms = b.getTime() - a.getTime();
  const days = Math.round(ms / 86400000);
  const weeks = Math.floor(days / 7);
  // calendar month difference
  let months = (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + (b.getUTCMonth() - a.getUTCMonth());
  if (b.getUTCDate() < a.getUTCDate()) months--;
  const anchor = addDate(a, months, 'months');
  const restDays = Math.round((b.getTime() - anchor.getTime()) / 86400000);
  return { days, weeks, months, restDays };
}

// ---------- random ----------

export function randInt(min: number, max: number): number | null {
  if (!Number.isInteger(min) || !Number.isInteger(max) || min > max) return null;
  const range = max - min + 1;
  return min + Math.floor(Math.random() * range);
}

export function randFloat(min: number, max: number, decimals: number): number | null {
  if (!(max >= min) || decimals < 0 || decimals > 10) return null;
  const f = Math.random() * (max - min) + min;
  return Number(f.toFixed(decimals));
}

export function pickUnique<T>(list: T[], n: number): T[] | null {
  if (n < 1 || n > list.length) return null;
  const pool = [...list];
  const out: T[] = [];
  for (let i = 0; i < n; i++) {
    const idx = Math.floor(Math.random() * pool.length);
    out.push(pool[idx]);
    pool.splice(idx, 1);
  }
  return out;
}
/** Round to `sig` significant digits, strip trailing zeros. */
export function fmt(n: number, sig = 6): string {
  if (!Number.isFinite(n)) return '—';
  if (n === 0) return '0';
  return String(Number(n.toPrecision(Math.min(12, Math.max(1, sig)))));
}
