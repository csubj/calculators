// FIN family: the financial-planning long tail from the calculator.net catalog.
// Bespoke pages (FIN-01..04) cover loan/amortization, compound, inflation, goal;
// everything else lands here as specs. Country-specific tax tools embed a
// simplified table and say so in a note row.
import { fmtMoney, loanTotals, compoundGrowth, amortize } from '../fin';
import { num, numOr, type Spec, type Field, type Result, type Row } from '../spec';
import type { ChartSpec } from '../chart';

const CUR: Field = { id: 'cur', label: 'Currency', type: 'select', def: 'USD', options: [['USD', '$ USD'], ['EUR', '€ EUR'], ['GBP', '£ GBP']] };
const money = (v: Record<string, string>, n: number, sig = 4): string => fmtMoney(n, (v.cur ?? 'USD') as 'USD' | 'EUR' | 'GBP', sig);

/** Monthly payment for pv at annual pct over n months; null when unsolvable. */
const pay = (pv: number, rPct: number, n: number): number | null => loanTotals(pv, rPct, n)?.payment ?? null;

/** Future value, monthly compounding, monthly end-of-month contributions. */
const fv = (pv: number, pmt: number, rPct: number, years: number): number => compoundGrowth(pv, pmt, rPct, years)?.final ?? NaN;

/** Months to pay a balance down with a fixed payment; null when unreachable. */
function payoff(bal: number, rPct: number, pmt: number): number | null {
  const i = rPct / 1200;
  if (!(bal > 0) || !Number.isFinite(pmt) || pmt <= bal * i) return null;
  let b = bal; let n = 0;
  while (n < 1200 && b > 0.005) { b = b * (1 + i) - pmt; n++; }
  return n >= 1200 ? null : n;
}

// ---------- trend charts (drawn on engine pages via chartHost) ----------

/** Amortizing-loan trend: balance drains monthly, interest piles up behind it. */
function amortChart(loan: number, rPct: number, months: number, extra = 0): ChartSpec | undefined {
  const s = amortize(loan, rPct, months, extra);
  if (!s || s.rows.length < 2) return undefined;
  let acc = 0;
  const cum = s.rows.map((r) => (acc += r.interest));
  return {
    x: s.rows.map((r) => String(r.n)),
    series: [
      { name: 'Balance', values: s.rows.map((r) => r.balance), kind: 'area', tone: 'primary' },
      { name: 'Interest paid (cum.)', values: cum, kind: 'line', tone: 'secondary' },
    ],
  };
}

/** Fixed-payment payoff trend: balance drains to zero, interest climbs. */
function payoffChart(bal: number, rPct: number, pmt: number): ChartSpec | undefined {
  const i = rPct / 1200;
  if (!(bal > 0) || !Number.isFinite(pmt) || pmt <= bal * i) return undefined;
  const bals: number[] = [bal];
  const inters: number[] = [0];
  let b = bal;
  let acc = 0;
  let n = 0;
  while (n < 1200 && b > 0.005) {
    const interest = b * i;
    b = b * (1 + i) - pmt;
    n += 1;
    acc += interest;
    bals.push(Math.max(b, 0));
    inters.push(acc);
  }
  if (n < 2) return undefined;
  return {
    x: bals.map((_, k) => String(k)),
    series: [
      { name: 'Balance', values: bals, kind: 'area', tone: 'primary' },
      { name: 'Interest paid (cum.)', values: inters, kind: 'line', tone: 'secondary' },
    ],
  };
}

/** Contribution-vs-growth trend, yearly: what you put in vs. what it becomes. */
function growthChart(initial: number, monthly: number, rPct: number, years: number): ChartSpec | undefined {
  const g = compoundGrowth(initial, monthly, rPct, years);
  if (!g || g.years.length < 1) return undefined;
  return {
    x: ['0', ...g.years.map((r) => String(r.year))],
    series: [
      { name: 'Contributed', values: [initial, ...g.years.map((r) => r.contributed)], kind: 'area', tone: 'secondary' },
      { name: 'Balance', values: [initial, ...g.years.map((r) => r.balance)], kind: 'line', tone: 'primary' },
    ],
  };
}

/** Payout-phase trend: a corpus drained at a fixed monthly payout, monthly. */
function payoutChart(corpus: number, rPct: number, months: number): ChartSpec | undefined {
  const i = rPct / 1200;
  if (!(corpus > 0) || months < 2 || months > 2400) return undefined;
  const pmt = i === 0 ? corpus / months : (corpus * i * Math.pow(1 + i, months)) / (Math.pow(1 + i, months) - 1);
  let b = corpus;
  let acc = 0;
  const bals: number[] = [corpus];
  const wds: number[] = [0];
  for (let m = 1; m <= months; m++) {
    b = b * (1 + i) - pmt;
    acc += pmt;
    bals.push(Math.max(b, 0));
    wds.push(acc);
  }
  return {
    x: bals.map((_, k) => String(k)),
    series: [
      { name: 'Corpus', values: bals, kind: 'area', tone: 'primary' },
      { name: 'Payouts taken (cum.)', values: wds, kind: 'line', tone: 'secondary' },
    ],
  };
}

/** Compound growth curve of a lump sum, sampled across the horizon. */
function lumpGrowthChart(p: number, rPct: number, y: number, c: number): ChartSpec | undefined {
  if (!(p > 0) || !(y >= 1) || !(c >= 1)) return undefined;
  const r = rPct / 100;
  const steps = Math.min(241, Math.max(2, Math.round(y) + 1));
  const xs: string[] = [];
  const ys: number[] = [];
  for (let k = 0; k < steps; k++) {
    const t = (k * y) / (steps - 1);
    xs.push(String(Math.round(t)));
    ys.push(p * (1 + r / c) ** (c * t));
  }
  return { x: xs, series: [{ name: 'Balance', values: ys, kind: 'area', tone: 'primary' }] };
}

/** Book-value line with an annual depreciation bar behind it, year by year. */
function depreciationChart(cost: number, sal: number, n: number, method: string): ChartSpec | undefined {
  if (!(cost > 0) || n < 2) return undefined;
  const xs: string[] = [];
  const dep: number[] = [];
  const book: number[] = [];
  if (method === 'db') {
    const rate = 2 / n;
    let b = cost;
    for (let k = 1; k <= n; k++) {
      const d = Math.min(b * rate, b - sal);
      b -= d;
      xs.push(String(k));
      dep.push(d);
      book.push(b);
    }
  } else {
    const d = (cost - sal) / n;
    for (let k = 1; k <= n; k++) {
      xs.push(String(k));
      dep.push(d);
      book.push(cost - d * k);
    }
  }
  return {
    x: xs,
    series: [
      { name: 'Book value', values: book, kind: 'line', tone: 'primary' },
      { name: 'Depreciation', values: dep, kind: 'bar', tone: 'secondary' },
    ],
  };
}

/** Cumulative net cash flow marching through zero: payback in one curve. */
function paybackChart(inv: number, cf: number): ChartSpec | undefined {
  if (!(inv > 0) || !(cf > 0)) return undefined;
  const years = Math.min(200, Math.ceil(inv / cf) + 1);
  if (years < 2) return undefined;
  const xs: string[] = [];
  const ys: number[] = [];
  for (let k = 0; k <= years; k++) {
    xs.push(String(k));
    ys.push(-inv + cf * k);
  }
  return {
    x: xs,
    series: [{ name: 'Cumulative net cash', values: ys, kind: 'line', tone: 'primary' }],
    aria: `Cumulative net cash flow crossing zero at about ${(inv / cf).toFixed(1)} years`,
  };
}

/** Simple-vs-compound growth over the same horizon; the chosen mode reads bright. */
function interestChart(p: number, rPct: number, y: number, c: number, mode: string): ChartSpec | undefined {
  if (!(p > 0) || !(y > 0) || !Number.isFinite(rPct) || !(c >= 1)) return undefined;
  const r = rPct / 100;
  const steps = Math.min(241, Math.max(2, Math.round(y) + 1));
  const xs: string[] = [];
  const simple: number[] = [];
  const compound: number[] = [];
  for (let k = 0; k < steps; k++) {
    const t = (k * y) / (steps - 1);
    xs.push(y >= 1 ? String(Math.round(t)) : t.toFixed(2));
    simple.push(p * (1 + r * t));
    compound.push(p * (1 + r / c) ** (c * t));
  }
  const simpleSeries = { name: 'Simple', values: simple, kind: 'line' as const, tone: mode === 'simple' ? ('primary' as const) : ('secondary' as const), dashed: mode !== 'simple' };
  const compoundSeries = { name: 'Compound', values: compound, kind: 'line' as const, tone: mode === 'compound' ? ('primary' as const) : ('secondary' as const), dashed: mode !== 'compound' };
  return { x: xs, series: [simpleSeries, compoundSeries] };
}

/** Two-balance comparison (old plan vs new), month by month. */
function compareAmortChart(a: { name: string; loan: number; rPct: number; months: number }, b: { name: string; loan: number; rPct: number; months: number }): ChartSpec | undefined {
  const sa = amortize(a.loan, a.rPct, a.months);
  const sb = amortize(b.loan, b.rPct, b.months);
  if (!sa || !sb) return undefined;
  const n = Math.max(sa.rows[sa.rows.length - 1].n, sb.rows[sb.rows.length - 1].n);
  if (n < 2) return undefined;
  const mapOf = (rows: { n: number; balance: number }[]): number[] => {
    const arr = new Array<number>(n).fill(0);
    let i = 0;
    for (let m = 1; m <= n; m++) {
      const row = rows[i];
      if (row && row.n === m) { arr[m - 1] = row.balance; i += 1; }
      else arr[m - 1] = 0; // paid off — flat at zero
    }
    return arr;
  };
  return {
    x: Array.from({ length: n }, (_, k) => String(k + 1)),
    series: [
      { name: a.name, values: mapOf(sa.rows), kind: 'line', tone: 'secondary', dashed: true },
      { name: b.name, values: mapOf(sb.rows), kind: 'area', tone: 'primary' },
    ],
  };
}

