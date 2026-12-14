// HEALTH & FITNESS family: the fitness/health long tail from the calculator.net
// catalog. Standard published formulas (Mifflin-St Jeor, US Navy circumference,
// Widmark, CKD-EPI 2021, Naegele, IOM gain ranges). Not medical advice; every
// sensitive tool carries a note.
import { num, numOr, type Spec, type Field, type Result } from '../spec';
import type { ChartSpec } from '../chart';

const SEX: Field = { id: 'sex', label: 'Sex', type: 'select', def: 'm', options: [['m', 'Male'], ['f', 'Female']] };
const AGE: Field = { id: 'age', label: 'Age (years)', def: 30 };
// Unit groups: the global METRIC/IMPERIAL header selector flips these fields'
// labels and converts entered values; compute stays canonical (cm, kg, km).
const H_CM: Field = { id: 'h', label: 'Height (cm)', def: 170, group: 'height' };
const W_KG: Field = { id: 'w', label: 'Weight (kg)', def: 70, group: 'weight' };

/** Mifflin-St Jeor BMR. */
function bmrOf(sex: string, age: number, h: number, w: number): number | null {
  if (!(age > 0) || !(h > 0) || !(w > 0)) return null;
  const base = 10 * w + 6.25 * h - 5 * age;
  return sex === 'f' ? base - 161 : base + 5;
}

const ACTIVITY: [string, string][] = [
  ['1.2', 'Sedentary'],
  ['1.375', 'Lightly active'],
  ['1.55', 'Moderately active'],
  ['1.725', 'Very active'],
  ['1.9', 'Extra active'],
];

/** US Navy body-fat, metric circumferences (cm). */
function navyBf(sex: string, h: number, neck: number, waist: number, hip: number): number | null {
  if (sex === 'f') {
    if (!(hip > 0) || !(waist > 0) || !(h > 0) || !(neck > 0)) return null;
    return 495 / (1.3128 - 0.06478 * Math.log10(waist) + 0.07806 * Math.log10(h) - 0.2174 * Math.log10(hip));
  }
  if (!(waist > 0) || !(h > 0) || !(neck > 0) || waist <= neck) return null;
  return 495 / (1.0324 - 0.19077 * Math.log10(waist - neck) + 0.15992 * Math.log10(h));
}

function fmt(n: number, d = 1): string {
  if (!Number.isFinite(n)) return '—';
  return n.toFixed(d).replace(/\.0+$/, '');
}

/** Where the chosen activity sits on the sedentary→extra ladder. */
function tdeeChart(bmr: number): ChartSpec {
  return {
    x: ACTIVITY.map(([, label]) => label),
    series: [{ name: 'kcal/day', values: ACTIVITY.map(([f]) => Math.round(bmr * Number(f))), kind: 'bar', tone: 'primary' }],
    aria: 'Estimated daily calorie burn by activity level',
  };
}

/** The chosen split, drawn as grams per macro. */
function macroChart(k: number, p: number, c: number, f: number): ChartSpec {
  return {
    x: ['Protein', 'Carbs', 'Fat'],
    series: [{ name: 'Grams', values: [(k * p / 100) / 4, (k * c / 100) / 4, (k * f / 100) / 9], kind: 'bar', tone: 'primary' }],
    aria: 'Daily gram split across protein, carbs, and fat',
  };
}

/** The same weight and hours, spent on each activity. */
function caloriesChart(w: number, hrs: number): ChartSpec {
  const met: [string, number][] = [['Walking', 3.5], ['Running', 8.3], ['Cycling', 8], ['Weights', 5], ['Swimming', 6], ['Hiking', 6.5]];
  return {
    x: met.map(([label]) => label),
    series: [{ name: 'kcal', values: met.map(([, m]) => m * w * hrs), kind: 'bar', tone: 'primary' }],
    aria: 'Calories burned for the same time in each activity',
  };
}

/** The weight for a 1–10 rep set at the estimated 1RM. */
function ormChart(e1rm: number): ChartSpec {
  const xs: string[] = [];
  const ys: number[] = [];
  for (let r = 1; r <= 10; r++) { xs.push(`${r}`); ys.push(e1rm / (1 + r / 30)); }
  return {
    x: xs,
    series: [{ name: 'kg', values: ys, kind: 'bar', tone: 'primary' }],
    aria: 'Estimated weight for a one to ten rep set',
  };
}

