// Financial planning math: loans, compound growth, inflation, savings goals.

export interface LoanTotals {
  payment: number;
  totalPaid: number;
  totalInterest: number;
}

/** Monthly rate from an annual percent rate. 0 rate stays 0. */
function monthlyRate(annualRatePct: number): number {
  return annualRatePct / 100 / 12;
}

/** Standard loan payment: P * r / (1 - (1+r)^-n). */
export function loanPayment(principal: number, annualRatePct: number, months: number): number | null {
  if (!(principal > 0) || !Number.isInteger(months) || months < 1) return null;
  const r = monthlyRate(annualRatePct);
  if (r === 0) return principal / months;
  return (principal * r) / (1 - Math.pow(1 + r, -months));
}

export function loanTotals(principal: number, annualRatePct: number, months: number): LoanTotals | null {
  const payment = loanPayment(principal, annualRatePct, months);
  if (payment === null) return null;
  const totalPaid = payment * months;
  return { payment, totalPaid, totalInterest: totalPaid - principal };
}

export interface AmortRow {
  n: number;
  payment: number;
  interest: number;
  principal: number;
  balance: number;
}

/**
 * Month-by-month amortization. Extra payment is applied to principal each month.
 * Returns null when inputs are invalid or the schedule would exceed 600 months.
 */
export function amortize(
  principal: number,
  annualRatePct: number,
  months: number,
  extra = 0,
): { rows: AmortRow[]; totalInterest: number } | null {
  if (!(principal > 0) || !Number.isInteger(months) || months < 1 || months > 600) return null;
  const base = loanPayment(principal, annualRatePct, months);
  if (base === null) return null;
  const r = monthlyRate(annualRatePct);
  const rows: AmortRow[] = [];
  let bal = principal;
  let totalInterest = 0;
  for (let n = 1; n <= months; n++) {
    const interest = bal * r;
    let principalPart = base - interest + extra;
    if (principalPart > bal) principalPart = bal;
    bal -= principalPart;
    totalInterest += interest;
    rows.push({ n, payment: principalPart + interest, interest, principal: principalPart, balance: Math.max(bal, 0) });
    if (bal <= 0.005) break;
  }
  return { rows, totalInterest };
}

export interface GrowthYear {
  year: number;
  contributed: number; // cumulative contributions through this year
  interest: number; // interest earned this year
  balance: number;
}

/**
 * Compound growth: monthly compounding, monthly contributions at month end.
 * Returns null when inputs are invalid or years exceed 200.
 */
export function compoundGrowth(
  initial: number,
  monthly: number,
  annualRatePct: number,
  years: number,
): { years: GrowthYear[]; final: number; contributed: number; interest: number } | null {
  if (!(years >= 0 && years <= 200) || !Number.isInteger(years)) return null;
  if (!(initial >= 0) || !(monthly >= 0)) return null;
  const r = monthlyRate(annualRatePct);
  let bal = initial;
  let contributed = initial;
  const rows: GrowthYear[] = [];
  let totalInterest = 0;
  for (let y = 1; y <= years; y++) {
    let yearInterest = 0;
    for (let m = 0; m < 12; m++) {
      const interest = bal * r;
      yearInterest += interest;
      bal += interest + monthly;
      contributed += monthly;
    }
    totalInterest += yearInterest;
    rows.push({ year: y, contributed, interest: yearInterest, balance: bal });
  }
  return { years: rows, final: bal, contributed, interest: totalInterest };
}

/** Future cost of today's money: value * (1+p)^years. */
export function inflateFuture(value: number, annualRatePct: number, years: number): number | null {
  if (!(years >= 0) || !Number.isInteger(years) || years > 200) return null;
  return value * Math.pow(1 + annualRatePct / 100, years);
}

/** Present (today's) value of a future amount: value / (1+p)^years. */
export function deflateToPresent(value: number, annualRatePct: number, years: number): number | null {
  if (!(years >= 0) || !Number.isInteger(years) || years > 200) return null;
  return value / Math.pow(1 + annualRatePct / 100, years);
}

export interface GoalResult {
  months: number | null; // null when unreachable within the cap
  capped: boolean;
}

const GOAL_CAP_MONTHS = 1200; // 100 years

/** Months to reach a target given starting balance, monthly contribution, annual return. */
export function monthsToGoal(target: number, start: number, monthly: number, annualRatePct: number): GoalResult {
  if (!(target > 0) || !(start >= 0) || !(monthly >= 0)) return { months: null, capped: false };
  if (start >= target) return { months: 0, capped: false };
  const r = monthlyRate(annualRatePct);
  let bal = start;
  for (let m = 1; m <= GOAL_CAP_MONTHS; m++) {
    bal = bal * (1 + r) + monthly;
    if (bal >= target) return { months: m, capped: false };
  }
  return { months: null, capped: true };
}

/**
 * Monthly contribution needed to reach a target in `months`, given a start balance.
 * Closed form when rate > 0; plain division when rate is 0.
 */
export function requiredMonthly(target: number, start: number, months: number, annualRatePct: number): number | null {
  if (!(target > 0) || !Number.isInteger(months) || months < 1) return null;
  const r = monthlyRate(annualRatePct);
  if (r === 0) return (target - start) / months;
  const growth = Math.pow(1 + r, months);
  return ((target - start * growth) * r) / (growth - 1);
}

export type CurrencyCode = 'USD' | 'EUR' | 'GBP';

/** Format a money amount with the chosen currency symbol. */
export function fmtMoney(n: number, code: CurrencyCode = 'USD', sig = 6): string {
  if (!Number.isFinite(n)) return '—';
  const symbol = code === 'EUR' ? '€' : code === 'GBP' ? '£' : '$';
  const rounded = Number(n.toPrecision(Math.min(12, Math.max(1, sig))));
  const abs = Math.abs(rounded);
  const body = abs >= 1000
    ? rounded.toLocaleString('en-US', { maximumFractionDigits: 2 })
    : String(rounded);
  return `${rounded < 0 ? '−' : ''}${symbol}${body.replace('-', '')}`;
}