/** Accumulate then deplete: the whole retirement corpus curve, yearly. */
function retirementChart(now: number, mo: number, yrs: number, ra: number, rd: number, ry: number, corpus: number, w: number): ChartSpec | undefined {
  const accM = Math.round(yrs * 12);
  const decM = Math.round(ry * 12);
  if (accM + decM < 2 || !(corpus > 0)) return undefined;
  const i = rd / 1200;
  let bal = now;
  const xs: string[] = [];
  const ys: number[] = [];
  const push = (m: number): void => {
    xs.push(String(Math.round(m / 12) - yrs));
    ys.push(Math.max(bal, 0));
  };
  push(0);
  for (let m = 1; m <= accM + decM; m++) {
    if (m <= accM) bal = bal * (1 + ra / 1200) + mo;
    else bal = bal * (1 + i) - w;
    if (m % 12 === 0 || m === accM + decM) push(m);
  }
  return { x: xs, series: [{ name: 'Corpus', values: ys, kind: 'area', tone: 'primary' }], aria: `Retirement corpus from today through ${ry} years of withdrawals` };
}
// 2025 US federal brackets: [upper bound, marginal rate]
const BR_SINGLE: [number, number][] = [[11925, 0.1], [48475, 0.12], [103350, 0.22], [197300, 0.24], [250525, 0.32], [626350, 0.35], [Infinity, 0.37]];
const BR_MARRIED: [number, number][] = [[23850, 0.1], [96950, 0.12], [206700, 0.22], [394600, 0.24], [501050, 0.32], [751600, 0.35], [Infinity, 0.37]];
const BR_HOH: [number, number][] = [[17000, 0.1], [65100, 0.12], [103350, 0.22], [197300, 0.24], [250525, 0.32], [626350, 0.35], [Infinity, 0.37]];
const STD_DED: Record<string, number> = { single: 15000, married: 30000, hoh: 22500 };

function incomeTax(gross: number, status: string): { taxable: number; tax: number } | null {
  if (!Number.isFinite(gross) || gross < 0) return null;
  const taxable = Math.max(gross - (STD_DED[status] ?? 15000), 0);
  const br = status === 'married' ? BR_MARRIED : status === 'hoh' ? BR_HOH : BR_SINGLE;
  let tax = 0; let prev = 0;
  for (const [upper, rate] of br) {
    if (taxable <= prev) break;
    tax += (Math.min(taxable, upper) - prev) * rate;
    prev = upper;
  }
  return { taxable, tax };
}

const TAX_NOTE = '2025 US federal brackets, simplified (no state, credits, or phase-ins). Verify before filing.';

