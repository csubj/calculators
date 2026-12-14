// FIN-01…FIN-04 (loan & amortization, compound interest, inflation, savings
// goal) plus the shared helpers the engine specs use. Goldens come from the
// standard annuity/growth formulas written independently in this file.
import { describe, it, expect } from 'vitest';
import {
  loanPayment, loanTotals, amortize, compoundGrowth,
  inflateFuture, deflateToPresent, monthsToGoal, requiredMonthly, fmtMoney,
} from '../src/lib/fin';

/** Independent oracle: standard fixed-payment loan formula. */
function oraclePayment(P: number, annualPct: number, n: number): number {
  const r = annualPct / 100 / 12;
  return r === 0 ? P / n : (P * r) / (1 - Math.pow(1 + r, -n));
}

describe('loanPayment', () => {
  it('matches the standard annuity formula', () => {
    // $100,000 at 5% over 30 years → $536.82/mo (the classic textbook figure)
    expect(loanPayment(100000, 5, 360)).toBeCloseTo(536.82, 2);
    expect(loanPayment(100000, 5, 360)).toBeCloseTo(oraclePayment(100000, 5, 360), 8);
    expect(loanPayment(250000, 6.5, 360)).toBeCloseTo(oraclePayment(250000, 6.5, 360), 8);
    expect(loanPayment(25000, 7, 60)).toBeCloseTo(oraclePayment(25000, 7, 60), 8);
  });
  it('splits principal evenly at 0% rate', () => {
    expect(loanPayment(12000, 0, 12)).toBe(1000);
    expect(loanPayment(1000, 0, 3)).toBeCloseTo(333.3333333333333, 6);
  });
  it('rejects unsolvable inputs', () => {
    expect(loanPayment(0, 5, 360)).toBeNull();
    expect(loanPayment(-100, 5, 360)).toBeNull();
    expect(loanPayment(1000, 5, 0)).toBeNull();
    expect(loanPayment(1000, 5, -3)).toBeNull();
    expect(loanPayment(1000, 5, 12.5)).toBeNull(); // months must be whole
  });
});

describe('loanTotals', () => {
  it('reports payment, total paid, and total interest consistently', () => {
    const t = loanTotals(100000, 5, 360)!;
    expect(t.payment).toBeCloseTo(536.82, 2);
    expect(t.totalPaid).toBeCloseTo(t.payment * 360, 8);
    expect(t.totalInterest).toBeCloseTo(t.totalPaid - 100000, 8);
    // textbook: ~$93,255.72 interest over the life
    expect(t.totalInterest).toBeCloseTo(93255.72, 0);
  });
  it('passes null through for invalid loans', () => {
    expect(loanTotals(0, 5, 360)).toBeNull();
  });
});

describe('amortize (FIN-01 schedule)', () => {
  it('produces a full schedule that balances to zero', () => {
    const P = 100000; const rate = 5; const n = 360;
    const s = amortize(P, rate, n)!;
    expect(s.rows).toHaveLength(360);
    const pmt = oraclePayment(P, rate, n);
    // first month: interest on the full balance, rest is principal
    expect(s.rows[0].interest).toBeCloseTo(P * (rate / 100 / 12), 8);
    expect(s.rows[0].principal).toBeCloseTo(pmt - s.rows[0].interest, 8);
    expect(s.rows[0].balance).toBeCloseTo(P - s.rows[0].principal, 8);
    // every row: payment = interest + principal, balance = prev − principal
    let bal = P;
    for (const row of s.rows) {
      expect(row.payment).toBeCloseTo(row.interest + row.principal, 8);
      bal -= row.principal;
      expect(row.balance).toBeCloseTo(Math.max(bal, 0), 8);
    }
    // final balance is (nearly) zero and principal repaid equals the loan
    expect(s.rows[n - 1].balance).toBeLessThan(0.01);
    const principalSum = s.rows.reduce((acc, r) => acc + r.principal, 0);
    expect(principalSum).toBeCloseTo(P, 6);
    expect(s.totalInterest).toBeCloseTo(s.rows.reduce((acc, r) => acc + r.interest, 0), 8);
  });
  it('shortens the term when extra payments are applied', () => {
    const base = amortize(10000, 12, 24)!;
    const extra = amortize(10000, 12, 24, 1000)!;
    expect(base.rows).toHaveLength(24);
    expect(extra.rows.length).toBeLessThan(24);
    expect(extra.rows[extra.rows.length - 1].balance).toBeLessThan(0.01);
  });
  it('rejects invalid schedules', () => {
    expect(amortize(0, 5, 360)).toBeNull();
    expect(amortize(1000, 5, 0)).toBeNull();
    expect(amortize(1000, 5, 601)).toBeNull(); // over the 600-month cap
    expect(amortize(1000, 5, 12.5)).toBeNull();
  });
});