/** Riegel-projected finish times for the standard race distances. */
function paceChart(t: number, d: number): ChartSpec {
  const races: [number, string][] = [[5, '5K'], [10, '10K'], [21.0975, 'Half'], [42.195, 'Full']];
  return {
    x: races.map(([, label]) => label),
    series: [{ name: 'Minutes', values: races.map(([dd]) => t * (dd / d) ** 1.06), kind: 'bar', tone: 'primary' }],
    aria: 'Riegel-predicted finish time for the 5K, 10K, half, and full marathon',
  };
}

/** The Widmark curve falling to zero: the sober-up-when chart. */
function bacChart(grams: number, w: number, r: number): ChartSpec {
  const peak = grams / (w * r);
  const hours = peak / 0.15;
  const steps = Math.min(97, Math.max(2, Math.ceil(hours) + 1));
  const xs: string[] = [];
  const ys: number[] = [];
  for (let k = 0; k < steps; k++) {
    const tt = (k * hours) / (steps - 1);
    xs.push(tt.toFixed(1));
    ys.push(Math.max(peak - 0.15 * tt, 0));
  }
  return {
    x: xs,
    series: [{ name: 'BAC ‰', values: ys, kind: 'line', tone: 'primary' }],
    aria: `Estimated BAC falling to zero after about ${hours.toFixed(1)} hours`,
  };
}