export const SPECS: Spec[] = [
  {
    id: 'mortgage', code: 'FIN-05', name: 'Mortgage calculator', family: 'fin',
    job: 'Home price and loan terms to a monthly payment with taxes and insurance.',
    fields: [CUR, { id: 'price', label: 'Home price', def: 400000 }, { id: 'down', label: 'Down payment', def: 80000 }, { id: 'rate', label: 'Rate % / yr', def: 6.5 }, { id: 'years', label: 'Years', def: 30 }, { id: 'tax', label: 'Property tax / yr', def: 4800 }, { id: 'ins', label: 'Insurance / yr', def: 1600 }],
    compute: (v) => {
      const loan = num(v, 'price') - num(v, 'down');
      const t = pay(loan, num(v, 'rate'), Math.round(num(v, 'years') * 12));
      if (!Number.isFinite(loan) || loan <= 0 || t === null) return { rows: [], err: 'Price, down payment, and term are not a valid loan.' };
      const monthly = t + (numOr(v, 'tax', 0) + numOr(v, 'ins', 0)) / 12;
      return {
        rows: [
          { k: 'Loan amount', v: money(v, loan) },
          { k: 'Principal & interest', v: money(v, t), cls: 'hl' },
          { k: 'Taxes + insurance', v: money(v, (numOr(v, 'tax', 0) + numOr(v, 'ins', 0)) / 12) },
          { k: 'Total monthly', v: money(v, monthly), cls: 'hl' },
        ],
        chart: amortChart(loan, num(v, 'rate'), Math.round(num(v, 'years') * 12)),
        note: 'PMI and HOA not included.',
      };
    },
  },
  {
    id: 'auto-loan', code: 'FIN-06', name: 'Auto loan calculator', family: 'fin',
    job: 'Car price minus down payment to a monthly car payment.',
    fields: [CUR, { id: 'price', label: 'Vehicle price', def: 30000 }, { id: 'down', label: 'Down payment', def: 5000 }, { id: 'trade', label: 'Trade-in credit', def: 0 }, { id: 'rate', label: 'Rate % / yr', def: 7 }, { id: 'years', label: 'Term (years)', def: 5 }],
    compute: (v) => {
      const loan = num(v, 'price') - num(v, 'down') - numOr(v, 'trade', 0);
      const t = pay(loan, num(v, 'rate'), Math.round(num(v, 'years') * 12));
      if (!Number.isFinite(loan) || loan <= 0 || t === null) return { rows: [], err: 'Price minus down and trade-in must be positive.' };
      const tot = loanTotals(loan, num(v, 'rate'), Math.round(num(v, 'years') * 12))!;
      return { rows: [{ k: 'Amount financed', v: money(v, loan) }, { k: 'Monthly payment', v: money(v, t), cls: 'hl' }, { k: 'Total interest', v: money(v, tot.totalInterest) }, { k: 'Total paid', v: money(v, tot.totalPaid) }], chart: amortChart(loan, num(v, 'rate'), Math.round(num(v, 'years') * 12)) };
    },
  },
  {
    id: 'interest', code: 'FIN-07', name: 'Interest calculator', family: 'fin',
    job: 'Simple or compound interest on a principal over years.',
    fields: [{ id: 'mode', label: 'Mode', type: 'select', def: 'simple', options: [['simple', 'Simple'], ['compound', 'Compound']] }, { id: 'p', label: 'Principal', def: 10000 }, { id: 'r', label: 'Rate % / yr', def: 5 }, { id: 'y', label: 'Years', def: 3 }, { id: 'c', label: 'Compounds / yr', def: 12, showIf: ['mode', 'compound'] }],
    compute: (v) => {
      const p = num(v, 'p'); const r = num(v, 'r') / 100; const y = num(v, 'y');
      if (!(p > 0) || !(y >= 0)) return { rows: [], err: 'Principal must be positive and years non-negative.' };
      if (v.mode === 'compound') {
        const c = Math.max(1, Math.round(numOr(v, 'c', 12)));
        const total = p * Math.pow(1 + r / c, c * y);
        return { rows: [{ k: 'Interest', v: money(v, total - p), cls: 'hl' }, { k: 'Total', v: money(v, total) }, { k: 'Compounding', v: `${c}/yr` }], chart: interestChart(p, num(v, 'r'), y, c, 'compound') };
      }
      return { rows: [{ k: 'Interest', v: money(v, p * r * y), cls: 'hl' }, { k: 'Total', v: money(v, p * (1 + r * y)) }], chart: interestChart(p, num(v, 'r'), y, 12, 'simple') };
    },
  },
  {
    id: 'payment', code: 'FIN-08', name: 'Payment calculator', family: 'fin',
    job: 'Loan amount, rate, and term to the fixed monthly payment.',
    fields: [CUR, { id: 'p', label: 'Loan amount', def: 20000 }, { id: 'r', label: 'Rate % / yr', def: 8 }, { id: 'y', label: 'Term (years)', def: 4 }],
    compute: (v) => {
      const t = pay(num(v, 'p'), num(v, 'r'), Math.round(num(v, 'y') * 12));
      if (t === null) return { rows: [], err: 'Loan amount must be positive and term at least a month.' };
      return { rows: [{ k: 'Monthly payment', v: money(v, t), cls: 'hl' }] };
    },
  },
  {
    id: 'retirement', code: 'FIN-09', name: 'Retirement calculator', family: 'fin',
    job: 'Years to retirement and a withdrawal phase to a monthly income.',
    fields: [CUR, { id: 'now', label: 'Saved now', def: 50000 }, { id: 'mo', label: 'Monthly savings', def: 500 }, { id: 'yrs', label: 'Years to retirement', def: 20 }, { id: 'ra', label: 'Return % (accumulation)', def: 7 }, { id: 'rd', label: 'Return % (retirement)', def: 5 }, { id: 'ry', label: 'Years in retirement', def: 25 }],
    compute: (v) => {
      const corpus = fv(numOr(v, 'now', 0), numOr(v, 'mo', 0), num(v, 'ra'), num(v, 'yrs'));
      const n = Math.round(num(v, 'ry') * 12); const i = num(v, 'rd') / 1200;
      if (!Number.isFinite(corpus) || corpus < 0 || n < 1) return { rows: [], err: 'Check the savings, term, and return fields.' };
      const monthly = i === 0 ? corpus / n : (corpus * i * Math.pow(1 + i, n)) / (Math.pow(1 + i, n) - 1);
      return { rows: [{ k: 'Corpus at retirement', v: money(v, corpus), cls: 'hl' }, { k: 'Monthly income', v: money(v, monthly), cls: 'hl' }, { k: 'Withdrawal phase', v: `${num(v, 'ry')} years` }], chart: retirementChart(numOr(v, 'now', 0), numOr(v, 'mo', 0), num(v, 'yrs'), num(v, 'ra'), num(v, 'rd'), num(v, 'ry'), corpus, monthly) };
    },
  },
  {
    id: 'investment', code: 'FIN-10', name: 'Investment calculator', family: 'fin',
    job: 'Starting amount plus monthly contributions grown at a return.',
    fields: [CUR, { id: 'i', label: 'Starting amount', def: 5000 }, { id: 'mo', label: 'Monthly contribution', def: 250 }, { id: 'r', label: 'Annual return %', def: 8 }, { id: 'y', label: 'Years', def: 15 }],
    compute: (v) => {
      const g = compoundGrowth(numOr(v, 'i', 0), numOr(v, 'mo', 0), num(v, 'r'), Math.round(num(v, 'y')));
      if (!g) return { rows: [], err: 'Years must be 0–200 and amounts non-negative.' };
      return { rows: [{ k: 'Final value', v: money(v, g.final), cls: 'hl' }, { k: 'Contributed', v: money(v, g.contributed) }, { k: 'Growth', v: money(v, g.interest) }], chart: growthChart(numOr(v, 'i', 0), numOr(v, 'mo', 0), num(v, 'r'), Math.round(num(v, 'y'))) };
    },
  },
  {
    id: 'currency', code: 'FIN-11', name: 'Currency calculator', family: 'fin',
    job: 'Convert an amount using exchange rates you type in — no live data, ever.',
    fields: [{ id: 'amount', label: 'Amount', def: 100 }, { id: 'from', label: 'Rate: 1 unit of source = X of target', def: 1.08 }, { id: 'to', label: 'Reverse rate (optional)', def: '' }],
    compute: (v) => {
      const a = num(v, 'amount'); const f = num(v, 'from');
      if (!(a >= 0) || !(f > 0)) return { rows: [], err: 'Amount must be non-negative and the rate positive.' };
      const rows: Row[] = [{ k: 'Converted', v: `${(a * f).toFixed(2)}`, cls: 'hl' }];
      if ((v.to ?? '').trim() !== '') {
        const b = num(v, 'to');
        if (b > 0) rows.push({ k: 'Reverse check', v: (a / b).toFixed(2) });
      }
      return { rows, note: 'You supply the rates; nothing is fetched. Convert both directions to sanity-check.' };
    },
  },
  {
    id: 'income-tax', code: 'FIN-12', name: 'Income tax calculator', family: 'fin',
    job: 'US federal income tax from gross pay and filing status.',
    fields: [{ id: 'status', label: 'Filing status', type: 'select', def: 'single', options: [['single', 'Single'], ['married', 'Married filing jointly'], ['hoh', 'Head of household']] }, { id: 'gross', label: 'Gross annual income', def: 75000 }, { id: 'ded', label: 'Extra deductions', def: 0 }],
    compute: (v) => {
      const t = incomeTax(num(v, 'gross'), v.status);
      if (!t) return { rows: [], err: 'Gross income must be a non-negative number.' };
      const taxable = Math.max(t.taxable - numOr(v, 'ded', 0), 0);
      const take = num(v, 'gross') - t.tax;
      return { rows: [{ k: 'Federal tax', v: money(v, t.tax), cls: 'hl' }, { k: 'Effective rate', v: `${num(v, 'gross') > 0 ? ((t.tax / num(v, 'gross')) * 100).toFixed(1) : '0'}%` }, { k: 'After tax', v: money(v, take) }], note: TAX_NOTE };
    },
  },
  {
    id: 'salary', code: 'FIN-13', name: 'Salary calculator', family: 'fin',
    job: 'Hourly wage and hours to annual salary, or the reverse.',
    fields: [{ id: 'mode', label: 'Direction', type: 'select', def: 'h2a', options: [['h2a', 'Hourly → annual'], ['a2h', 'Annual → hourly']] }, { id: 'hourly', label: 'Hourly wage', def: 30, showIf: ['mode', 'h2a'] }, { id: 'annual', label: 'Annual salary', def: 60000, showIf: ['mode', 'a2h'] }, { id: 'hw', label: 'Hours / week', def: 40 }, { id: 'wk', label: 'Weeks / year', def: 52 }],
    compute: (v) => {
      const hw = numOr(v, 'hw', 40); const wk = numOr(v, 'wk', 52);
      if (!(hw > 0) || !(wk > 0)) return { rows: [], err: 'Hours per week and weeks per year must be positive.' };
      if (v.mode === 'a2h') {
        const a = num(v, 'annual');
        if (!(a >= 0)) return { rows: [], err: 'Annual salary must be non-negative.' };
        return { rows: [{ k: 'Hourly', v: money(v, a / (hw * wk), 5), cls: 'hl' }] };
      }
      const h = num(v, 'hourly');
      if (!(h >= 0)) return { rows: [], err: 'Hourly wage must be non-negative.' };
      return { rows: [{ k: 'Annual', v: money(v, h * hw * wk), cls: 'hl' }, { k: 'Monthly', v: money(v, (h * hw * wk) / 12) }] };
    },
  },
  {
    id: 'interest-rate', code: 'FIN-14', name: 'Interest rate calculator', family: 'fin',
    job: 'Solve the annual rate a loan payment implies.',
    fields: [CUR, { id: 'p', label: 'Loan amount', def: 15000 }, { id: 'pmt', label: 'Monthly payment', def: 320 }, { id: 'y', label: 'Term (years)', def: 5 }],
    compute: (v) => {
      const p = num(v, 'p'); const pmt = num(v, 'pmt'); const n = Math.round(num(v, 'y') * 12);
      if (!(p > 0) || !(pmt > 0) || n < 1) return { rows: [], err: 'Amount, payment, and term must be positive.' };
      if (pmt * n <= p) return { rows: [], err: 'Total payments must exceed the loan amount.' };
      let lo = 0; let hi = 100;
      for (let it = 0; it < 100; it++) {
        const mid = (lo + hi) / 2;
        const t = pay(p, mid, n);
        if (t === null) { hi = mid; continue; }
        if (t < pmt) lo = mid; else hi = mid;
      }
      const r = (lo + hi) / 2;
      return { rows: [{ k: 'Approximate APR', v: `${r.toFixed(2)}%`, cls: 'hl' }, { k: 'Total paid', v: money(v, pmt * n) }] };
    },
  },
  {
    id: 'sales-tax', code: 'FIN-15', name: 'Sales tax calculator', family: 'fin',
    job: 'Add a sales tax rate to a price, or strip it back out.',
    fields: [{ id: 'mode', label: 'Direction', type: 'select', def: 'add', options: [['add', 'Add tax to price'], ['sub', 'Remove tax from total']] }, { id: 'amount', label: 'Amount', def: 100 }, { id: 'rate', label: 'Tax rate %', def: 7 }],
    compute: (v) => {
      const a = num(v, 'amount'); const r = num(v, 'rate') / 100;
      if (!(a >= 0) || !(r >= 0)) return { rows: [], err: 'Amount and rate must be non-negative.' };
      if (v.mode === 'sub') {
        const net = a / (1 + r);
        return { rows: [{ k: 'Net (pre-tax)', v: money(v, net), cls: 'hl' }, { k: 'Tax portion', v: money(v, a - net) }] };
      }
      return { rows: [{ k: 'Tax', v: money(v, a * r), cls: 'hl' }, { k: 'Total', v: money(v, a * (1 + r)) }] };
    },
  },
  {
    id: 'house-affordability', code: 'FIN-16', name: 'House affordability', family: 'fin',
    job: 'Income and debts to the loan a lender would carry and a price you could buy.',
    fields: [CUR, { id: 'inc', label: 'Gross monthly income', def: 8000 }, { id: 'debt', label: 'Monthly debts', def: 900 }, { id: 'rate', label: 'Rate % / yr', def: 6.5 }, { id: 'y', label: 'Years', def: 30 }, { id: 'dp', label: 'Down payment %', def: 20 }, { id: 'front', label: 'Front-end % of income', def: 28 }],
    compute: (v) => {
      const inc = num(v, 'inc'); const n = Math.round(num(v, 'y') * 12); const i = num(v, 'rate') / 1200;
      if (!(inc > 0) || n < 1) return { rows: [], err: 'Income must be positive and term at least a month.' };
      const maxPay = inc * (numOr(v, 'front', 28) / 100) - numOr(v, 'debt', 0);
      if (maxPay <= 0 || i < 0) return { rows: [], err: 'Debts plus the front-end cap leave no payment room.' };
      const loan = i === 0 ? maxPay * n : (maxPay * (1 - Math.pow(1 + i, -n))) / i;
      const dpPct = numOr(v, 'dp', 20) / 100;
      const price = dpPct > 0 ? loan / (1 - dpPct) : loan;
      return { rows: [{ k: 'Max loan', v: money(v, loan), cls: 'hl' }, { k: 'Approx. max price', v: money(v, price), cls: 'hl' }, { k: 'Down payment', v: money(v, price - loan) }] };
    },
  },
  {
    id: 'rent', code: 'FIN-17', name: 'Rent calculator', family: 'fin',
    job: 'The 30%-of-income rule and what a rent really costs over a lease.',
    fields: [CUR, { id: 'inc', label: 'Monthly income', def: 5000 }, { id: 'rent', label: 'Rent / month', def: 1800 }, { id: 'y', label: 'Lease (years)', def: 1 }],
    compute: (v) => {
      const inc = num(v, 'inc'); const rent = num(v, 'rent'); const n = Math.max(1, Math.round(numOr(v, 'y', 1) * 12));
      if (!(inc >= 0) || !(rent >= 0)) return { rows: [], err: 'Income and rent must be non-negative.' };
      return { rows: [{ k: 'Income share', v: `${inc > 0 ? ((rent / inc) * 100).toFixed(1) : '—'}%`, cls: 'hl' }, { k: '30% cap says', v: money(v, inc * 0.3) }, { k: 'Lease total', v: money(v, rent * n) }] };
    },
  },
  {
    id: 'marriage-tax', code: 'FIN-18', name: 'Marriage tax calculator', family: 'fin',
    job: 'What two single filers owe versus filing jointly.',
    fields: [{ id: 'a', label: 'Income A', def: 60000 }, { id: 'b', label: 'Income B', def: 90000 }],
    compute: (v) => {
      const a = num(v, 'a'); const b = num(v, 'b');
      if (a < 0 || b < 0) return { rows: [], err: 'Both incomes must be non-negative.' };
      const sa = incomeTax(a, 'single')!; const sb = incomeTax(b, 'single')!; const jm = incomeTax(a + b, 'married')!;
      const separate = sa.tax + sb.tax;
      return { rows: [{ k: 'Two singles', v: money(v, separate) }, { k: 'Joint', v: money(v, jm.tax), cls: 'hl' }, { k: 'Difference', v: money(v, jm.tax - separate) }], note: TAX_NOTE };
    },
  },
  {
    id: 'estate-tax', code: 'FIN-19', name: 'Estate tax calculator', family: 'fin',
    job: 'US federal estate tax above the 2025 exemption, top-rate simplified.',
    fields: [CUR, { id: 'estate', label: 'Estate value', def: 20000000 }, { id: 'ded', label: 'Deductions & exclusions', def: 2000000 }],
    compute: (v) => {
      const e = num(v, 'estate'); const d = numOr(v, 'ded', 0);
      if (!(e >= 0)) return { rows: [], err: 'Estate value must be non-negative.' };
      const exempt = 13610000;
      const taxable = Math.max(e - d - exempt, 0);
      const tax = taxable * 0.4;
      return { rows: [{ k: 'Taxable estate', v: money(v, taxable), cls: taxable > 0 ? 'hl' : '' }, { k: 'Federal estate tax', v: money(v, tax), cls: 'hl' }], note: '2025 exemption $13.61M, flat 40% top-rate simplification. Verify with a professional.' };
    },
  },
  {
    id: 'pension', code: 'FIN-20', name: 'Pension calculator', family: 'fin',
    job: 'Defined-benefit pension from years, final pay, and a multiplier.',
    fields: [CUR, { id: 'yrs', label: 'Years of service', def: 25 }, { id: 'final', label: 'Final average salary', def: 70000 }, { id: 'mult', label: 'Multiplier %', def: 1.5 }],
    compute: (v) => {
      const yrs = num(v, 'yrs'); const f = num(v, 'final'); const mlt = num(v, 'mult') / 100;
      if (!(yrs > 0) || !(f >= 0) || !(mlt >= 0)) return { rows: [], err: 'Years positive, salary and multiplier non-negative.' };
      const monthly = (f * mlt * yrs) / 12;
      return { rows: [{ k: 'Monthly pension', v: money(v, monthly), cls: 'hl' }, { k: 'Annual', v: money(v, monthly * 12) }] };
    },
  },
  {
    id: 'social-security', code: 'FIN-21', name: 'Social Security calculator', family: 'fin',
    job: 'Claiming age against the standard SSA reduction/increase factors.',
    fields: [CUR, { id: 'p', label: 'Benefit at full age (67)', def: 2500 }, { id: 'age', label: 'Claiming age', type: 'select', def: '62', options: [['62', '62'], ['63', '63'], ['64', '64'], ['65', '65'], ['66', '66'], ['67', '67'], ['68', '68'], ['69', '69'], ['70', '70']] }],
    compute: (v) => {
      const p = num(v, 'p');
      if (!(p >= 0)) return { rows: [], err: 'Benefit must be non-negative.' };
      const factors: Record<string, number> = { '62': 0.7, '63': 0.75, '64': 0.8, '65': 0.8667, '66': 0.9333, '67': 1, '68': 1.08, '69': 1.16, '70': 1.24 };
      const f = factors[v.age] ?? 1;
      return { rows: [{ k: 'Monthly benefit', v: money(v, p * f), cls: 'hl' }, { k: 'Factor vs FRA', v: `${(f * 100).toFixed(1)}%` }], note: 'Standard SSA factors; your statement governs.' };
    },
  },
  {
    id: 'annuity', code: 'FIN-22', name: 'Annuity calculator', family: 'fin',
    job: 'Monthly deposits during the accumulation phase to a corpus.',
    fields: [CUR, { id: 'mo', label: 'Monthly deposit', def: 500 }, { id: 'y', label: 'Years', def: 15 }, { id: 'r', label: 'Annual return %', def: 6 }],
    compute: (v) => {
      const g = compoundGrowth(0, numOr(v, 'mo', 0), num(v, 'r'), Math.round(num(v, 'y')));
      if (!g) return { rows: [], err: 'Years must be 0–200.' };
      return { rows: [{ k: 'Corpus', v: money(v, g.final), cls: 'hl' }, { k: 'Deposited', v: money(v, g.contributed) }], chart: growthChart(0, numOr(v, 'mo', 0), num(v, 'r'), Math.round(num(v, 'y'))) };
    },
  },
  {
    id: 'annuity-payout', code: 'FIN-23', name: 'Annuity payout calculator', family: 'fin',
    job: 'A corpus drained over fixed years to a monthly payout.',
    fields: [CUR, { id: 'c', label: 'Corpus', def: 400000 }, { id: 'y', label: 'Payout years', def: 20 }, { id: 'r', label: 'Return % / yr', def: 4 }],
    compute: (v) => {
      const c = num(v, 'c'); const n = Math.round(num(v, 'y') * 12); const i = num(v, 'r') / 1200;
      if (!(c > 0) || n < 1) return { rows: [], err: 'Corpus positive, payout years at least a month.' };
      const p = i === 0 ? c / n : (c * i * Math.pow(1 + i, n)) / (Math.pow(1 + i, n) - 1);
      return { rows: [{ k: 'Monthly payout', v: money(v, p), cls: 'hl' }, { k: 'Total paid out', v: money(v, p * n) }], chart: payoutChart(c, num(v, 'r'), n) };
    },
  },
  {
    id: 'credit-card', code: 'FIN-24', name: 'Credit card calculator', family: 'fin',
    job: 'Balance and minimum-ish payment to payoff time and interest.',
    fields: [CUR, { id: 'bal', label: 'Balance', def: 6000 }, { id: 'r', label: 'APR %', def: 22 }, { id: 'pmt', label: 'Monthly payment', def: 200 }],
    compute: (v) => {
      const n = payoff(num(v, 'bal'), num(v, 'r'), num(v, 'pmt'));
      if (n === null) return { rows: [], err: 'Payment must beat the monthly interest or the balance never clears.' };
      return { rows: [{ k: 'Payoff time', v: `${n} months (~${(n / 12).toFixed(1)} yrs)`, cls: 'hl' }], chart: payoffChart(num(v, 'bal'), num(v, 'r'), num(v, 'pmt')) };
    },
  },
  {
    id: 'credit-card-payoff', code: 'FIN-25', name: 'Credit card payoff', family: 'fin',
    job: 'Same payoff question with the interest total spelled out.',
    fields: [CUR, { id: 'bal', label: 'Balance', def: 6000 }, { id: 'r', label: 'APR %', def: 22 }, { id: 'pmt', label: 'Monthly payment', def: 200 }],
    compute: (v) => {
      const n = payoff(num(v, 'bal'), num(v, 'r'), num(v, 'pmt'));
      if (n === null) return { rows: [], err: 'Payment must beat the monthly interest or the balance never clears.' };
      return { rows: [{ k: 'Months', v: String(n), cls: 'hl' }, { k: 'Interest paid', v: money(v, num(v, 'pmt') * n - num(v, 'bal')) }], chart: payoffChart(num(v, 'bal'), num(v, 'r'), num(v, 'pmt')) };
    },
  },
  {
    id: 'debt-payoff', code: 'FIN-26', name: 'Debt payoff calculator', family: 'fin',
    job: 'One debt: months to clear it at a fixed payment.',
    fields: [CUR, { id: 'bal', label: 'Debt balance', def: 12000 }, { id: 'r', label: 'APR %', def: 14 }, { id: 'pmt', label: 'Monthly payment', def: 350 }],
    compute: (v) => {
      const n = payoff(num(v, 'bal'), num(v, 'r'), num(v, 'pmt'));
      if (n === null) return { rows: [], err: 'Payment must exceed the monthly interest.' };
      return { rows: [{ k: 'Months to clear', v: String(n), cls: 'hl' }, { k: 'Total interest', v: money(v, num(v, 'pmt') * n - num(v, 'bal')) }], chart: payoffChart(num(v, 'bal'), num(v, 'r'), num(v, 'pmt')) };
    },
  },
  {
    id: 'debt-consolidation', code: 'FIN-27', name: 'Debt consolidation', family: 'fin',
    job: 'Rolling debts into one loan: new payment versus what you pay now.',
    fields: [CUR, { id: 'total', label: 'Total debt', def: 25000 }, { id: 'now', label: 'Current monthly payments', def: 800 }, { id: 'r', label: 'New rate %', def: 11 }, { id: 'y', label: 'New term (years)', def: 5 }],
    compute: (v) => {
      const t = pay(num(v, 'total'), num(v, 'r'), Math.round(num(v, 'y') * 12));
      const now = numOr(v, 'now', 0);
      if (t === null) return { rows: [], err: 'Total debt and term must be positive.' };
      return { rows: [{ k: 'New payment', v: money(v, t), cls: 'hl' }, { k: 'Now paying', v: money(v, now) }, { k: 'Monthly delta', v: money(v, t - now) }] };
    },
  },
  {
    id: 'repayment', code: 'FIN-28', name: 'Repayment calculator', family: 'fin',
    job: 'How long a balance lasts at a fixed payment.',
    fields: [CUR, { id: 'bal', label: 'Balance', def: 20000 }, { id: 'r', label: 'Rate % / yr', def: 9 }, { id: 'pmt', label: 'Monthly payment', def: 450 }],
    compute: (v) => {
      const n = payoff(num(v, 'bal'), num(v, 'r'), num(v, 'pmt'));
      if (n === null) return { rows: [], err: 'Payment must exceed the monthly interest.' };
      return { rows: [{ k: 'Months', v: String(n), cls: 'hl' }], chart: payoffChart(num(v, 'bal'), num(v, 'r'), num(v, 'pmt')) };
    },
  },
  {
    id: 'student-loan', code: 'FIN-29', name: 'Student loan calculator', family: 'fin',
    job: 'Loan balance, rate, and standard term to a monthly payment.',
    fields: [CUR, { id: 'bal', label: 'Balance', def: 30000 }, { id: 'r', label: 'Rate % / yr', def: 6.5 }, { id: 'y', label: 'Repayment years', def: 10 }],
    compute: (v) => {
      const t = pay(num(v, 'bal'), num(v, 'r'), Math.round(num(v, 'y') * 12));
      if (t === null) return { rows: [], err: 'Balance must be positive and term at least a month.' };
      return { rows: [{ k: 'Monthly payment', v: money(v, t), cls: 'hl' }, { k: 'Total repaid', v: money(v, t * Math.round(num(v, 'y') * 12)) }], chart: amortChart(num(v, 'bal'), num(v, 'r'), Math.round(num(v, 'y') * 12)) };
    },
  },
  {
    id: 'college-cost', code: 'FIN-30', name: 'College cost calculator', family: 'fin',
    job: 'Today’s tuition grown by an education-inflation rate across four years.',
    fields: [CUR, { id: 'cost', label: 'Current yearly cost', def: 25000 }, { id: 'y', label: 'Years until start', def: 8 }, { id: 'inf', label: 'Education inflation % / yr', def: 5 }],
    compute: (v) => {
      const c = num(v, 'cost'); const g = 1 + num(v, 'inf') / 100; const n = Math.round(num(v, 'y'));
      if (!(c >= 0) || n < 0) return { rows: [], err: 'Cost non-negative, years non-negative.' };
      const years = [0, 1, 2, 3].map((k) => c * Math.pow(g, n + k));
      const total = years.reduce((s, x) => s + x, 0);
      return { rows: [{ k: 'Cost at start', v: money(v, years[0]), cls: 'hl' }, { k: 'Four-year total', v: money(v, total), cls: 'hl' }], list: { head: ['Year', 'Cost'], rows: years.map((x, i) => [`+${i}`, x.toFixed(0)]) }, chart: { x: years.map((_, i) => `Y+${i}`), series: [{ name: 'Yearly cost', values: years, kind: 'bar', tone: 'primary' }], aria: 'Projected yearly college cost, four years' } };
    },
  },
  {
    id: 'simple-interest', code: 'FIN-31', name: 'Simple interest calculator', family: 'fin',
    job: 'Principal × rate × time, no compounding.',
    fields: [CUR, { id: 'p', label: 'Principal', def: 10000 }, { id: 'r', label: 'Rate % / yr', def: 4 }, { id: 'y', label: 'Years', def: 3 }],
    compute: (v) => {
      const p = num(v, 'p'); const i = p * (num(v, 'r') / 100) * num(v, 'y');
      if (!(p >= 0)) return { rows: [], err: 'Principal must be non-negative.' };
      return { rows: [{ k: 'Interest', v: money(v, i), cls: 'hl' }, { k: 'Total', v: money(v, p + i) }] };
    },
  },
  {
    id: 'cd', code: 'FIN-32', name: 'CD calculator', family: 'fin',
    job: 'A certificate deposit compounding at a fixed APY-like rate.',
    fields: [CUR, { id: 'dep', label: 'Deposit', def: 10000 }, { id: 'r', label: 'APR %', def: 4.5 }, { id: 'y', label: 'Years', def: 3 }, { id: 'c', label: 'Compounds / yr', def: 12 }],
    compute: (v) => {
      const d = num(v, 'dep'); const r = num(v, 'r') / 100; const y = num(v, 'y'); const c = Math.max(1, Math.round(numOr(v, 'c', 12)));
      if (!(d > 0) || !(y >= 0)) return { rows: [], err: 'Deposit positive, years non-negative.' };
      const total = d * Math.pow(1 + r / c, c * y);
      return { rows: [{ k: 'Maturity value', v: money(v, total), cls: 'hl' }, { k: 'Interest', v: money(v, total - d) }], chart: lumpGrowthChart(d, num(v, 'r'), y, c) };
    },
  },
  {
    id: 'bond', code: 'FIN-33', name: 'Bond calculator', family: 'fin',
    job: 'Face value and coupon discounted at a yield to a price.',
    fields: [CUR, { id: 'face', label: 'Face value', def: 1000 }, { id: 'cp', label: 'Coupon % / yr', def: 5 }, { id: 'y', label: 'Years', def: 5 }, { id: 'ytm', label: 'Yield % / yr', def: 6 }],
    compute: (v) => {
      const face = num(v, 'face'); const cp = num(v, 'cp') / 100; const n = Math.round(num(v, 'y')); const y = num(v, 'ytm') / 100;
      if (!(face > 0) || n < 1 || y < 0) return { rows: [], err: 'Face positive, years at least one, yield non-negative.' };
      const pv = (face * cp / y === 0 ? face * cp * n : (face * cp / y) * (1 - Math.pow(1 + y, -n))) + face / Math.pow(1 + y, n);
      return { rows: [{ k: 'Price', v: money(v, pv, 5), cls: 'hl' }, { k: 'Discount / premium', v: money(v, pv - face) }] };
    },
  },
  {
    id: 'mutual-fund', code: 'FIN-34', name: 'Mutual fund calculator', family: 'fin',
    job: 'Dollar-cost averaging into a fund at an average annual return.',
    fields: [CUR, { id: 'i', label: 'Initial lump sum', def: 0 }, { id: 'mo', label: 'Monthly amount', def: 300 }, { id: 'r', label: 'Avg annual return %', def: 8 }, { id: 'y', label: 'Years', def: 10 }],
    compute: (v) => {
      const g = compoundGrowth(numOr(v, 'i', 0), numOr(v, 'mo', 0), num(v, 'r'), Math.round(num(v, 'y')));
      if (!g) return { rows: [], err: 'Years must be 0–200.' };
      return { rows: [{ k: 'Final value', v: money(v, g.final), cls: 'hl' }, { k: 'Invested', v: money(v, g.contributed) }, { k: 'Growth', v: money(v, g.interest) }], chart: growthChart(numOr(v, 'i', 0), numOr(v, 'mo', 0), num(v, 'r'), Math.round(num(v, 'y'))) };
    },
  },
  {
    id: 'roth-ira', code: 'FIN-35', name: 'Roth IRA calculator', family: 'fin',
    job: 'Tax-free growth of annual Roth contributions.',
    fields: [CUR, { id: 'mo', label: 'Contribution / yr', def: 7000 }, { id: 'r', label: 'Return % / yr', def: 8 }, { id: 'y', label: 'Years', def: 30 }],
    compute: (v) => {
      const g = compoundGrowth(0, numOr(v, 'mo', 0) / 12, num(v, 'r'), Math.round(num(v, 'y')));
      if (!g) return { rows: [], err: 'Years must be 0–200.' };
      return { rows: [{ k: 'Final value', v: money(v, g.final), cls: 'hl' }, { k: 'Contributed', v: money(v, g.contributed) }], chart: growthChart(0, numOr(v, 'mo', 0) / 12, num(v, 'r'), Math.round(num(v, 'y'))), note: '2025 limit $7,000 ($8,000 if 50+). Tax-free at 59½.' };
    },
  },
  {
    id: 'ira', code: 'FIN-36', name: 'IRA calculator', family: 'fin',
    job: 'Pre-tax growth of annual IRA contributions.',
    fields: [CUR, { id: 'mo', label: 'Contribution / yr', def: 7000 }, { id: 'r', label: 'Return % / yr', def: 7 }, { id: 'y', label: 'Years', def: 30 }],
    compute: (v) => {
      const g = compoundGrowth(0, numOr(v, 'mo', 0) / 12, num(v, 'r'), Math.round(num(v, 'y')));
      if (!g) return { rows: [], err: 'Years must be 0–200.' };
      return { rows: [{ k: 'Final value (pre-tax)', v: money(v, g.final), cls: 'hl' }, { k: 'Contributed', v: money(v, g.contributed) }], chart: growthChart(0, numOr(v, 'mo', 0) / 12, num(v, 'r'), Math.round(num(v, 'y'))), note: '2025 limit $7,000 ($8,000 if 50+). Taxes on withdrawal.' };
    },
  },
  {
    id: 'rmd', code: 'FIN-37', name: 'RMD calculator', family: 'fin',
    job: 'Minimum distribution from an IRA at the 73 uniform lifetime factor.',
    fields: [CUR, { id: 'bal', label: 'IRA balance', def: 500000 }],
    compute: (v) => {
      const b = num(v, 'bal');
      if (!(b >= 0)) return { rows: [], err: 'Balance must be non-negative.' };
      return { rows: [{ k: 'First RMD year factor', v: '1 / 26.5 (age 73)' }, { k: 'Estimated RMD', v: money(v, b / 26.5), cls: 'hl' }], note: 'Uniform lifetime factor at 73; your plan’s table may differ.' };
    },
  },
  {
    id: 'vat', code: 'FIN-38', name: 'VAT calculator', family: 'fin',
    job: 'Add or remove value-added tax at a rate.',
    fields: [{ id: 'mode', label: 'Direction', type: 'select', def: 'add', options: [['add', 'Net → gross'], ['sub', 'Gross → net']] }, { id: 'amount', label: 'Amount', def: 100 }, { id: 'rate', label: 'VAT %', def: 20 }],
    compute: (v) => {
      const a = num(v, 'amount'); const r = num(v, 'rate') / 100;
      if (!(a >= 0) || !(r >= 0)) return { rows: [], err: 'Amount and rate non-negative.' };
      if (v.mode === 'sub') { const net = a / (1 + r); return { rows: [{ k: 'Net', v: money(v, net, 5), cls: 'hl' }, { k: 'VAT', v: money(v, a - net) }] }; }
      return { rows: [{ k: 'Gross', v: money(v, a * (1 + r), 5), cls: 'hl' }, { k: 'VAT', v: money(v, a * r) }] };
    },
  },
  {
    id: 'cash-back', code: 'FIN-39', name: 'Cash-back calculator', family: 'fin',
    job: 'What a cash-back rate returns on a purchase.',
    fields: [CUR, { id: 'amt', label: 'Purchase amount', def: 1000 }, { id: 'pct', label: 'Cash-back %', def: 2 }],
    compute: (v) => {
      const a = num(v, 'amt'); const p = num(v, 'pct') / 100;
      if (!(a >= 0) || !(p >= 0)) return { rows: [], err: 'Amount and rate non-negative.' };
      return { rows: [{ k: 'Cash back', v: money(v, a * p), cls: 'hl' }] };
    },
  },
  {
    id: 'auto-lease', code: 'FIN-40', name: 'Auto lease calculator', family: 'fin',
    job: 'Depreciation plus a finance charge to a monthly lease payment.',
    fields: [CUR, { id: 'cap', label: 'Capitalized cost', def: 35000 }, { id: 'res', label: 'Residual value %', def: 55 }, { id: 'mf', label: 'Money factor', def: 0.00125 }, { id: 'mo', label: 'Lease months', def: 36 }, { id: 'rc', label: 'Residual cash (rebates)', def: 0 }],
    compute: (v) => {
      const cap = num(v, 'cap'); const res = cap * (numOr(v, 'res', 55) / 100); const n = Math.round(num(v, 'mo')); const mf = numOr(v, 'mf', 0); const rc = numOr(v, 'rc', 0);
      if (!(cap > 0) || n < 1 || res < 0) return { rows: [], err: 'Cost positive, months positive, residual non-negative.' };
      const dep = (cap - res) / n; const finance = mf * (cap + res);
      const netCap = cap - rc;
      const depNet = (netCap - res) / n;
      return { rows: [{ k: 'Monthly payment', v: money(v, depNet + finance + rc / n, 5), cls: 'hl' }, { k: 'Depreciation part', v: money(v, depNet + rc / n) }, { k: 'Finance charge', v: money(v, finance) }] };
    },
  },
  {
    id: 'depreciation', code: 'FIN-41', name: 'Depreciation calculator', family: 'fin',
    job: 'Straight-line or declining-balance book value, year by year.',
    fields: [CUR, { id: 'cost', label: 'Cost', def: 50000 }, { id: 'salvage', label: 'Salvage value', def: 10000 }, { id: 'y', label: 'Useful life (years)', def: 5 }, { id: 'method', label: 'Method', type: 'select', def: 'sl', options: [['sl', 'Straight line'], ['db', 'Double declining']] }],
    compute: (v) => {
      const cost = num(v, 'cost'); const sal = numOr(v, 'salvage', 0); const n = Math.round(num(v, 'y'));
      if (!(cost > 0) || n < 1 || sal < 0 || sal >= cost) return { rows: [], err: 'Cost positive, life at least a year, salvage below cost.' };
      const rows: (string | number)[][] = [];
      if (v.method === 'db') {
        const rate = 2 / n; let b = cost;
        for (let k = 1; k <= n; k++) { const d = Math.min(b * rate, b - sal); b -= d; rows.push([k, d.toFixed(0), b.toFixed(0)]); }
      } else {
        const d = (cost - sal) / n;
        for (let k = 1; k <= n; k++) rows.push([k, d.toFixed(0), (cost - d * k).toFixed(0)]);
      }
      return { rows: [{ k: 'Method', v: v.method === 'db' ? 'Double declining' : 'Straight line' }], list: { head: ['Year', 'Depreciation', 'Book value'], rows }, chart: depreciationChart(cost, sal, n, v.method ?? 'sl') };
    },
  },
  {
    id: 'average-return', code: 'FIN-42', name: 'Average return calculator', family: 'fin',
    job: 'Simple average versus CAGR between two values over years.',
    fields: [{ id: 'start', label: 'Start value', def: 10000 }, { id: 'end', label: 'End value', def: 16000 }, { id: 'y', label: 'Years', def: 4 }],
    compute: (v) => {
      const s = num(v, 'start'); const e = num(v, 'end'); const y = num(v, 'y');
      if (!(s > 0) || !(y > 0)) return { rows: [], err: 'Start and years must be positive.' };
      const cagr = (Math.pow(e / s, 1 / y) - 1) * 100;
      return { rows: [{ k: 'CAGR', v: `${cagr.toFixed(2)}%`, cls: 'hl' }, { k: 'Total change', v: `${(((e - s) / s) * 100).toFixed(1)}%` }] };
    },
  },
  {
    id: 'margin', code: 'FIN-43', name: 'Margin calculator', family: 'fin',
    job: 'Profit margin and markup between cost and price.',
    fields: [CUR, { id: 'cost', label: 'Cost', def: 60 }, { id: 'price', label: 'Price', def: 100 }],
    compute: (v) => {
      const c = num(v, 'cost'); const p = num(v, 'price');
      if (!(c > 0) || !(p >= 0)) return { rows: [], err: 'Cost must be positive.' };
      return { rows: [{ k: 'Margin %', v: `${(((p - c) / p) * 100).toFixed(1)}%`, cls: 'hl' }, { k: 'Markup %', v: `${(((p - c) / c) * 100).toFixed(1)}%` }, { k: 'Profit', v: money(v, p - c) }] };
    },
  },
  {
    id: 'discount', code: 'FIN-44', name: 'Discount calculator', family: 'fin',
    job: 'Percent off a price: final price and savings.',
    fields: [CUR, { id: 'p', label: 'Original price', def: 120 }, { id: 'd', label: 'Discount %', def: 25 }],
    compute: (v) => {
      const p = num(v, 'p'); const d = num(v, 'd') / 100;
      if (!(p >= 0) || !(d >= 0)) return { rows: [], err: 'Price and discount non-negative.' };
      return { rows: [{ k: 'Final price', v: money(v, p * (1 - d)), cls: 'hl' }, { k: 'You save', v: money(v, p * d) }] };
    },
  },
  {
    id: 'percent-off', code: 'FIN-45', name: 'Percent-off calculator', family: 'fin',
    job: 'The same percent-off question, phrased the shop way.',
    fields: [CUR, { id: 'p', label: 'Original price', def: 80 }, { id: 'off', label: 'Percent off', def: 15 }],
    compute: (v) => {
      const p = num(v, 'p'); const d = num(v, 'off') / 100;
      if (!(p >= 0) || d < 0 || d > 1) return { rows: [], err: 'Price non-negative, percent off between 0 and 100.' };
      return { rows: [{ k: 'Sale price', v: money(v, p * (1 - d)), cls: 'hl' }, { k: 'Savings', v: money(v, p * d) }] };
    },
  },
  {
    id: 'business-loan', code: 'FIN-46', name: 'Business loan calculator', family: 'fin',
    job: 'A loan for the business: payment, interest, total.',
    fields: [CUR, { id: 'p', label: 'Loan amount', def: 100000 }, { id: 'r', label: 'Rate % / yr', def: 9 }, { id: 'y', label: 'Term (years)', def: 7 }],
    compute: (v) => {
      const t = pay(num(v, 'p'), num(v, 'r'), Math.round(num(v, 'y') * 12));
      if (t === null) return { rows: [], err: 'Amount positive, term at least a month.' };
      return { rows: [{ k: 'Monthly payment', v: money(v, t), cls: 'hl' }, { k: 'Total interest', v: money(v, t * Math.round(num(v, 'y') * 12) - num(v, 'p')) }], chart: amortChart(num(v, 'p'), num(v, 'r'), Math.round(num(v, 'y') * 12)) };
    },
  },
  {
    id: 'personal-loan', code: 'FIN-47', name: 'Personal loan calculator', family: 'fin',
    job: 'A personal loan: payment and total interest.',
    fields: [CUR, { id: 'p', label: 'Loan amount', def: 10000 }, { id: 'r', label: 'Rate % / yr', def: 12 }, { id: 'y', label: 'Term (years)', def: 3 }],
    compute: (v) => {
      const t = pay(num(v, 'p'), num(v, 'r'), Math.round(num(v, 'y') * 12));
      if (t === null) return { rows: [], err: 'Amount positive, term at least a month.' };
      return { rows: [{ k: 'Monthly payment', v: money(v, t), cls: 'hl' }, { k: 'Total interest', v: money(v, t * Math.round(num(v, 'y') * 12) - num(v, 'p')) }], chart: amortChart(num(v, 'p'), num(v, 'r'), Math.round(num(v, 'y') * 12)) };
    },
  },
  {
    id: 'boat-loan', code: 'FIN-48', name: 'Boat loan calculator', family: 'fin',
    job: 'Financing a boat: payment and total interest.',
    fields: [CUR, { id: 'p', label: 'Loan amount', def: 40000 }, { id: 'r', label: 'Rate % / yr', def: 7.5 }, { id: 'y', label: 'Term (years)', def: 10 }],
    compute: (v) => {
      const t = pay(num(v, 'p'), num(v, 'r'), Math.round(num(v, 'y') * 12));
      if (t === null) return { rows: [], err: 'Amount positive, term at least a month.' };
      return { rows: [{ k: 'Monthly payment', v: money(v, t), cls: 'hl' }, { k: 'Total interest', v: money(v, t * Math.round(num(v, 'y') * 12) - num(v, 'p')) }], chart: amortChart(num(v, 'p'), num(v, 'r'), Math.round(num(v, 'y') * 12)) };
    },
  },
  {
    id: 'debt-ratio', code: 'FIN-49', name: 'Debt-to-income ratio', family: 'fin',
    job: 'Monthly debts over gross income, with the lender thresholds.',
    fields: [{ id: 'debt', label: 'Monthly debt payments', def: 1400 }, { id: 'inc', label: 'Gross monthly income', def: 6000 }],
    compute: (v) => {
      const d = num(v, 'debt'); const i = num(v, 'inc');
      if (!(i > 0) || d < 0) return { rows: [], err: 'Income must be positive, debts non-negative.' };
      const dti = (d / i) * 100;
      return { rows: [{ k: 'DTI', v: `${dti.toFixed(1)}%`, cls: dti > 43 ? 'err' : 'hl' }, { k: 'Verdict', v: dti <= 36 ? 'within the 36% guide' : dti <= 43 ? 'lender ceiling is 43%' : 'over the 43% ceiling' }] };
    },
  },
  {
    id: 'real-estate', code: 'FIN-50', name: 'Real estate calculator', family: 'fin',
    job: 'Rent and expenses to net operating income and cap rate.',
    fields: [CUR, { id: 'price', label: 'Property price', def: 350000 }, { id: 'rent', label: 'Monthly rent', def: 2200 }, { id: 'exp', label: 'Monthly expenses', def: 700 }],
    compute: (v) => {
      const p = num(v, 'price'); const r = num(v, 'rent'); const e = numOr(v, 'exp', 0);
      if (!(p > 0)) return { rows: [], err: 'Price must be positive.' };
      const noi = (r - e) * 12;
      return { rows: [{ k: 'NOI / yr', v: money(v, noi), cls: 'hl' }, { k: 'Cap rate', v: `${((noi / p) * 100).toFixed(2)}%` }, { k: 'Gross yield', v: `${(((r * 12) / p) * 100).toFixed(2)}%` }] };
    },
  },
  {
    id: 'take-home-pay', code: 'FIN-51', name: 'Take-home pay', family: 'fin',
    job: 'Gross pay minus a flat tax rate to what actually lands.',
    fields: [CUR, { id: 'gross', label: 'Gross annual pay', def: 70000 }, { id: 'tax', label: 'Flat tax % (fed+state)', def: 22 }, { id: 'fica', label: 'FICA %', def: 7.65 }],
    compute: (v) => {
      const g = num(v, 'gross');
      if (!(g >= 0)) return { rows: [], err: 'Gross pay must be non-negative.' };
      const take = g * (1 - (num(v, 'tax') + numOr(v, 'fica', 7.65)) / 100);
      return { rows: [{ k: 'Take-home / yr', v: money(v, take), cls: 'hl' }, { k: 'Per month', v: money(v, take / 12) }], note: 'Flat-rate approximation; bracket math lives in the income tax calculator.' };
    },
  },
  {
    id: 'lease', code: 'FIN-52', name: 'Lease calculator', family: 'fin',
    job: 'Total cost of a lease: payments plus anything due up front.',
    fields: [CUR, { id: 'pmt', label: 'Monthly payment', def: 450 }, { id: 'mo', label: 'Months', def: 36 }, { id: 'due', label: 'Due at signing', def: 2000 }],
    compute: (v) => {
      const p = num(v, 'pmt'); const n = Math.round(num(v, 'mo')); const d = numOr(v, 'due', 0);
      if (!(p >= 0) || n < 1) return { rows: [], err: 'Payment non-negative, months positive.' };
      return { rows: [{ k: 'Total lease cost', v: money(v, p * n + d), cls: 'hl' }, { k: 'Payments', v: money(v, p * n) }, { k: 'Up front', v: money(v, d) }] };
    },
  },
  {
    id: 'refinance', code: 'FIN-53', name: 'Refinance calculator', family: 'fin',
    job: 'Current payment versus a new rate and term.',
    fields: [CUR, { id: 'bal', label: 'Balance', def: 250000 }, { id: 'oldr', label: 'Current rate %', def: 7 }, { id: 'oldy', label: 'Remaining years', def: 25 }, { id: 'newr', label: 'New rate %', def: 5.5 }, { id: 'newy', label: 'New term (years)', def: 30 }],
    compute: (v) => {
      const b = num(v, 'bal');
      const old = pay(b, num(v, 'oldr'), Math.round(num(v, 'oldy') * 12));
      const nw = pay(b, num(v, 'newr'), Math.round(num(v, 'newy') * 12));
      if (old === null || nw === null) return { rows: [], err: 'Balance positive, both terms at least a month.' };
      return { rows: [{ k: 'Current payment', v: money(v, old) }, { k: 'New payment', v: money(v, nw), cls: 'hl' }, { k: 'Monthly savings', v: money(v, old - nw) }], chart: compareAmortChart({ name: 'Current terms', loan: b, rPct: num(v, 'oldr'), months: Math.round(num(v, 'oldy') * 12) }, { name: 'New terms', loan: b, rPct: num(v, 'newr'), months: Math.round(num(v, 'newy') * 12) }) };
    },
  },
  {
    id: 'budget', code: 'FIN-54', name: 'Budget calculator', family: 'fin',
    job: 'Income and known expenses to a 50/30/20-shaped plan.',
    fields: [CUR, { id: 'inc', label: 'Monthly income (after tax)', def: 4500 }, { id: 'needs', label: 'Fixed needs', def: 2200 }, { id: 'wants', label: 'Variable wants', def: 1100 }],
    compute: (v) => {
      const i = num(v, 'inc');
      if (!(i > 0)) return { rows: [], err: 'Income must be positive.' };
      const n = numOr(v, 'needs', 0); const w = numOr(v, 'wants', 0);
      const left = i - n - w;
      return { rows: [{ k: 'Left to save / invest', v: money(v, left), cls: left >= 0 ? 'hl' : 'err' }, { k: 'Needs share', v: `${((n / i) * 100).toFixed(0)}% (50% guide)` }, { k: 'Wants share', v: `${((w / i) * 100).toFixed(0)}% (30% guide)` }] };
    },
  },
  {
    id: 'rental-property', code: 'FIN-55', name: 'Rental property calculator', family: 'fin',
    job: 'Financed rental: mortgage, cash flow, and cap rate together.',
    fields: [CUR, { id: 'price', label: 'Price', def: 300000 }, { id: 'down', label: 'Down payment %', def: 20 }, { id: 'rate', label: 'Mortgage rate %', def: 6.8 }, { id: 'y', label: 'Term (years)', def: 30 }, { id: 'rent', label: 'Monthly rent', def: 2000 }, { id: 'exp', label: 'Monthly expenses', def: 600 }],
    compute: (v) => {
      const p = num(v, 'price'); const loan = p * (1 - numOr(v, 'down', 20) / 100);
      const t = pay(loan, num(v, 'rate'), Math.round(num(v, 'y') * 12));
      if (t === null || !(p > 0)) return { rows: [], err: 'Price positive, down below 100%, term at least a month.' };
      const flow = num(v, 'rent') - numOr(v, 'exp', 0) - t;
      const noi = (num(v, 'rent') - numOr(v, 'exp', 0)) * 12;
      return { rows: [{ k: 'Mortgage / mo', v: money(v, t) }, { k: 'Cash flow / mo', v: money(v, flow), cls: flow >= 0 ? 'hl' : 'err' }, { k: 'Cap rate', v: `${((noi / p) * 100).toFixed(2)}%` }] };
    },
  },
  {
    id: 'irr', code: 'FIN-56', name: 'IRR calculator', family: 'fin',
    job: 'Internal rate of return from a stream of cash flows.',
    fields: [{ id: 'cfs', label: 'Cash flows, comma separated (first negative)', type: 'text', def: '-10000, 3000, 3000, 3000, 3000, 3000' }],
    compute: (v) => {
      const cfs = (v.cfs ?? '').split(/[,;\n]/).map((s) => Number(s.trim())).filter((n) => Number.isFinite(n));
      if (cfs.length < 2 || cfs[0] >= 0) return { rows: [], err: 'Give at least two cash flows, starting with a negative investment.' };
      const npv = (r: number) => cfs.reduce((s, c, i) => s + c / Math.pow(1 + r, i), 0);
      let lo = -0.9999; let hi = 100;
      if (npv(lo) * npv(hi) > 0) return { rows: [], err: 'No sign change; IRR does not bracket.' };
      for (let it = 0; it < 200; it++) { const mid = (lo + hi) / 2; if (npv(lo) * npv(mid) <= 0) hi = mid; else lo = mid; }
      const r = (lo + hi) / 2;
      return { rows: [{ k: 'IRR', v: `${(r * 100).toFixed(2)}%`, cls: 'hl' }] };
    },
  },
  {
    id: 'roi', code: 'FIN-57', name: 'ROI calculator', family: 'fin',
    job: 'Return on investment and its annualized shape.',
    fields: [CUR, { id: 'cost', label: 'Investment cost', def: 5000 }, { id: 'gain', label: 'Total value gained', def: 8000 }, { id: 'y', label: 'Years held', def: 2 }],
    compute: (v) => {
      const c = num(v, 'cost'); const g = num(v, 'gain'); const y = num(v, 'y');
      if (!(c > 0) || !(y > 0)) return { rows: [], err: 'Cost and years must be positive.' };
      const roi = ((g - c) / c) * 100;
      const annual = (Math.pow(g / c, 1 / y) - 1) * 100;
      return { rows: [{ k: 'ROI', v: `${roi.toFixed(1)}%`, cls: 'hl' }, { k: 'Annualized', v: `${annual.toFixed(1)}%` }] };
    },
  },
  {
    id: 'apr', code: 'FIN-58', name: 'APR calculator', family: 'fin',
    job: 'Finance charge and term to an annual percentage rate.',
    fields: [CUR, { id: 'p', label: 'Amount financed', def: 10000 }, { id: 'fc', label: 'Finance charge', def: 1200 }, { id: 'mo', label: 'Months', def: 24 }],
    compute: (v) => {
      const p = num(v, 'p'); const fc = num(v, 'fc'); const n = Math.round(num(v, 'mo'));
      if (!(p > 0) || n < 1 || fc < 0) return { rows: [], err: 'Amount and months positive, charge non-negative.' };
      // Reg-Z-style: solve for rate where payment amortizes p over n with charge folded in.
      const pmt = (p + fc) / n;
      let lo = 0; let hi = 2;
      const f = (r: number) => {
        const i = r / 12;
        const pv = i === 0 ? pmt * n : (pmt * (1 - Math.pow(1 + i, -n))) / i;
        return pv - p;
      };
      if (f(hi) > 0) hi = 20;
      for (let it = 0; it < 100; it++) { const mid = (lo + hi) / 2; if (f(mid) > 0) lo = mid; else hi = mid; }
      const r = ((lo + hi) / 2) * 100;
      return { rows: [{ k: 'Approx. APR', v: `${r.toFixed(2)}%`, cls: 'hl' }] };
    },
  },
  {
    id: 'fha', code: 'FIN-59', name: 'FHA loan calculator', family: 'fin',
    job: 'FHA loan with the annual mortgage insurance premium folded in.',
    fields: [CUR, { id: 'price', label: 'Home price', def: 300000 }, { id: 'down', label: 'Down payment', def: 15000 }, { id: 'rate', label: 'Rate % / yr', def: 6 }, { id: 'y', label: 'Years', def: 30 }, { id: 'mip', label: 'Annual MIP %', def: 0.85 }],
    compute: (v) => {
      const loan = num(v, 'price') - num(v, 'down');
      const t = pay(loan, num(v, 'rate'), Math.round(num(v, 'y') * 12));
      if (t === null || loan <= 0) return { rows: [], err: 'Price minus down must be positive.' };
      const mip = (loan * numOr(v, 'mip', 0.85) / 100) / 12;
      return { rows: [{ k: 'P&I', v: money(v, t) }, { k: 'MIP / mo', v: money(v, mip) }, { k: 'Total monthly', v: money(v, t + mip), cls: 'hl' }], chart: amortChart(loan, num(v, 'rate'), Math.round(num(v, 'y') * 12)), note: 'Upfront MIP and taxes not included.' };
    },
  },
  {
    id: 'va-mortgage', code: 'FIN-60', name: 'VA mortgage calculator', family: 'fin',
    job: 'VA loan with the funding fee rolled into the balance.',
    fields: [CUR, { id: 'price', label: 'Home price', def: 350000 }, { id: 'rate', label: 'Rate % / yr', def: 6 }, { id: 'y', label: 'Years', def: 30 }, { id: 'fee', label: 'Funding fee %', def: 2.15 }],
    compute: (v) => {
      const p = num(v, 'price'); const fee = p * (numOr(v, 'fee', 2.15) / 100);
      const t = pay(p + fee, num(v, 'rate'), Math.round(num(v, 'y') * 12));
      if (t === null || p <= 0) return { rows: [], err: 'Price must be positive.' };
      return { rows: [{ k: 'Funding fee', v: money(v, fee) }, { k: 'Monthly P&I', v: money(v, t), cls: 'hl' }], chart: amortChart(p + fee, num(v, 'rate'), Math.round(num(v, 'y') * 12)), note: 'No down payment, no MI; first-use fee assumed.' };
    },
  },
  {
    id: 'home-equity', code: 'FIN-61', name: 'Home equity loan', family: 'fin',
    job: 'A lump-sum home equity loan: payment over its term.',
    fields: [CUR, { id: 'amt', label: 'Amount borrowed', def: 50000 }, { id: 'rate', label: 'Rate % / yr', def: 8.5 }, { id: 'y', label: 'Term (years)', def: 10 }],
    compute: (v) => {
      const t = pay(num(v, 'amt'), num(v, 'rate'), Math.round(num(v, 'y') * 12));
      if (t === null) return { rows: [], err: 'Amount positive, term at least a month.' };
      return { rows: [{ k: 'Monthly payment', v: money(v, t), cls: 'hl' }, { k: 'Total interest', v: money(v, t * Math.round(num(v, 'y') * 12) - num(v, 'amt')) }], chart: amortChart(num(v, 'amt'), num(v, 'rate'), Math.round(num(v, 'y') * 12)) };
    },
  },
  {
    id: 'heloc', code: 'FIN-62', name: 'HELOC calculator', family: 'fin',
    job: 'Interest-only monthly cost on a drawn home line of credit.',
    fields: [CUR, { id: 'draw', label: 'Amount drawn', def: 30000 }, { id: 'rate', label: 'Rate % / yr', def: 9 }],
    compute: (v) => {
      const d = num(v, 'draw'); const r = num(v, 'rate') / 1200;
      if (d < 0) return { rows: [], err: 'Drawn amount must be non-negative.' };
      return { rows: [{ k: 'Interest-only / mo', v: money(v, d * r), cls: 'hl' }] };
    },
  },
  {
    id: 'down-payment', code: 'FIN-63', name: 'Down payment calculator', family: 'fin',
    job: 'Percent down and the price to cash and financed amounts.',
    fields: [CUR, { id: 'price', label: 'Home price', def: 400000 }, { id: 'pct', label: 'Down %', def: 20 }],
    compute: (v) => {
      const p = num(v, 'price'); const d = p * (num(v, 'pct') / 100);
      if (!(p >= 0)) return { rows: [], err: 'Price must be non-negative.' };
      return { rows: [{ k: 'Down payment', v: money(v, d), cls: 'hl' }, { k: 'Loan amount', v: money(v, p - d) }] };
    },
  },
  {
    id: 'rent-vs-buy', code: 'FIN-64', name: 'Rent vs. buy', family: 'fin',
    job: 'Five-year net cost of owning versus renting, growth-adjusted.',
    fields: [CUR, { id: 'price', label: 'Buy price', def: 400000 }, { id: 'down', label: 'Down payment', def: 80000 }, { id: 'rate', label: 'Mortgage rate %', def: 6.5 }, { id: 'y', label: 'Years', def: 30 }, { id: 'rent', label: 'Rent / month', def: 2000 }, { id: 'app', label: 'Appreciation % / yr', def: 3 }, { id: 'ret', label: 'Investment return %', def: 6 }],
    compute: (v) => {
      const p = num(v, 'price'); const n = num(v, 'y');
      const loan = p - num(v, 'down');
      const t = pay(loan, num(v, 'rate'), Math.round(n * 12));
      if (t === null || loan <= 0) return { rows: [], err: 'Price positive, down below price.' };
      const g = 1 + numOr(v, 'app', 0) / 100; const ri = 1 + numOr(v, 'ret', 0) / 100;
      const buyCost = num(v, 'down') + t * 12 * n - (p * Math.pow(g, n) - p);
      const rentFV = num(v, 'rent') * 12 * ((Math.pow(ri, n) - 1) / (ri - 1 || 1));
      return { rows: [{ k: 'Buy: equity gain', v: money(v, p * Math.pow(g, n) - p) }, { k: 'Buy: net cost (5y-ish)', v: money(v, buyCost) }, { k: 'Rent: payments', v: money(v, num(v, 'rent') * 12 * n) }], note: 'Simplified 5–30 year comparison; closing costs and taxes omitted.' };
    },
  },
  {
    id: 'payback-period', code: 'FIN-65', name: 'Payback period', family: 'fin',
    job: 'How many years an investment’s cash flows take to return it.',
    fields: [CUR, { id: 'inv', label: 'Investment', def: 20000 }, { id: 'cf', label: 'Annual cash flow', def: 6000 }],
    compute: (v) => {
      const i = num(v, 'inv'); const c = num(v, 'cf');
      if (!(i > 0) || !(c > 0)) return { rows: [], err: 'Investment and cash flow must be positive.' };
      return { rows: [{ k: 'Payback', v: `${(i / c).toFixed(1)} years`, cls: 'hl' }], chart: paybackChart(i, c) };
    },
  },
  {
    id: 'present-value', code: 'FIN-66', name: 'Present value', family: 'fin',
    job: 'Discount a future sum back to today at a compounding rate.',
    fields: [CUR, { id: 'fv', label: 'Future value', def: 50000 }, { id: 'r', label: 'Rate % / yr', def: 6 }, { id: 'y', label: 'Years', def: 10 }],
    compute: (v) => {
      const f = num(v, 'fv'); const r = num(v, 'r') / 100; const y = num(v, 'y');
      if (!(y >= 0)) return { rows: [], err: 'Years non-negative.' };
      const pv = f / Math.pow(1 + r, y);
      return { rows: [{ k: 'Present value', v: money(v, pv), cls: 'hl' }] };
    },
  },
  {
    id: 'future-value', code: 'FIN-67', name: 'Future value', family: 'fin',
    job: 'Grow a sum today to its worth years out.',
    fields: [CUR, { id: 'pv', label: 'Present value', def: 10000 }, { id: 'r', label: 'Rate % / yr', def: 6 }, { id: 'y', label: 'Years', def: 10 }],
    compute: (v) => {
      const p = num(v, 'pv'); const r = num(v, 'r') / 100; const y = num(v, 'y');
      if (!(y >= 0)) return { rows: [], err: 'Years non-negative.' };
      return { rows: [{ k: 'Future value', v: money(v, p * Math.pow(1 + r, y)), cls: 'hl' }], chart: lumpGrowthChart(p, num(v, 'r'), y, 1) };
    },
  },
  {
    id: 'commission', code: 'FIN-68', name: 'Commission calculator', family: 'fin',
    job: 'Sales volume and a commission rate to the payout.',
    fields: [CUR, { id: 'sales', label: 'Sales total', def: 50000 }, { id: 'rate', label: 'Commission %', def: 5 }],
    compute: (v) => {
      const s = num(v, 'sales'); const r = num(v, 'rate') / 100;
      if (!(s >= 0) || !(r >= 0)) return { rows: [], err: 'Sales and rate non-negative.' };
      return { rows: [{ k: 'Commission', v: money(v, s * r), cls: 'hl' }, { k: 'Total with base', v: money(v, s * (1 + r)) }], note: 'Base salary not included; enter 0 sales if pure commission.' };
    },
  },
  {
    id: 'canadian-mortgage', code: 'FIN-69', name: 'Canadian mortgage', family: 'fin',
    job: 'Semi-annual compounding the Canadian way, to a monthly payment.',
    fields: [CUR, { id: 'price', label: 'Home price', def: 500000 }, { id: 'down', label: 'Down payment', def: 100000 }, { id: 'rate', label: 'Nominal rate %', def: 5 }, { id: 'y', label: 'Amortization (years)', def: 25 }],
    compute: (v) => {
      const loan = num(v, 'price') - num(v, 'down');
      const n = Math.round(num(v, 'y') * 12);
      const nominal = num(v, 'rate') / 100;
      // effective semi-annual -> monthly effective -> monthly nominal
      const semi = Math.pow(1 + nominal / 2, 2) - 1;
      const monthlyEff = Math.pow(1 + semi, 1 / 6) - 1;
      const i = monthlyEff;
      if (!(loan > 0) || n < 1) return { rows: [], err: 'Price minus down positive, term at least a month.' };
      const pmt = (loan * i) / (1 - Math.pow(1 + i, -n));
      return { rows: [{ k: 'Monthly payment', v: money(v, pmt), cls: 'hl' }], note: 'Fixed-rate Canadian mortgages compound semi-annually; payment shown is the equivalent monthly amortization.' };
    },
  },
];