describe('compoundGrowth (FIN-02)', () => {
  it('grows a lump sum at the monthly-compounding rate', () => {
    // $1,000 at 12%/yr compounded monthly for 1 year → 1000·1.01^12
    const g = compoundGrowth(1000, 0, 12, 1)!;
    expect(g.final).toBeCloseTo(1000 * Math.pow(1.01, 12), 8);
    expect(g.final).toBeCloseTo(1126.83, 2);
    expect(g.contributed).toBe(1000);
    expect(g.interest).toBeCloseTo(g.final - 1000, 8);
  });
  it('accounts for monthly contributions separately from growth', () => {
    const g = compoundGrowth(1000, 100, 12, 5)!;
    expect(g.contributed).toBe(1000 + 5 * 12 * 100);
    expect(g.final).toBeGreaterThan(g.contributed);
    expect(g.interest).toBeCloseTo(g.final - g.contributed, 8);
    expect(g.years).toHaveLength(5);
    // each year's contributed column grows by exactly one year of contributions
    for (let i = 1; i < g.years.length; i++) {
      expect(g.years[i].contributed - g.years[i - 1].contributed).toBe(1200);
    }
  });
  it('returns no contributions growth at 0% (pure arithmetic)', () => {
    const g = compoundGrowth(500, 100, 0, 3)!;
    expect(g.final).toBe(500 + 3 * 12 * 100);
    expect(g.interest).toBe(0);
  });
  it('rejects invalid inputs', () => {
    expect(compoundGrowth(1000, 0, 5, -1)).toBeNull();
    expect(compoundGrowth(1000, 0, 5, 201)).toBeNull(); // over the 200-year cap
    expect(compoundGrowth(1000, 0, 5, 1.5)).toBeNull(); // whole years only
    expect(compoundGrowth(-1, 0, 5, 10)).toBeNull();
    expect(compoundGrowth(0, -1, 5, 10)).toBeNull();
  });
});

describe('inflateFuture / deflateToPresent (FIN-03)', () => {
  it('compounds a price forward at the inflation rate', () => {
    expect(inflateFuture(100, 3, 10)).toBeCloseTo(100 * Math.pow(1.03, 10), 8);
    expect(inflateFuture(100, 3, 10)).toBeCloseTo(134.39, 2);
  });
  it('discounts a future price back to today', () => {
    expect(deflateToPresent(134.3916, 3, 10)).toBeCloseTo(100, 2);
  });
  it('are exact inverses', () => {
    for (const [v, r, y] of [[250, 2.5, 7], [1000, 8, 20], [9.99, 0, 5]] as const) {
      expect(deflateToPresent(inflateFuture(v, r, y)!, r, y)!).toBeCloseTo(v, 8);
    }
  });
  it('rejects invalid horizons', () => {
    expect(inflateFuture(100, 3, -1)).toBeNull();
    expect(inflateFuture(100, 3, 201)).toBeNull();
    expect(deflateToPresent(100, 3, 1.5)).toBeNull();
  });
});

describe('monthsToGoal / requiredMonthly (FIN-04)', () => {
  it('counts months with no interest', () => {
    expect(monthsToGoal(10000, 0, 500, 0)).toEqual({ months: 20, capped: false });
    expect(monthsToGoal(10001, 0, 500, 0)).toEqual({ months: 21, capped: false });
  });
  it('returns 0 months when the goal is already met', () => {
    expect(monthsToGoal(5000, 5000, 100, 5)).toEqual({ months: 0, capped: false });
    expect(monthsToGoal(5000, 9000, 100, 5)).toEqual({ months: 0, capped: false });
  });
  it('matches an independent month-by-month simulation with interest', () => {
    const target = 11000; const start = 1000; const monthly = 100; const rate = 12;
    const r = rate / 100 / 12;
    let bal = start; let m = 0;
    while (bal < target && m < 1200) { bal = bal * (1 + r) + monthly; m++; }
    expect(monthsToGoal(target, start, monthly, rate)).toEqual({ months: m, capped: false });
  });
  it('reports unreachable goals as capped', () => {
    expect(monthsToGoal(1e9, 0, 1, 0)).toEqual({ months: null, capped: true });
  });
  it('rejects invalid inputs', () => {
    expect(monthsToGoal(0, 0, 100, 5)).toEqual({ months: null, capped: false });
    expect(monthsToGoal(1000, -1, 100, 5)).toEqual({ months: null, capped: false });
    expect(monthsToGoal(1000, 0, -1, 5)).toEqual({ months: null, capped: false });
  });
  it('solves the closed-form monthly needed, exactly funding the goal', () => {
    // 0% case: plain division
    expect(requiredMonthly(10000, 0, 20, 0)).toBe(500);
    // rate case: pmt·((1+r)^n − 1)/r + start·(1+r)^n = target
    const target = 20000; const start = 2000; const months = 36; const rate = 6;
    const r = rate / 100 / 12;
    const pmt = requiredMonthly(target, start, months, rate)!;
    const growth = Math.pow(1 + r, months);
    expect(pmt * ((growth - 1) / r) + start * growth).toBeCloseTo(target, 6);
    // and the simulation agrees the goal lands within a month of the deadline
    const res = monthsToGoal(target, start, pmt, rate);
    expect(res.months).toBeLessThanOrEqual(months + 1);
  });
  it('rejects invalid inputs', () => {
    expect(requiredMonthly(0, 0, 12, 5)).toBeNull();
    expect(requiredMonthly(1000, 0, 0, 5)).toBeNull();
    expect(requiredMonthly(1000, 0, 12.5, 5)).toBeNull();
  });
});

describe('fmtMoney', () => {
  it('formats with the currency symbol and thousands separators', () => {
    expect(fmtMoney(1234.5, 'USD')).toBe('$1,234.5');
    expect(fmtMoney(1000000, 'USD')).toBe('$1,000,000');
    expect(fmtMoney(2500, 'EUR')).toBe('€2,500');
    expect(fmtMoney(2500, 'GBP')).toBe('£2,500');
  });
  it('honours the significant-digit rounding', () => {
    expect(fmtMoney(0.456789, 'USD', 4)).toBe('$0.4568');
    expect(fmtMoney(999.999, 'USD', 4)).toBe('$1,000'); // 4 sig digits rounds up past 1000
  });
  it('marks negatives and non-finite values', () => {
    expect(fmtMoney(-5, 'USD')).toBe('−$5'); // U+2212 minus, per the console style
    expect(fmtMoney(Number.NaN)).toBe('—');
    expect(fmtMoney(Number.POSITIVE_INFINITY)).toBe('—');
  });
});