export const SPECS: Spec[] = [
  {
    id: 'bmi', code: 'HEALTH-01', name: 'BMI calculator', family: 'health',
    job: 'Body mass index with the WHO category and the healthy-weight band for your height.',
    fields: [H_CM, W_KG],
    compute: (v) => {
      const h = num(v, 'h'); const w = num(v, 'w');
      if (!(h > 0) || !(w > 0)) return { rows: [], err: 'Height and weight must be positive.' };
      const bmi = w / (h / 100) ** 2;
      const cat = bmi < 18.5 ? 'underweight' : bmi < 25 ? 'healthy' : bmi < 30 ? 'overweight' : 'obese';
      return {
        rows: [
          { k: 'BMI', v: fmt(bmi), cls: 'hl' },
          { k: 'Category', v: cat },
          { k: 'Healthy band', v: `${fmt(18.5 * (h / 100) ** 2)}–${fmt(24.9 * (h / 100) ** 2)} kg` },
        ],
        note: 'BMI ignores muscle and frame; use alongside waist and body fat.',
      };
    },
  },
  {
    id: 'bmr', code: 'HEALTH-02', name: 'BMR calculator', family: 'health',
    job: 'Basal metabolic rate — calories at complete rest (Mifflin-St Jeor).',
    fields: [SEX, AGE, H_CM, W_KG],
    compute: (v) => {
      const b = bmrOf(v.sex, num(v, 'age'), num(v, 'h'), num(v, 'w'));
      if (b === null) return { rows: [], err: 'Age, height, and weight must be positive.' };
      return { rows: [{ k: 'BMR', v: `${Math.round(b)} kcal/day`, cls: 'hl' }, { k: 'Per hour', v: `${Math.round(b / 24)} kcal` }] };
    },
  },
  {
    id: 'tdee', code: 'HEALTH-03', name: 'TDEE calculator', family: 'health',
    job: 'BMR times an activity factor: the calories your day actually burns.',
    fields: [SEX, AGE, H_CM, W_KG, { id: 'act', label: 'Activity', type: 'select', def: '1.375', options: ACTIVITY }],
    compute: (v) => {
      const b = bmrOf(v.sex, num(v, 'age'), num(v, 'h'), num(v, 'w'));
      const a = numOr(v, 'act', 1.375);
      if (b === null || !(a > 0)) return { rows: [], err: 'Age, height, weight positive; pick an activity level.' };
      const t = b * a;
      return {
        rows: [
          { k: 'TDEE', v: `${Math.round(t)} kcal/day`, cls: 'hl' },
          { k: 'Lose 0.5 kg/wk', v: `${Math.round(t - 500)} kcal/day` },
          { k: 'Gain slowly', v: `${Math.round(t + 300)} kcal/day` },
        ],
        chart: tdeeChart(b),
      };
    },
  },
  {
    id: 'calorie', code: 'HEALTH-04', name: 'Calorie calculator', family: 'health',
    job: 'Daily calorie target for maintain, lose, or gain at a chosen pace.',
    fields: [SEX, AGE, H_CM, W_KG, { id: 'act', label: 'Activity', type: 'select', def: '1.375', options: ACTIVITY }, { id: 'goal', label: 'Goal', type: 'select', def: 'maintain', options: [['lose1', 'Lose 1 kg/wk'], ['lose05', 'Lose 0.5 kg/wk'], ['maintain', 'Maintain'], ['gain', 'Gain 0.25 kg/wk']] }],
    compute: (v) => {
      const b = bmrOf(v.sex, num(v, 'age'), num(v, 'h'), num(v, 'w'));
      const adj: Record<string, number> = { lose1: -1000, lose05: -500, maintain: 0, gain: 250 };
      if (b === null) return { rows: [], err: 'Age, height, and weight must be positive.' };
      const floor = bmrOf(v.sex, num(v, 'age'), num(v, 'h'), num(v, 'w')) ?? 1000;
      const t = b * numOr(v, 'act', 1.375) + (adj[v.goal] ?? 0);
      return { rows: [{ k: 'Daily target', v: `${Math.round(Math.max(t, floor))} kcal`, cls: 'hl' }], note: 'Never chase below ~1200 kcal without supervision.' };
    },
  },
  {
    id: 'body-fat', code: 'HEALTH-05', name: 'Body fat calculator', family: 'health',
    job: 'US Navy circumference method from neck, waist, and (for women) hip.',
    fields: [SEX, H_CM, { id: 'neck', label: 'Neck (cm)', def: 38 }, { id: 'waist', label: 'Waist (cm)', def: 90 }, { id: 'hip', label: 'Hip (cm, women)', def: 100, showIf: ['sex', 'f'] }],
    compute: (v) => {
      const bf = navyBf(v.sex, num(v, 'h'), num(v, 'neck'), num(v, 'waist'), numOr(v, 'hip', 0));
      const w = numOr(v, 'w', 0);
      if (bf === null) return { rows: [], err: 'Circumferences must be positive (and waist above neck for men).' };
      return { rows: [{ k: 'Body fat', v: `${fmt(bf)}%`, cls: 'hl' }, { k: 'Lean mass', v: w > 0 ? `${fmt(w * (1 - bf / 100))} kg` : '—' }], note: 'Tape-measure estimate; DEXA governs.' };
    },
  },
  {
    id: 'army-body-fat', code: 'HEALTH-06', name: 'Army body fat', family: 'health',
    job: 'The US Army method — the same circumference formulas the Navy uses.',
    fields: [SEX, H_CM, { id: 'neck', label: 'Neck (cm)', def: 38 }, { id: 'waist', label: 'Waist (cm)', def: 90 }, { id: 'hip', label: 'Hip (cm, women)', def: 100, showIf: ['sex', 'f'] }],
    compute: (v) => {
      const bf = navyBf(v.sex, num(v, 'h'), num(v, 'neck'), num(v, 'waist'), numOr(v, 'hip', 0));
      if (bf === null) return { rows: [], err: 'Circumferences must be positive.' };
      return { rows: [{ k: 'Body fat', v: `${fmt(bf)}%`, cls: 'hl' }], note: 'Army and Navy circumference methods are the same formula.' };
    },
  },
  {
    id: 'lean-body-mass', code: 'HEALTH-07', name: 'Lean body mass', family: 'health',
    job: 'Body weight minus fat: the muscle-and-bone mass (Boer formula too).',
    fields: [SEX, W_KG, H_CM],
    compute: (v) => {
      const w = num(v, 'w'); const h = num(v, 'h');
      if (!(w > 0) || !(h > 0)) return { rows: [], err: 'Weight and height must be positive.' };
      const boer = v.sex === 'f' ? 0.51 * w + 0.276 * h - 20.6 : 0.46 * w + 0.252 * h - 8.9;
      return { rows: [{ k: 'Boer estimate', v: `${fmt(boer)} kg`, cls: 'hl' }, { k: 'James estimate', v: `${fmt(v.sex === 'f' ? 0.509 * w + 0.104 * h - 23.2 : 0.509 * w + 0.104 * h - 13.4)} kg` }] };
    },
  },
  {
    id: 'macro', code: 'HEALTH-08', name: 'Macro calculator', family: 'health',
    job: 'Split daily calories into grams of protein, carbs, and fat.',
    fields: [{ id: 'kcal', label: 'Daily calories', def: 2000 }, { id: 'split', label: 'Split', type: 'select', def: '40/30/30', options: [['40/30/30', 'Balanced 40/30/30 (P/C/F)'], ['50/25/25', 'Low-carb 50/25/25'], ['30/50/20', 'High-carb 30/50/20']] }],
    compute: (v) => {
      const k = num(v, 'kcal');
      if (!(k > 0)) return { rows: [], err: 'Calories must be positive.' };
      const [p, c, f] = (v.split ?? '40/30/30').split('/').map(Number);
      return {
        rows: [
          { k: 'Protein', v: `${fmt((k * p / 100) / 4)} g`, cls: 'hl' },
          { k: 'Carbs', v: `${fmt((k * c / 100) / 4)} g`, cls: 'hl' },
          { k: 'Fat', v: `${fmt((k * f / 100) / 9)} g`, cls: 'hl' },
        ],
        chart: macroChart(k, p, c, f),
      };
    },
  },
  {
    id: 'protein', code: 'HEALTH-09', name: 'Protein calculator', family: 'health',
    job: 'Grams of protein per day at a g-per-kg target.',
    fields: [W_KG, { id: 'gpk', label: 'Target', type: 'select', def: '1.6', options: [['0.8', '0.8 g/kg (RDA)'], ['1.2', '1.2 g/kg (active)'], ['1.6', '1.6 g/kg (muscle)'], ['2.2', '2.2 g/kg (cutting)']] }],
    compute: (v) => {
      const w = num(v, 'w'); const g = numOr(v, 'gpk', 1.6);
      if (!(w > 0) || !(g > 0)) return { rows: [], err: 'Weight and rate must be positive.' };
      return { rows: [{ k: 'Protein / day', v: `${fmt(w * g)} g`, cls: 'hl' }, { k: 'Per meal ×3', v: `${fmt((w * g) / 3)} g` }] };
    },
  },
  {
    id: 'fat-intake', code: 'HEALTH-10', name: 'Fat intake calculator', family: 'health',
    job: 'Grams of fat a calorie budget allows at a chosen percent.',
    fields: [{ id: 'kcal', label: 'Daily calories', def: 2000 }, { id: 'pct', label: 'Fat % of calories', type: 'select', def: '25', options: [['20', '20%'], ['25', '25%'], ['30', '30%'], ['35', '35%']] }],
    compute: (v) => {
      const k = num(v, 'kcal'); const p = num(v, 'pct') / 100;
      if (!(k > 0) || !(p > 0)) return { rows: [], err: 'Calories positive, percent positive.' };
      return { rows: [{ k: 'Fat / day', v: `${fmt((k * p) / 9)} g`, cls: 'hl' }] };
    },
  },
  {
    id: 'carbohydrate', code: 'HEALTH-11', name: 'Carbohydrate calculator', family: 'health',
    job: 'Grams of carbs a calorie budget allows at a chosen percent.',
    fields: [{ id: 'kcal', label: 'Daily calories', def: 2000 }, { id: 'pct', label: 'Carb % of calories', type: 'select', def: '50', options: [['30', '30%'], ['40', '40%'], ['50', '50%'], ['60', '60%']] }],
    compute: (v) => {
      const k = num(v, 'kcal'); const p = num(v, 'pct') / 100;
      if (!(k > 0) || !(p > 0)) return { rows: [], err: 'Calories positive, percent positive.' };
      return { rows: [{ k: 'Carbs / day', v: `${fmt((k * p) / 4)} g`, cls: 'hl' }] };
    },
  },
  {
    id: 'ideal-weight', code: 'HEALTH-12', name: 'Ideal weight calculator', family: 'health',
    job: 'Devine, Robinson, Miller, and Hamwi formulas side by side.',
    fields: [SEX, H_CM],
    compute: (v) => {
      const h = num(v, 'h');
      if (!(h > 120)) return { rows: [], err: 'Height must be a realistic adult height.' };
      const over = h - 152.4; // cm over 5ft
      const devine = v.sex === 'f' ? 45.5 + 0.91 * over : 50 + 0.91 * over;
      const robinson = v.sex === 'f' ? 49 + 1.7 * over : 56.2 + 1.41 * over;
      const miller = v.sex === 'f' ? 53.1 + 1.36 * over : 61.2 + 1.27 * over;
      const hamwi = v.sex === 'f' ? 45.5 + 2.2 * over : 50 + 2.2 * over;
      const avg = (devine + robinson + miller + hamwi) / 4;
      return { rows: [{ k: 'Devine', v: `${fmt(devine)} kg` }, { k: 'Robinson', v: `${fmt(robinson)} kg` }, { k: 'Miller', v: `${fmt(miller)} kg` }, { k: 'Hamwi', v: `${fmt(hamwi)} kg` }, { k: 'Average', v: `${fmt(avg)} kg`, cls: 'hl' }] };
    },
  },
  {
    id: 'healthy-weight', code: 'HEALTH-13', name: 'Healthy weight', family: 'health',
    job: 'The weight band a BMI of 18.5–24.9 maps to for your height.',
    fields: [H_CM],
    compute: (v) => {
      const h = num(v, 'h');
      if (!(h > 0)) return { rows: [], err: 'Height must be positive.' };
      return { rows: [{ k: 'From', v: `${fmt(18.5 * (h / 100) ** 2)} kg` }, { k: 'To', v: `${fmt(24.9 * (h / 100) ** 2)} kg`, cls: 'hl' }] };
    },
  },
  {
    id: 'overweight', code: 'HEALTH-14', name: 'Overweight threshold', family: 'health',
    job: 'The weight at which BMI crosses 25 for your height.',
    fields: [H_CM],
    compute: (v) => {
      const h = num(v, 'h');
      if (!(h > 0)) return { rows: [], err: 'Height must be positive.' };
      return { rows: [{ k: 'BMI 25 starts at', v: `${fmt(25 * (h / 100) ** 2)} kg`, cls: 'hl' }] };
    },
  },
  {
    id: 'calories-burned', code: 'HEALTH-15', name: 'Calories burned', family: 'health',
    job: 'MET values times body weight and time for common activities.',
    fields: [W_KG, { id: 'act', label: 'Activity', type: 'select', def: 'walk', options: [['walk', 'Walking 3.5 km/h (MET 3.5)'], ['run', 'Running 8 km/h (MET 8.3)'], ['bike', 'Cycling 20 km/h (MET 8)'], ['weights', 'Weight training (MET 5)'], ['swim', 'Swimming (MET 6)'], ['hike', 'Hiking (MET 6.5)']] }, { id: 'hrs', label: 'Hours', def: 1 }],
    compute: (v) => {
      const met: Record<string, number> = { walk: 3.5, run: 8.3, bike: 8, weights: 5, swim: 6, hike: 6.5 };
      const w = num(v, 'w'); const hrs = num(v, 'hrs');
      if (!(w > 0) || !(hrs > 0)) return { rows: [], err: 'Weight and hours must be positive.' };
      const kcal = (met[v.act] ?? 3.5) * w * hrs;
      return { rows: [{ k: 'Burned', v: `${Math.round(kcal)} kcal`, cls: 'hl' }], chart: caloriesChart(w, hrs) };
    },
  },
  {
    id: 'one-rep-max', code: 'HEALTH-16', name: 'One-rep max', family: 'health',
    job: 'Epley formula: estimated 1RM from weight and reps.',
    fields: [{ id: 'w', label: 'Weight lifted', def: 80 }, { id: 'reps', label: 'Reps performed', def: 5 }],
    compute: (v) => {
      const w = num(v, 'w'); const r = Math.round(num(v, 'reps'));
      if (!(w > 0) || !(r >= 1) || r > 15) return { rows: [], err: 'Weight positive, reps between 1 and 15.' };
      return { rows: [{ k: 'Estimated 1RM', v: `${fmt(w * (1 + r / 30))} kg`, cls: 'hl' }], chart: ormChart(w * (1 + r / 30)) };
    },
  },
  {
    id: 'target-heart-rate', code: 'HEALTH-17', name: 'Target heart rate', family: 'health',
    job: 'Max HR (220 − age) and the fat-aerobic zones.',
    fields: [AGE],
    compute: (v) => {
      const age = num(v, 'age');
      if (!(age > 0 && age < 120)) return { rows: [], err: 'Age must be between 1 and 119.' };
      const max = 220 - age;
      return { rows: [{ k: 'Max HR', v: `${max} bpm` }, { k: 'Fat burn 50–60%', v: `${Math.round(max * 0.5)}–${Math.round(max * 0.6)}` }, { k: 'Aerobic 70–85%', v: `${Math.round(max * 0.7)}–${Math.round(max * 0.85)}`, cls: 'hl' }] };
    },
  },
  {
    id: 'pace', code: 'HEALTH-18', name: 'Pace calculator', family: 'health',
    job: 'Time and distance to pace, plus a Riegel race prediction.',
    fields: [{ id: 'dist', label: 'Distance (km)', def: 10, group: 'pace' }, { id: 'min', label: 'Minutes', def: 50 }, { id: 'sec', label: 'Seconds', def: 0 }],
    compute: (v) => {
      const d = num(v, 'dist'); const t = num(v, 'min') + numOr(v, 'sec', 0) / 60;
      if (!(d > 0) || !(t > 0)) return { rows: [], err: 'Distance and time must be positive.' };
      const paceMin = t / d;
      const pred = (dd: number) => { const r = 1.06; const factor = Math.pow(dd / d, r); return t * factor; };
      return {
        rows: [
          { k: 'Pace', v: `${Math.floor(paceMin)}:${String(Math.round((paceMin % 1) * 60)).padStart(2, '0')} /km`, cls: 'hl' },
          { k: 'Per mile', v: `${Math.floor(paceMin * 1.60934)}:${String(Math.round(((paceMin * 1.60934) % 1) * 60)).padStart(2, '0')}` },
          { k: 'Predicted 5K', v: `${pred(5).toFixed(1)} min` },
          { k: 'Predicted half', v: `${pred(21.0975).toFixed(1)} min` },
        ],
        chart: paceChart(t, d),
        note: 'Riegel 1.06 extrapolation; short races run faster than predicted.',
      };
    },
  },
  {
    id: 'due-date', code: 'HEALTH-19', name: 'Due date calculator', family: 'health',
    job: 'Naegele’s rule: last period plus 280 days.',
    fields: [{ id: 'lmp', label: 'First day of last period', type: 'date', def: '2026-01-01' }],
    compute: (v) => {
      const lmp = new Date((v.lmp ?? '') + 'T00:00:00Z');
      if (Number.isNaN(lmp.getTime())) return { rows: [], err: 'Pick a valid last-period date.' };
      const due = new Date(lmp.getTime() + 280 * 86400000);
      const weeks = Math.floor((Date.now() - lmp.getTime()) / (7 * 86400000));
      return { rows: [{ k: 'Estimated due date', v: due.toISOString().slice(0, 10), cls: 'hl' }, { k: 'Gestational week', v: weeks >= 0 ? `${weeks}` : 'not started' }], note: '±2 weeks is normal; ultrasound governs.' };
    },
  },
  {
    id: 'ovulation', code: 'HEALTH-20', name: 'Ovulation calculator', family: 'health',
    job: 'Ovulation day and the fertile window from a 28-day cycle assumption.',
    fields: [{ id: 'lmp', label: 'First day of last period', type: 'date', def: '2026-01-01' }, { id: 'cycle', label: 'Cycle length (days)', def: 28 }],
    compute: (v) => {
      const lmp = new Date((v.lmp ?? '') + 'T00:00:00Z');
      const c = Math.round(num(v, 'cycle'));
      if (Number.isNaN(lmp.getTime()) || !(c >= 20 && c <= 45)) return { rows: [], err: 'Valid date and a cycle length of 20–45 days.' };
      const ov = new Date(lmp.getTime() + (c - 14) * 86400000);
      const start = new Date(ov.getTime() - 5 * 86400000);
      return {
        rows: [
          { k: 'Ovulation ≈', v: ov.toISOString().slice(0, 10), cls: 'hl' },
          { k: 'Fertile window', v: `${start.toISOString().slice(0, 10)} → ${new Date(ov.getTime() + 86400000).toISOString().slice(0, 10)}` },
        ],
        note: 'Assumes ovulation 14 days before the next period.',
      };
    },
  },
  {
    id: 'conception', code: 'HEALTH-21', name: 'Conception calculator', family: 'health',
    job: 'The likely conception date window around ovulation.',
    fields: [{ id: 'lmp', label: 'First day of last period', type: 'date', def: '2026-01-01' }, { id: 'cycle', label: 'Cycle length (days)', def: 28 }],
    compute: (v) => {
      const lmp = new Date((v.lmp ?? '') + 'T00:00:00Z');
      const c = Math.round(num(v, 'cycle'));
      if (Number.isNaN(lmp.getTime()) || !(c >= 20 && c <= 45)) return { rows: [], err: 'Valid date and cycle 20–45 days.' };
      const ov = new Date(lmp.getTime() + (c - 14) * 86400000);
      return { rows: [{ k: 'Likely conception', v: `≈ ${ov.toISOString().slice(0, 10)} (sperm lives ~5 days, egg ~1)`, cls: 'hl' }] };
    },
  },
  {
    id: 'period', code: 'HEALTH-22', name: 'Period predictor', family: 'health',
    job: 'Next period and fertile window from last period and cycle length.',
    fields: [{ id: 'lmp', label: 'First day of last period', type: 'date', def: '2026-01-01' }, { id: 'cycle', label: 'Cycle length (days)', def: 28 }],
    compute: (v) => {
      const lmp = new Date((v.lmp ?? '') + 'T00:00:00Z');
      const c = Math.round(num(v, 'cycle'));
      if (Number.isNaN(lmp.getTime()) || !(c >= 20 && c <= 45)) return { rows: [], err: 'Valid date and cycle 20–45 days.' };
      const next = new Date(lmp.getTime() + c * 86400000);
      return { rows: [{ k: 'Next period ≈', v: next.toISOString().slice(0, 10), cls: 'hl' }, { k: 'Fertile window opens', v: new Date(lmp.getTime() + (c - 19) * 86400000).toISOString().slice(0, 10) }] };
    },
  },
  {
    id: 'pregnancy', code: 'HEALTH-23', name: 'Pregnancy calculator', family: 'health',
    job: 'Weeks and trimester today from the last period, plus due date.',
    fields: [{ id: 'lmp', label: 'First day of last period', type: 'date', def: '2026-01-01' }],
    compute: (v) => {
      const lmp = new Date((v.lmp ?? '') + 'T00:00:00Z');
      if (Number.isNaN(lmp.getTime())) return { rows: [], err: 'Pick a valid last-period date.' };
      const days = Math.floor((Date.now() - lmp.getTime()) / 86400000);
      if (days < 0) return { rows: [], err: 'Last period is in the future.' };
      const w = Math.floor(days / 7); const d = days % 7;
      const tri = w < 13 ? 'first' : w < 27 ? 'second' : 'third';
      return { rows: [{ k: 'Gestational age', v: `${w} weeks ${d} days`, cls: 'hl' }, { k: 'Trimester', v: tri }, { k: 'Due date', v: new Date(lmp.getTime() + 280 * 86400000).toISOString().slice(0, 10) }] };
    },
  },
  {
    id: 'pregnancy-weight-gain', code: 'HEALTH-24', name: 'Pregnancy weight gain', family: 'health',
    job: 'IOM total-gain ranges for your pre-pregnancy BMI class.',
    fields: [SEX, AGE, H_CM, W_KG],
    compute: (v) => {
      const h = num(v, 'h'); const w = num(v, 'w');
      if (!(h > 0) || !(w > 0)) return { rows: [], err: 'Height and weight must be positive.' };
      const bmi = w / (h / 100) ** 2;
      const ranges: [number, number, number, string][] = [
        [18.5, 12.5, 18, 'underweight'], [25, 11.5, 16, 'normal'], [30, 7, 11.5, 'overweight'], [Infinity, 5, 9, 'obese'],
      ];
      const r = ranges.find(([lim]) => bmi < lim)!;
      return { rows: [{ k: 'Pre-pregnancy BMI', v: fmt(bmi) }, { k: 'Recommended total gain', v: `${r[1]}–${r[2]} kg (${r[3]})`, cls: 'hl' }], note: 'IOM ranges for singleton pregnancy.' };
    },
  },
  {
    id: 'gfr', code: 'HEALTH-25', name: 'GFR (kidney) calculator', family: 'health',
    job: 'CKD-EPI 2021 eGFR from serum creatinine, age, and sex.',
    fields: [SEX, AGE, { id: 'scr', label: 'Serum creatinine (µmol/L)', def: 80 }],
    compute: (v) => {
      const scr = num(v, 'scr'); const age = num(v, 'age');
      if (!(scr > 0) || !(age > 17)) return { rows: [], err: 'Creatinine positive, age over 17.' };
      const k = v.sex === 'f' ? 0.7 : 0.9;
      const a = v.sex === 'f' ? -0.241 : -0.302;
      const scrK = scr / k;
      const e = 142 * Math.pow(Math.min(scrK, 1), a) * Math.pow(Math.max(scrK, 1), -1.2) * Math.pow(0.9932, age) * (v.sex === 'f' ? 1.012 : 1);
      const stage = e >= 90 ? 'G1 normal' : e >= 60 ? 'G2 mild' : e >= 45 ? 'G2a–G3a mild-mod' : e >= 30 ? 'G3b moderate' : e >= 15 ? 'G4 severe' : 'G5 failure';
      return { rows: [{ k: 'eGFR', v: `${Math.round(e)} mL/min/1.73m²`, cls: 'hl' }, { k: 'CKD stage', v: stage }], note: 'CKD-EPI 2021; not a diagnosis.' };
    },
  },
  {
    id: 'body-type', code: 'HEALTH-26', name: 'Body type / frame', family: 'health',
    job: 'Wrist-vs-height frame size, the old somatotype shorthand.',
    fields: [SEX, H_CM, { id: 'wrist', label: 'Wrist circumference (cm)', def: 16 }],
    compute: (v) => {
      const h = num(v, 'h'); const wr = num(v, 'wrist');
      if (!(h > 0) || !(wr > 0)) return { rows: [], err: 'Height and wrist must be positive.' };
      const ratio = wr / h;
      const frame = ratio < 0.0925 ? 'small' : ratio < 0.105 ? 'medium' : 'large';
      const type = v.sex === 'f'
        ? (frame === 'small' ? 'ectomorph-leaning' : frame === 'medium' ? 'mesomorph-leaning' : 'endomorph-leaning')
        : (frame === 'small' ? 'ectomorph-leaning' : frame === 'medium' ? 'mesomorph-leaning' : 'endomorph-leaning');
      return { rows: [{ k: 'Frame', v: frame, cls: 'hl' }, { k: 'Shorthand', v: type }], note: 'Frame size is a rough skeletal proxy; somatotypes are pop-science, not medicine.' };
    },
  },
  {
    id: 'bsa', code: 'HEALTH-27', name: 'Body surface area', family: 'health',
    job: 'Mosteller BSA for dosing and clinical reference.',
    fields: [H_CM, W_KG],
    compute: (v) => {
      const h = num(v, 'h'); const w = num(v, 'w');
      if (!(h > 0) || !(w > 0)) return { rows: [], err: 'Height and weight must be positive.' };
      return { rows: [{ k: 'BSA (Mosteller)', v: `${fmt(Math.sqrt((h * w) / 3600), 2)} m²`, cls: 'hl' }] };
    },
  },
  {
    id: 'bac', code: 'HEALTH-28', name: 'BAC calculator', family: 'health',
    job: 'Widmark estimate of blood alcohol from drinks, weight, and time.',
    fields: [SEX, W_KG, { id: 'drinks', label: 'Standard drinks', def: 2 }, { id: 'hrs', label: 'Hours since first drink', def: 1 }],
    compute: (v) => {
      const w = num(v, 'w'); const d = num(v, 'drinks'); const hrs = num(v, 'hrs');
      if (!(w > 0) || !(d >= 0) || !(hrs >= 0)) return { rows: [], err: 'Weight positive; drinks and hours non-negative.' };
      const r = v.sex === 'f' ? 0.55 : 0.68;
      const grams = d * 14; // a standard drink ≈ 14 g ethanol
      const bac = grams / (w * r) - 0.15 * hrs; // ‰ per Widmark, β = 0.15‰/h
      return { rows: [{ k: 'Estimated BAC', v: `${Math.max(bac, 0).toFixed(2)}‰`, cls: 'hl' }, { k: 'Rough mg/dL', v: `${Math.round(Math.max(bac, 0) * 100)}` }], chart: bacChart(grams, w, r), note: 'Widmark approximation; only a clock sobers you. Do not drive on an estimate.' };
    },
  },
];