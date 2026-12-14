// Hand-computed goldens: the numbers a human verifies with a calculator,
// checked against each spec's compute(). One or more per family, covering
// the published formulas (Mifflin-St Jeor, Epley, Devine/Robinson/Miller/Hamwi,
// annuity payments, Naegele) and the parser/statistics engines.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { getSpec } from '../src/lib/specs-index';

const run = (id: string, values: Record<string, string>) => {
  const spec = getSpec(id);
  expect(spec, `spec ${id} missing`).toBeDefined();
  return spec!.compute(values)!;
};
const row = (r: ReturnType<typeof run>, k: string) => {
  const found = r.rows.find((x) => x.k === k);
  expect(found, `row ${k} missing; got ${JSON.stringify(r.rows.map((x) => x.k))}`).toBeDefined();
  return found!.v;
};
/** Parse a money/number row value like '$1,234.5' or '24.2' into a number. */
const numOf = (s: string) => Number(s.replace(/[$€£,\s]/g, ''));

afterEach(() => { vi.useRealTimers(); });

describe('HEALTH family goldens', () => {
  it('BMI 170cm/70kg = 24.2, healthy, band 53.5–72 kg', () => {
    const r = run('bmi', { h: '170', w: '70' });
    expect(row(r, 'BMI')).toBe('24.2'); // 70 / 1.7² = 24.2214…
    expect(row(r, 'Category')).toBe('healthy');
    expect(row(r, 'Healthy band')).toBe('53.5–72 kg'); // 18.5·2.89=53.465, 24.9·2.89=71.961
  });
  it('BMI category boundaries: 72 kg healthy, 73 kg overweight', () => {
    expect(row(run('bmi', { h: '170', w: '72' }), 'Category')).toBe('healthy'); // 24.91
    expect(row(run('bmi', { h: '170', w: '73' }), 'Category')).toBe('overweight'); // 25.26
  });
  it('BMR male 30y/170cm/70kg = 1618 kcal (Mifflin-St Jeor)', () => {
    // 10·70 + 6.25·170 − 5·30 + 5 = 700 + 1062.5 − 150 + 5 = 1617.5 → 1618
    const r = run('bmr', { sex: 'm', age: '30', h: '170', w: '70' });
    expect(row(r, 'BMR')).toBe('1618 kcal/day');
    expect(row(r, 'Per hour')).toBe('67 kcal'); // 1617.5/24 = 67.4 → 67
  });
  it('BMR female subtracts 161: 1452 kcal', () => {
    const r = run('bmr', { sex: 'f', age: '30', h: '170', w: '70' });
    expect(row(r, 'BMR')).toBe('1452 kcal/day'); // 1612.5 − 161 = 1451.5 → 1452
  });
  it('TDEE = BMR × 1.375 (lightly active) = 2224, with lose/gain rows', () => {
    const r = run('tdee', { sex: 'm', age: '30', h: '170', w: '70', act: '1.375' });
    expect(row(r, 'TDEE')).toBe('2224 kcal/day'); // 1617.5 × 1.375 = 2224.0625
    expect(row(r, 'Lose 0.5 kg/wk')).toBe('1724 kcal/day');
    expect(row(r, 'Gain slowly')).toBe('2524 kcal/day');
  });
  it('One-rep max (Epley): 80 kg × 5 reps = 93.3 kg', () => {
    const r = run('one-rep-max', { w: '80', reps: '5' });
    expect(row(r, 'Estimated 1RM')).toBe('93.3 kg'); // 80·(1 + 5/30) = 93.333…
  });
  it('Ideal weight 170cm male: Devine 66, Robinson 81, Miller 83.6, Hamwi 88.7, avg 79.8', () => {
    const r = run('ideal-weight', { sex: 'm', h: '170' });
    // over = 17.6 cm above 152.4
    expect(row(r, 'Devine')).toBe('66 kg'); // 50 + 0.91·17.6 = 66.016
    expect(row(r, 'Robinson')).toBe('81 kg'); // 56.2 + 1.41·17.6 = 81.016
    expect(row(r, 'Miller')).toBe('83.6 kg'); // 61.2 + 1.27·17.6 = 83.552
    expect(row(r, 'Hamwi')).toBe('88.7 kg'); // 50 + 2.2·17.6 = 88.72
    expect(row(r, 'Average')).toBe('79.8 kg'); // 319.304/4 = 79.826
  });
  it('Target heart rate: max = 220 − age', () => {
    const r = run('target-heart-rate', { age: '30' });
    expect(row(r, 'Max HR')).toBe('190 bpm');
  });
  it('Due date (Naegele): LMP 2026-01-01 + 280 days = 2026-10-08', () => {
    const r = run('due-date', { lmp: '2026-01-01' });
    expect(row(r, 'Estimated due date')).toBe('2026-10-08');
  });
  it('Ovulation: 28-day cycle → ovulation 14 days after LMP, window −5…+1', () => {
    const r = run('ovulation', { lmp: '2026-01-01', cycle: '28' });
    expect(row(r, 'Ovulation ≈')).toBe('2026-01-15');
    expect(row(r, 'Fertile window')).toBe('2026-01-10 → 2026-01-16');
  });
  it('Pace 10 km in 50:00 = 5:00 /km and a Riegel 5K prediction', () => {
    const r = run('pace', { dist: '10', min: '50', sec: '0' });
    expect(row(r, 'Pace')).toBe('5:00 /km');
    // Riegel: T2 = T1·(D2/D1)^1.06 = 50·(0.5)^1.06 = 23.98 min → '24.0 min'
    expect(row(r, 'Predicted 5K')).toBe('24.0 min');
  });
});

