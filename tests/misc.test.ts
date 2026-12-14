// UT-01…UT-03 (percentage, date calculator, random) all run on this module.
// Calendar goldens are hand-computed, including leap-year and month-end edges.
import { describe, it, expect } from 'vitest';
import { percentCalc, parseDateInput, formatDate, addDate, dateDiff, randInt, randFloat, pickUnique, fmt } from '../src/lib/misc';

describe('percentCalc (UT-01)', () => {
  it('computes X% of Y', () => {
    expect(percentCalc('of', 20, 50)).toEqual({ value: 10, unit: '' });
    expect(percentCalc('of', 50, 20)).toEqual({ value: 10, unit: '' });
    expect(percentCalc('of', -20, 50).value).toBe(-10);
  });
  it('computes X is what % of Y', () => {
    expect(percentCalc('iswhat', 20, 50)).toEqual({ value: 40, unit: '%' });
    expect(percentCalc('iswhat', 75, 50).value).toBe(150);
  });
  it('computes percent change, negative when values fall', () => {
    expect(percentCalc('change', 50, 75).value).toBe(50);
    expect(percentCalc('change', 75, 50).value).toBeCloseTo(-33.3333333, 6);
    expect(percentCalc('change', -50, -75).value).toBe(-50); // decrease measured on |start|
  });
  it('applies a percent increase or decrease', () => {
    const up = percentCalc('apply', 200, 10);
    expect(up.value).toBeCloseTo(220, 6); // 200 × 1.1 carries a float artifact; the page renders via fmt()
    expect(up.unit).toBe('');
    const down = percentCalc('apply', 200, -10);
    expect(down.value).toBe(180);
    expect(down.unit).toBe('');
  });
  it('names the offending input in errors', () => {
    expect(percentCalc('iswhat', 20, 0).error).toMatch(/zero/i);
    expect(percentCalc('change', 0, 50).error).toMatch(/zero/i);
    expect(percentCalc('of', Number.NaN, 5).error).toMatch(/both numbers/i);
    expect(percentCalc('of', 5, Number.POSITIVE_INFINITY).error).toBeDefined();
  });
});

describe('parseDateInput / formatDate (UT-02)', () => {
  it('parses valid ISO dates to UTC midnight', () => {
    const d = parseDateInput('2024-03-15')!;
    expect(d.getUTCFullYear()).toBe(2024);
    expect(d.getUTCMonth()).toBe(2);
    expect(d.getUTCDate()).toBe(15);
    expect(d.getUTCHours()).toBe(0);
  });
  it('accepts leap-day but rejects impossible calendar dates', () => {
    expect(parseDateInput('2024-02-29')).not.toBeNull(); // 2024 is a leap year
    expect(parseDateInput('2023-02-29')).toBeNull();
    expect(parseDateInput('2024-02-30')).toBeNull();
    expect(parseDateInput('2024-04-31')).toBeNull(); // April has 30 days
    expect(parseDateInput('2024-13-01')).toBeNull();
    expect(parseDateInput('2024-00-10')).toBeNull();
    expect(parseDateInput('2024-01-00')).toBeNull();
  });
  it('rejects malformed strings', () => {
    expect(parseDateInput('24-01-01')).toBeNull();
    expect(parseDateInput('2024-1-1')).toBeNull();
    expect(parseDateInput('2024/01/01')).toBeNull();
    expect(parseDateInput('')).toBeNull();
    expect(parseDateInput('not a date')).toBeNull();
  });
  it('round-trips through formatDate', () => {
    for (const s of ['2024-02-29', '1999-12-31', '2000-01-01', '2026-12-13']) {
      expect(formatDate(parseDateInput(s)!)).toBe(s);
    }
  });
});

describe('addDate (UT-02 arithmetic)', () => {
  const D = (s: string) => parseDateInput(s)!;
  const S = (d: Date) => formatDate(d);

  it('adds and subtracts days across month and year boundaries', () => {
    expect(S(addDate(D('2024-01-31'), 1, 'days'))).toBe('2024-02-01');
    expect(S(addDate(D('2024-12-31'), 1, 'days'))).toBe('2025-01-01');
    expect(S(addDate(D('2024-03-01'), -1, 'days'))).toBe('2024-02-29'); // leap year
    expect(S(addDate(D('2023-03-01'), -1, 'days'))).toBe('2023-02-28');
  });
  it('adds weeks as 7-day steps', () => {
    expect(S(addDate(D('2024-01-01'), 2, 'weeks'))).toBe('2024-01-15');
    expect(S(addDate(D('2024-01-15'), -2, 'weeks'))).toBe('2024-01-01');
  });
  it('clamps months to the end of the target month', () => {
    expect(S(addDate(D('2024-01-31'), 1, 'months'))).toBe('2024-02-29'); // leap clamp
    expect(S(addDate(D('2023-01-31'), 1, 'months'))).toBe('2023-02-28');
    expect(S(addDate(D('2024-03-31'), 1, 'months'))).toBe('2024-04-30');
    expect(S(addDate(D('2024-01-15'), -1, 'months'))).toBe('2023-12-15'); // negative wraps year
    expect(S(addDate(D('2024-05-31'), -3, 'months'))).toBe('2024-02-29');
  });
  it('handles years including the Feb-29 leap edge', () => {
    expect(S(addDate(D('2024-02-29'), 1, 'years'))).toBe('2025-02-28'); // non-leap target
    expect(S(addDate(D('2024-02-29'), 4, 'years'))).toBe('2028-02-29'); // leap target keeps day
    expect(S(addDate(D('2024-12-31'), 1, 'years'))).toBe('2025-12-31');
  });
  it('never mutates the input date', () => {
    const d = D('2024-01-31');
    addDate(d, 1, 'months');
    expect(S(d)).toBe('2024-01-31');
  });
});