describe('FIN family goldens', () => {
  it('Mortgage: $400k − $80k down at 6.5%/30y → P&I ≈ $2,023, all-in ≈ $2,556', () => {
    const r = run('mortgage', { cur: 'USD', price: '400000', down: '80000', rate: '6.5', years: '30', tax: '4800', ins: '1600' });
    expect(row(r, 'Loan amount')).toBe('$320,000');
    const pi = numOf(row(r, 'Principal & interest'));
    expect(pi).toBeGreaterThan(2020);
    expect(pi).toBeLessThan(2025); // annuity: 320000·r/(1−(1+r)^−360), r=6.5%/12 → 2022.6
    const total = numOf(row(r, 'Total monthly'));
    expect(total).toBeGreaterThan(2550);
    expect(total).toBeLessThan(2560); // + (4800+1600)/12 = +533.33
  });
  it('Auto loan: $30k − $5k at 7%/5y → payment ≈ $495', () => {
    const r = run('auto-loan', { cur: 'USD', price: '30000', down: '5000', trade: '0', rate: '7', years: '5' });
    const key = r.rows.find((x) => /payment/i.test(x.k))!.k;
    const p = numOf(row(r, key));
    expect(p).toBeGreaterThan(493);
    expect(p).toBeLessThan(497); // 25000·r/(1−(1+r)^−60), r=7%/12 → 495.02
  });
  it('Simple interest: $10,000 at 4% for 3 years = $1,200 interest, $11,200 total', () => {
    const r = run('simple-interest', { cur: 'USD', p: '10000', r: '4', y: '3' });
    expect(row(r, 'Interest')).toBe('$1,200');
    expect(row(r, 'Total')).toBe('$11,200');
  });
  it('Percent-off: $80 at 15% off = $68 sale, $12 saved', () => {
    const r = run('percent-off', { cur: 'USD', p: '80', off: '15' });
    expect(row(r, 'Sale price')).toBe('$68');
    expect(row(r, 'Savings')).toBe('$12');
  });
});

describe('MATH family goldens', () => {
  it('Basic expression: (2+3)·4² % 7 = 3 (precedence: ^ then * then %)', () => {
    const r = run('expression-basic', { expr: '(2 + 3) * 4 ^ 2 % 7' });
    expect(row(r, 'Result')).toBe('3'); // 5·16 = 80; 80 % 7 = 3
  });
  it('Scientific expression (radians): sin(π/2) + √16·log₁₀(100) = 9', () => {
    const r = run('expression-scientific', { expr: 'sin(pi / 2) + sqrt(16) * log(100)', ang: 'rad' });
    expect(row(r, 'Result')).toBe('9'); // 1 + 4·2
  });
  it('Scientific expression in degrees: sin(30) = 0.5', () => {
    const r = run('expression-scientific', { expr: 'sin(30)', ang: 'deg' });
    expect(row(r, 'Result')).toBe('0.5');
  });
  it('Sequence 2,5,8,11 → arithmetic, difference 3, next 14', () => {
    const r = run('sequence', { data: '2, 5, 8, 11' });
    expect(row(r, 'Type')).toBe('Arithmetic');
    expect(row(r, 'Common difference')).toBe('3');
    expect(row(r, 'Next value')).toBe('14');
  });
  it('Sequence 3,6,12,24 → geometric, ratio 2, next 48', () => {
    const r = run('sequence', { data: '3, 6, 12, 24' });
    expect(row(r, 'Type')).toBe('Geometric');
    expect(row(r, 'Common ratio')).toBe('2');
    expect(row(r, 'Next value')).toBe('48');
  });
  it('Percent error: measured 98 vs actual 100 = 2.0000%', () => {
    const r = run('percent-error', { meas: '98', act: '100' });
    expect(row(r, 'Percent error')).toBe('2.0000%');
    expect(row(r, 'Absolute error')).toBe('2');
  });
  it('LCM(12, 18, 20) = 180 and GCF(24, 36, 60) = 12', () => {
    expect(row(run('lcm', { data: '12, 18, 20' }), 'LCM')).toBe('180');
    expect(row(run('gcf', { data: '24, 36, 60' }), 'GCF')).toBe('12');
  });
  it('Summary stats of 4,8,15,16,23,42: mean 18, median 15.5, no mode, range 38', () => {
    const r = run('summary-stats', { data: '4, 8, 15, 16, 23, 42' });
    expect(row(r, 'Mean')).toBe('18'); // 108/6
    expect(row(r, 'Median')).toBe('15.5'); // (15+16)/2
    expect(row(r, 'Mode')).toBe('none'); // all counts 1
    expect(row(r, 'Range')).toBe('38'); // 42−4
  });
});