describe('dateDiff (UT-02 duration)', () => {
  it('reports days, weeks, calendar months, and remainder days', () => {
    // Jan 1 → Mar 1 2024 (leap): 61 days, 8 weeks, 2 months, 0 rest
    // Jan 1 → Mar 1 2024 (leap): 31 + 29 = 60 days, 8 weeks, 2 months, 0 rest
    const r = dateDiff(parseDateInput('2024-01-01')!, parseDateInput('2024-03-01')!);
    expect(r.days).toBe(60);
    expect(r.weeks).toBe(8);
    expect(r.months).toBe(2);
    expect(r.restDays).toBe(0);
  });
  it('counts a partial month correctly across a leap February', () => {
    // Jan 15 → Mar 10: 16 + 29 + 10 = 55 days; 1 calendar month + 24 rest days
    const r = dateDiff(parseDateInput('2024-01-15')!, parseDateInput('2024-03-10')!);
    expect(r.days).toBe(55);
    expect(r.weeks).toBe(7);
    expect(r.months).toBe(1);
    expect(r.restDays).toBe(24);
  });
  it('is symmetric in sign for days', () => {
    const a = parseDateInput('2024-06-01')!;
    const b = parseDateInput('2024-06-15')!;
    expect(dateDiff(a, b).days).toBe(14);
    expect(dateDiff(b, a).days).toBe(-14);
  });
});

describe('randInt / randFloat / pickUnique (UT-03)', () => {
  it('randInt stays inside [min, max] over many draws', () => {
    for (let i = 0; i < 2000; i++) {
      const v = randInt(1, 6)!;
      expect(Number.isInteger(v)).toBe(true);
      expect(v).toBeGreaterThanOrEqual(1);
      expect(v).toBeLessThanOrEqual(6);
    }
  });
  it('randInt covers the whole range (no off-by-one truncation)', () => {
    const seen = new Set<number>();
    for (let i = 0; i < 2000; i++) seen.add(randInt(5, 9)!);
    expect([...seen].sort()).toEqual([5, 6, 7, 8, 9]);
  });
  it('randInt accepts a single-value range and rejects bad ones', () => {
    expect(randInt(7, 7)).toBe(7);
    expect(randInt(5, 1)).toBeNull();
    expect(randInt(1.5, 5)).toBeNull();
    expect(randInt(1, 5.5)).toBeNull();
  });
  it('randFloat respects bounds and decimal rounding', () => {
    for (let i = 0; i < 500; i++) {
      const v = randFloat(0, 1, 2)!;
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
      expect((String(v).split('.')[1] ?? '').length).toBeLessThanOrEqual(2);
    }
    expect(randFloat(5, 1, 2)).toBeNull();
    expect(randFloat(0, 1, 11)).toBeNull();
    expect(randFloat(0, 1, -1)).toBeNull();
  });
  it('pickUnique draws distinct items without mutating the source list', () => {
    const list = ['a', 'b', 'c', 'd', 'e'];
    const out = pickUnique(list, 3)!;
    expect(out).toHaveLength(3);
    expect(new Set(out).size).toBe(3);
    for (const x of out) expect(list).toContain(x);
    expect(list).toEqual(['a', 'b', 'c', 'd', 'e']); // unchanged
    expect(pickUnique(list, 5)).toHaveLength(5);
    expect(pickUnique(list, 0)).toBeNull();
    expect(pickUnique(list, 6)).toBeNull();
  });
});

describe('fmt (shared number formatting)', () => {
  it('keeps integers, trims to significant digits, and dashes non-finite', () => {
    expect(fmt(0)).toBe('0');
    expect(fmt(2.5, 2)).toBe('2.5');
    expect(fmt(1 / 3, 3)).toBe('0.333');
    expect(fmt(1234.5, 3)).toBe('1230'); // 3 sig digits
    expect(fmt(Number.NaN)).toBe('—');
    expect(fmt(Number.POSITIVE_INFINITY)).toBe('—');
  });
});