describe('MISC family goldens', () => {
  it('Tip: $85.50 at 18% split 4 → tip $15.39, total $100.89, $25.22 each', () => {
    const r = run('tip', { bill: '85.5', pct: '18', split: '4' });
    expect(row(r, 'Tip')).toBe('$15.39');
    expect(row(r, 'Total')).toBe('$100.89');
    expect(row(r, 'Per person')).toBe('$25.22'); // 100.89/4 = 25.2225
  });
  it("Ohm's law: 12 V across 6 Ω → I = 2 A, P = 24 W", () => {
    const r = run('ohms-law', { solve: 'I', V: '12', I: '2', R: '6' });
    expect(row(r, 'Current')).toBe('2 A');
    expect(row(r, 'Power')).toBe('24 W');
  });
  it('Unit conversion: 100 m = 328.0839895 ft (exact 0.3048 factor)', () => {
    const r = run('conversion', { cat: 'length', val: '100', from_length: 'm', to_length: 'ft' });
    expect(row(r, '100 m =')).toBe('328.0839895 ft');
  });
  it('Temperature: 212 °F = 100 °C (boiling point)', () => {
    const r = run('conversion', { cat: 'temperature', val: '212', from_temperature: 'f', to_temperature: 'c' });
    expect(row(r, '212 °F =')).toBe('100 °C');
  });
  it('Age at 2026-12-13 for DOB 1995-08-20: 31 years, 3 months, 23 days', () => {
    vi.useFakeTimers({ now: new Date(2026, 11, 13, 12, 0, 0) });
    const r = run('age', { dob: '1995-08-20' });
    // dd = 13−20 < 0 → borrow November's 30 days → 23; months 11−7−1 = 3
    expect(row(r, 'Age')).toBe('31 years, 3 months, 23 days');
    expect(row(r, 'Next birthday')).toContain('turning 32');
  });
  it('Age rejects a future birth date', () => {
    vi.useFakeTimers({ now: new Date(2026, 11, 13, 12, 0, 0) });
    const r = run('age', { dob: '2030-01-01' });
    expect(r.err).toMatch(/future/i);
  });
  it('Dice 3d6: rolls within range, total within 3–18, average sane', () => {
    const r = run('dice', { count: '3', sides: '6' });
    const rolls = row(r, 'Rolls').split(', ').map(Number);
    expect(rolls).toHaveLength(3);
    for (const x of rolls) { expect(x).toBeGreaterThanOrEqual(1); expect(x).toBeLessThanOrEqual(6); }
    const total = Number(row(r, 'Total'));
    expect(total).toBe(rolls.reduce((a, b) => a + b, 0));
    expect(row(r, 'Possible range')).toBe('3 – 18');
  });
  it('Password: honors length and enabled character sets', () => {
    const r = run('password', { len: '24', upper: 'yes', lower: 'yes', digits: 'no', symbols: 'no' });
    const pw = row(r, 'Password');
    expect(pw).toHaveLength(24);
    expect(pw).toMatch(/^[A-Za-z]+$/); // letters only when digits+symbols off
  });
  it('Password rejects length outside 4–128 and empty character sets', () => {
    expect(run('password', { len: '3', upper: 'yes', lower: 'yes', digits: 'yes', symbols: 'yes' }).err).toBeDefined();
    expect(run('password', { len: '16', upper: 'no', lower: 'no', digits: 'no', symbols: 'no' }).err).toBeDefined();
  });
});