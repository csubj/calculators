// MISC family: the everyday long tail from the calculator.net catalog —
// clocks, kitchens, garages, gyms, and the occasional shrug.
// Pure data + pure compute, exactly like the fin family: the generic spec
// page renders one of these per tool. No network, ever: time zones use the
// built-in Intl, randomness uses crypto.getRandomValues, currencies are
// whatever you type. Every compute returns rows or an err naming the
// offending input; nothing throws.
import { num, numOr, type Spec, type Field } from '../spec';

// ---------- tiny formatting helpers ----------

/** Finite number → shortest friendly string; NaN/Infinity → em dash. */
const fx = (x: number, dp = 2): string => (Number.isFinite(x) ? String(+x.toFixed(dp)) : '—');
/** Percent with % suffix. */
const pc = (x: number, dp = 1): string => (Number.isFinite(x) ? `${+x.toFixed(dp)}%` : '—');
const pad2 = (n: number): string => String(n).padStart(2, '0');

// ---------- time-of-day helpers ----------

const RE_HM = /^(\d{1,2}):([0-5]\d)$/;
/** 'H:MM' (24 h) → minutes since midnight; null when unparsable. */
function mins(s: string | undefined): number | null {
  const m = RE_HM.exec((s ?? '').trim());
  if (!m) return null;
  const h = Number(m[1]); const mm = Number(m[2]);
  return h < 24 ? h * 60 + mm : null;
}
/** Minutes (any range) → 'HH:MM' wrapped into a day. */
const hhmm = (t: number): string => `${pad2(Math.floor((((t % 1440) + 1440) % 1440) / 60))}:${pad2((t % 60 + 60) % 60)}`;
/** 'H:MM' or bare decimal hours → hours; null when unparsable. */
function hours(s: string | undefined): number | null {
  const raw = (s ?? '').trim();
  const m = RE_HM.exec(raw);
  if (m) return Number(m[1]) + Number(m[2]) / 60;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

// ---------- date helpers ----------

const RE_YMD = /^(\d{4})-(\d{2})-(\d{2})$/;
/** 'YYYY-MM-DD' → local Date; null when not a real calendar day. */
function ymd(s: string | undefined): Date | null {
  const m = RE_YMD.exec((s ?? '').trim());
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return d.getFullYear() === Number(m[1]) && d.getMonth() === Number(m[2]) - 1 && d.getDate() === Number(m[3]) ? d : null;
}
const RE_DTM = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{1,2}):([0-5]\d)$/;
/** 'YYYY-MM-DDTHH:MM' (datetime-local) → local Date; null when invalid. */
function dtm(s: string | undefined): Date | null {
  const m = RE_DTM.exec((s ?? '').trim());
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]));
  return d.getMonth() === Number(m[2]) - 1 && d.getDate() === Number(m[3]) ? d : null;
}
/** Date → 'Sat, Jan 4, 2025'; Intl is built in, not fetched. */
const dateStr = (d: Date): string => {
  try { return new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }).format(d); }
  catch { return d.toDateString(); }
};
const DAY = 86400000;

/** ISO-8601 week number (Thursday rule). */
function isoWeek(d: Date): number {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  t.setUTCDate(t.getUTCDate() - ((t.getUTCDay() + 6) % 7) + 3);
  const first = new Date(Date.UTC(t.getUTCFullYear(), 0, 4));
  first.setUTCDate(first.getUTCDate() - ((first.getUTCDay() + 6) % 7) + 3);
  return 1 + Math.round((t.getTime() - first.getTime()) / 604800000);
}

/** Uniform integer in [0, max) from crypto; no modulo bias. */
function randBelow(max: number): number | null {
  const c = globalThis.crypto;
  if (!c || typeof c.getRandomValues !== 'function') return null;
  const buf = new Uint32Array(1);
  const limit = Math.floor(4294967296 / max) * max;
  let x = 0;
  do { c.getRandomValues(buf); x = buf[0]; } while (x >= limit);
  return x % max;
}

// ---------- unit-conversion tables (exact factors where defined) ----------

type Entry = [key: string, label: string, factor: number]; // factor → base unit of its category
const CATS: Record<string, string> = {
  length: 'Length', mass: 'Mass', volume: 'Volume', temperature: 'Temperature',
  speed: 'Speed', area: 'Area', time: 'Time', data: 'Data', fuel: 'Fuel economy',
};
// Base units: length→m, mass→kg, volume→L, speed→m/s, area→m², time→s, data→bit.
// Temperature and fuel are pivoted by formula, not by factor.
const CONV: Record<string, Entry[]> = {
  length: [
    ['mm', 'millimetre (mm)', 0.001], ['cm', 'centimetre (cm)', 0.01], ['m', 'metre (m)', 1], ['km', 'kilometre (km)', 1000],
    ['in', 'inch (in)', 0.0254], ['ft', 'foot (ft)', 0.3048], ['yd', 'yard (yd)', 0.9144], ['mi', 'mile (mi)', 1609.344], ['nmi', 'nautical mile', 1852],
  ],
  mass: [
    ['mg', 'milligram (mg)', 0.000001], ['g', 'gram (g)', 0.001], ['kg', 'kilogram (kg)', 1], ['t', 'tonne (t)', 1000],
    ['oz', 'ounce (oz)', 0.028349523125], ['lb', 'pound (lb)', 0.45359237], ['st', 'stone (st)', 6.35029318],
  ],
  volume: [
    ['ml', 'millilitre (mL)', 0.001], ['l', 'litre (L)', 1], ['m3', 'cubic metre (m³)', 1000],
    ['tsp', 'teaspoon (US)', 0.00492892159375], ['tbsp', 'tablespoon (US)', 0.01478676478125],
    ['cup', 'cup (US)', 0.2365882365], ['pt', 'pint (US)', 0.473176473], ['qt', 'quart (US)', 0.946352946], ['gal', 'gallon (US)', 3.785411784],
  ],
  temperature: [['c', '°C', 1], ['f', '°F', 1], ['k', 'kelvin (K)', 1]],
  speed: [
    ['kmh', 'km/h', 1 / 3.6], ['mph', 'mph', 0.44704], ['ms', 'm/s', 1], ['kn', 'knot (kn)', 0.514444], ['fs', 'ft/s', 0.3048],
  ],
  area: [
    ['m2', 'square metre (m²)', 1], ['km2', 'square kilometre (km²)', 1000000], ['ha', 'hectare (ha)', 10000],
    ['acre', 'acre', 4046.8564224], ['sqin', 'square inch (in²)', 0.00064516], ['sqft', 'square foot (ft²)', 0.09290304],
    ['sqyd', 'square yard (yd²)', 0.83612736], ['sqmi', 'square mile (mi²)', 2589988.110336],
  ],
  time: [
    ['ms', 'millisecond (ms)', 0.001], ['s', 'second (s)', 1], ['min', 'minute (min)', 60], ['h', 'hour (h)', 3600],
    ['day', 'day (d)', 86400], ['week', 'week (wk)', 604800],
  ],
  data: [
    ['bit', 'bit', 1], ['B', 'byte (B)', 8], ['kB', 'kilobyte (kB)', 8000], ['MB', 'megabyte (MB)', 8000000],
    ['GB', 'gigabyte (GB)', 8000000000], ['TB', 'terabyte (TB)', 8000000000000],
    ['KiB', 'kibibyte (KiB)', 8192], ['MiB', 'mebibyte (MiB)', 8388608], ['GiB', 'gibibyte (GiB)', 8589934592], ['TiB', 'tebibyte (TiB)', 8796093022208],
  ],
  fuel: [['l100', 'L/100 km', 1], ['kml', 'km/L', 1], ['mpg', 'MPG (US)', 1]],
};
const convFields: Field[] = [
  { id: 'cat', label: 'Category', type: 'select', def: 'length', options: Object.keys(CONV).map((k) => [k, CATS[k]] as [string, string]) },
  { id: 'val', label: 'Value', def: 100 },
];
for (const k of Object.keys(CONV)) {
  const opts = CONV[k].map(([key, label]) => [key, label] as [string, string]);
  convFields.push({ id: `from_${k}`, label: `From (${CATS[k]})`, type: 'select', def: CONV[k][0][0], options: opts, showIf: ['cat', k] });
  convFields.push({ id: `to_${k}`, label: `To (${CATS[k]})`, type: 'select', def: CONV[k][Math.min(1, CONV[k].length - 1)][0], options: opts, showIf: ['cat', k] });
}
const MPG_PER_L100 = 235.214583; // US gallons

// ---------- shoe-size formulas (approximate; brands vary) ----------

/** Any supported size → foot length in cm. */
function shoeCm(unit: string, n: number): number | null {
  switch (unit) {
    case 'usm': return ((n + 24) / 3) * 2.54;
    case 'usw': return ((n + 21) / 3) * 2.54;
    case 'uk': return ((n + 26) / 3) * 2.54;
    case 'eu': return n / 1.5 - 1.5;
    case 'cm': return n;
    default: return null;
  }
}
function shoeFromCm(unit: string, cm: number): number | null {
  const inch = cm / 2.54;
  switch (unit) {
    case 'usm': return Math.round((3 * inch - 24) * 2) / 2;
    case 'usw': return Math.round((3 * inch - 21) * 2) / 2;
    case 'uk': return Math.round((3 * inch - 26) * 2) / 2;
    case 'eu': return Math.round(cm * 1.5 + 1.5);
    case 'cm': return Math.round(cm * 2) / 2;
    default: return null;
  }
}
const SHOE_UNITS: [string, string][] = [['usm', "US men"], ['usw', "US women"], ['uk', 'UK'], ['eu', 'EU'], ['cm', 'cm (foot)']];

// ---------- molecular-weight element table ----------

const EL: Record<string, number> = {
  H: 1.008, He: 4.0026, Li: 6.94, Be: 9.0122, B: 10.81, C: 12.011, N: 14.007, O: 15.999, F: 18.998, Ne: 20.18,
  Na: 22.99, Mg: 24.305, Al: 26.982, Si: 28.085, P: 30.974, S: 32.06, Cl: 35.45, Ar: 39.948, K: 39.098, Ca: 40.078,
  Ti: 47.867, Cr: 51.996, Mn: 54.938, Fe: 55.845, Ni: 58.693, Cu: 63.546, Zn: 65.38, Br: 79.904, Ag: 107.868, I: 126.904,
};

export const SPECS: Spec[] = [
  {
    id: 'age', code: 'MISC-01', name: 'Age calculator', family: 'misc',
    job: 'Date of birth to exact age, days lived, and the next birthday.',
    fields: [{ id: 'dob', label: 'Date of birth', type: 'date', def: '1995-08-20' }],
    compute: (v) => {
      const d0 = ymd(v.dob);
      if (!d0) return { rows: [], err: 'Date of birth (YYYY-MM-DD).' };
      const now = new Date();
      if (d0.getTime() > now.getTime()) return { rows: [], err: 'Date of birth is in the future.' };
      let y = now.getFullYear() - d0.getFullYear();
      let m = now.getMonth() - d0.getMonth();
      let dd = now.getDate() - d0.getDate();
      if (dd < 0) { m -= 1; dd += new Date(now.getFullYear(), now.getMonth(), 0).getDate(); }
      if (m < 0) { m += 12; y -= 1; }
      const days = Math.floor((now.getTime() - d0.getTime()) / DAY);
      const next = new Date(now.getFullYear(), d0.getMonth(), d0.getDate());
      if (next.getTime() < new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) next.setFullYear(now.getFullYear() + 1);
      const inDays = Math.round((next.getTime() - new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) / DAY);
      return {
        rows: [
          { k: 'Age', v: `${y} years, ${m} months, ${dd} days`, cls: 'hl' },
          { k: 'Days lived', v: days.toLocaleString('en-US'), cls: 'hl' },
          { k: 'Next birthday', v: `${dateStr(next)} — in ${inDays} day${inDays === 1 ? '' : 's'} (turning ${next.getFullYear() - d0.getFullYear()})` },
        ],
        note: 'Local calendar dates; nothing is fetched.',
      };
    },
  },
  {
    id: 'time-add', code: 'MISC-02', name: 'Time add / subtract calculator', family: 'misc',
    job: 'Add or subtract hours and minutes from a clock time.',
    fields: [
      { id: 'time', label: 'Start time (HH:MM, 24 h)', def: '22:45' },
      { id: 'mode', label: 'Direction', type: 'select', def: 'add', options: [['add', 'Add'], ['sub', 'Subtract']] },
      { id: 'h', label: 'Hours', def: 1 }, { id: 'm', label: 'Minutes', def: 30 },
    ],
    compute: (v) => {
      const base = mins(v.time);
      if (base === null) return { rows: [], err: 'Start time (HH:MM, 24 h).' };
      const h = numOr(v, 'h', 0); const mm = numOr(v, 'm', 0);
      if (!(h >= 0) || !(mm >= 0)) return { rows: [], err: 'Hours and minutes must be non-negative.' };
      const delta = Math.round(h * 60 + mm);
      const out = v.mode === 'sub' ? base - delta : base + delta;
      const wrap = Math.floor(out / 1440);
      return {
        rows: [
          { k: 'Result', v: hhmm(out), cls: 'hl' },
          { k: 'Elapsed', v: `${Math.floor(delta / 60)} h ${delta % 60} min` },
        ],
        note: wrap !== 0 ? `Crosses ${wrap > 0 ? `${wrap} day${wrap > 1 ? 's' : ''} forward` : `${-wrap} day${wrap < -1 ? 's' : ''} back`} — the clock time shown is on the wrapped day.` : undefined,
      };
    },
  },
  {
    id: 'hours', code: 'MISC-03', name: 'Work-hours calculator', family: 'misc',
    job: 'Start and end times minus a break, with an overnight shift toggle.',
    fields: [
      { id: 'start', label: 'Start (HH:MM)', def: '09:00' },
      { id: 'end', label: 'End (HH:MM)', def: '17:30' },
      { id: 'brk', label: 'Break (minutes)', def: 30 },
      { id: 'overnight', label: 'Overnight shift', type: 'select', def: 'no', options: [['no', 'No'], ['yes', 'Yes — end passes midnight']] },
    ],
    compute: (v) => {
      const s = mins(v.start); const e0 = mins(v.end);
      if (s === null) return { rows: [], err: 'Start time (HH:MM).' };
      if (e0 === null) return { rows: [], err: 'End time (HH:MM).' };
      const e = e0 + (v.overnight === 'yes' ? 1440 : 0);
      if (e <= s) return { rows: [], err: 'End time is not after the start time.' };
      const brk = numOr(v, 'brk', 0);
      if (!(brk >= 0)) return { rows: [], err: 'Break minutes must be non-negative.' };
      const gross = e - s; const net = Math.max(0, gross - Math.min(brk, gross));
      return {
        rows: [
          { k: 'Gross hours', v: `${fx(gross / 60, 2)} h (${hhmm(gross)})` },
          { k: 'Unpaid break', v: `${fx(brk / 60, 2)} h` },
          { k: 'Net hours', v: `${fx(net / 60, 2)} h (${hhmm(net)})`, cls: 'hl' },
        ],
      };
    },
  },
  {
    id: 'gpa', code: 'MISC-04', name: 'GPA calculator', family: 'misc',
    job: '“grade,credits” lines on a 4.0 scale to a credit-weighted GPA.',
    fields: [{ id: 'grades', label: 'Courses — “grade,credits” separated by ;', def: 'A,4; B+,3; B,3; A-,3; C,3' }],
    compute: (v) => {
      const MAP: Record<string, number> = { 'a+': 4, a: 4, 'a-': 3.7, 'b+': 3.3, b: 3, 'b-': 2.7, 'c+': 2.3, c: 2, 'c-': 1.7, 'd+': 1.3, d: 1, 'd-': 0.7, f: 0 };
      const segs = (v.grades ?? '').split(/[;\n]/).map((s) => s.trim()).filter(Boolean);
      if (!segs.length) return { rows: [], err: 'Courses list — try “A,4; B+,3”.' };
      const rows: (string | number)[][] = [];
      let pts = 0; let credits = 0;
      for (const seg of segs) {
        const parts = seg.split(/[,\s]+/).filter(Boolean);
        if (parts.length !== 2) return { rows: [], err: `Course “${seg}” — use “grade,credits”.` };
        const g = parts[0].toLowerCase();
        if (!(g in MAP)) return { rows: [], err: `Grade “${parts[0]}” is not on the 4.0 scale.` };
        const cr = Number(parts[1]);
        if (!(cr > 0)) return { rows: [], err: `Credits “${parts[1]}” in “${seg}” must be positive.` };
        pts += MAP[g] * cr; credits += cr;
        rows.push([parts[0].toUpperCase(), cr, MAP[g].toFixed(1)]);
      }
      if (!(credits > 0)) return { rows: [], err: 'Total credits must be positive.' };
      return {
        rows: [
          { k: 'Weighted GPA', v: (pts / credits).toFixed(2), cls: 'hl' },
          { k: 'Credits', v: String(credits) },
          { k: 'Courses', v: String(segs.length) },
        ],
        list: { head: ['Grade', 'Credits', 'Points'], rows },
      };
    },
  },
  {
    id: 'grade', code: 'MISC-05', name: 'Grade calculator', family: 'misc',
    job: 'A percentage to the letter grade and 4.0 points behind it.',
    fields: [{ id: 'pct', label: 'Score (%)', def: 87.5 }],
    compute: (v) => {
      const p = num(v, 'pct');
      if (!(p >= 0 && p <= 100)) return { rows: [], err: 'Score must be a percentage from 0 to 100.' };
      const TABLE: [number, string, number][] = [[97, 'A+', 4], [93, 'A', 4], [90, 'A-', 3.7], [87, 'B+', 3.3], [83, 'B', 3], [80, 'B-', 2.7], [77, 'C+', 2.3], [73, 'C', 2], [70, 'C-', 1.7], [67, 'D+', 1.3], [63, 'D', 1], [60, 'D-', 0.7], [0, 'F', 0]];
      const hit = TABLE.find(([lo]) => p >= lo)!;
      return {
        rows: [
          { k: 'Letter grade', v: hit[1], cls: 'hl' },
          { k: 'GPA points', v: hit[2].toFixed(1) },
          { k: 'Result', v: hit[2] >= 0.7 ? 'Passing' : 'Failing', cls: hit[2] >= 0.7 ? '' : 'err' },
        ],
        note: 'Typical US scale (A ≥ 93, F < 60); your syllabus governs.',
      };
    },
  },
  {
    id: 'height-prediction', code: 'MISC-06', name: 'Height prediction calculator', family: 'misc',
    job: 'Mid-parental height from both parents, ±5 cm range.',
    fields: [
      { id: 'sex', label: 'Child', type: 'select', def: 'boy', options: [['boy', 'Boy'], ['girl', 'Girl']] },
      { id: 'unit', label: 'Unit', type: 'select', def: 'cm', options: [['cm', 'cm'], ['in', 'inches']] },
      { id: 'mom', label: "Mother's height", def: 165 }, { id: 'dad', label: "Father's height", def: 178 },
    ],
    compute: (v) => {
      const toCm = (x: number) => (v.unit === 'in' ? x * 2.54 : x);
      const mom = toCm(num(v, 'mom')); const dad = toCm(num(v, 'dad'));
      if (!(mom > 60 && mom < 250) || !(dad > 60 && dad < 250)) return { rows: [], err: 'Parental heights — check the unit fields.' };
      const mid = v.sex === 'boy' ? (mom + dad + 13) / 2 : (mom + dad - 13) / 2;
      const show = (cm: number) => (v.unit === 'in' ? `${(cm / 2.54).toFixed(1)} in` : `${cm.toFixed(0)} cm`);
      return {
        rows: [
          { k: 'Predicted height', v: show(mid), cls: 'hl' },
          { k: 'Likely range', v: `${show(mid - 5)} – ${show(mid + 5)}` },
        ],
        note: 'Tanner mid-parental method; siblings and nutrition shift this ±5 cm.',
      };
    },
  },
  {
    id: 'concrete', code: 'MISC-07', name: 'Concrete calculator', family: 'misc',
    job: 'Slab length, width, and thickness to volume and 20 kg bags.',
    fields: [
      { id: 'l', label: 'Length (cm)', def: 300, group: 'length' }, { id: 'w', label: 'Width (cm)', def: 200, group: 'length' }, { id: 't', label: 'Thickness (cm)', def: 10, group: 'length' },
    ],
    compute: (v) => {
      const l = num(v, 'l'); const w = num(v, 'w'); const t = num(v, 't');
      if (!(l > 0) || !(w > 0) || !(t > 0)) return { rows: [], err: 'Length, width, and thickness must all be positive.' };
      const m3 = (l * w * t) / 1e6;
      const kg = m3 * 2400; // cured density
      return {
        rows: [
          { k: 'Volume', v: `${fx(m3, 3)} m³`, cls: 'hl' },
          { k: 'Cubic yards', v: fx(m3 * 1.30795, 2) },
          { k: 'Weight', v: `${fx(kg / 1000, 2)} t` },
          { k: '20 kg bags', v: String(Math.ceil(kg / 20)), cls: 'hl' },
        ],
        note: '2400 kg/m³ ready-mix; order ~10% extra for spill and waste.',
      };
    },
  },
  {
    id: 'bra-size', code: 'MISC-08', name: 'Bra size calculator', family: 'misc',
    job: 'Underband and bust tape measurements to a US band + cup.',
    fields: [
      { id: 'under', label: 'Underbust (in)', def: 32 }, { id: 'bust', label: 'Bust (in)', def: 36 },
    ],
    compute: (v) => {
      const u = num(v, 'under'); const b = num(v, 'bust');
      if (!(u >= 20 && u <= 60)) return { rows: [], err: 'Underbust measurement (20–60 in).' };
      if (!(b >= 25 && b <= 70)) return { rows: [], err: 'Bust measurement (25–70 in).' };
      const band = Math.max(24, Math.round(u / 2) * 2);
      const diff = b - band;
      if (diff < 0) return { rows: [], err: 'Bust measurement below the underband.' };
      const CUPS = ['AA', 'A', 'B', 'C', 'D', 'DD', 'DDD/F', 'G', 'H', 'I', 'J', 'K'];
      const idx = Math.round(diff);
      const cup = CUPS[Math.min(idx, CUPS.length - 1)];
      return {
        rows: [
          { k: 'Suggested size', v: `${band}${cup}`, cls: 'hl' },
          { k: 'Band', v: String(band) },
          { k: 'Cup', v: cup },
          { k: 'Band-to-bust gap', v: `${fx(diff, 1)} in` },
        ],
        note: 'Soft-tape sizing is a starting point; fit by feel before buying.',
      };
    },
  },
  {
    id: 'password', code: 'MISC-09', name: 'Password generator', family: 'misc',
    job: 'Length and character-set toggles to a locally generated string.',
    fields: [
      { id: 'len', label: 'Length', def: 16 },
      { id: 'upper', label: 'Uppercase', type: 'select', def: 'yes', options: [['yes', 'Yes'], ['no', 'No']] },
      { id: 'lower', label: 'Lowercase', type: 'select', def: 'yes', options: [['yes', 'Yes'], ['no', 'No']] },
      { id: 'digits', label: 'Digits', type: 'select', def: 'yes', options: [['yes', 'Yes'], ['no', 'No']] },
      { id: 'symbols', label: 'Symbols', type: 'select', def: 'yes', options: [['yes', 'Yes'], ['no', 'No']] },
    ],
    compute: (v) => {
      const len = Math.round(num(v, 'len'));
      if (!(len >= 4 && len <= 128)) return { rows: [], err: 'Length — use 4 to 128 characters.' };
      const sets: string[] = [];
      if (v.upper !== 'no') sets.push('ABCDEFGHJKLMNPQRSTUVWXYZ');
      if (v.lower !== 'no') sets.push('abcdefghijkmnopqrstuvwxyz');
      if (v.digits !== 'no') sets.push('23456789');
      if (v.symbols !== 'no') sets.push('!@#$%^&*()-_=+[]{}:,.?');
      if (!sets.length) return { rows: [], err: 'Turn on at least one character set.' };
      const pool = sets.join('');
      let out = '';
      for (let i = 0; i < len; i++) {
        const r = randBelow(pool.length);
        if (r === null) return { rows: [], err: 'No crypto source available in this runtime.' };
        out += pool[r];
      }
      return {
        rows: [
          { k: 'Password', v: out, cls: 'hl' },
          { k: 'Length', v: String(len) },
          { k: 'Character pool', v: String(pool.length) },
        ],
        note: 'Generated with crypto.getRandomValues (no modulo bias); never leaves the page.',
      };
    },
  },
  {
    id: 'dice', code: 'MISC-10', name: 'Dice roller', family: 'misc',
    job: 'Number of dice and sides to individual rolls and a total.',
    fields: [{ id: 'count', label: 'Number of dice', def: 3 }, { id: 'sides', label: 'Sides per die', def: 6 }],
    compute: (v) => {
      const n = Math.round(num(v, 'count')); const s = Math.round(num(v, 'sides'));
      if (!(n >= 1 && n <= 100)) return { rows: [], err: 'Number of dice — use 1 to 100.' };
      if (!(s >= 2 && s <= 1000)) return { rows: [], err: 'Sides per die — use 2 to 1000.' };
      const rolls: number[] = [];
      let total = 0;
      for (let i = 0; i < n; i++) {
        const r = 1 + Math.floor(Math.random() * s);
        rolls.push(r); total += r;
      }
      return {
        rows: [
          { k: 'Rolls', v: rolls.join(', '), cls: 'hl' },
          { k: 'Total', v: String(total), cls: 'hl' },
          { k: 'Average per die', v: (total / n).toFixed(2) },
          { k: 'Possible range', v: `${n} – ${n * s}` },
        ],
        note: 'Uniform Math.random rolls — refresh to reroll.',
      };
    },
  },
  {
    id: 'conversion', code: 'MISC-11', name: 'Unit conversion calculator', family: 'misc',
    job: 'Pick a category, a from-unit, and a to-unit; exact factors.',
    fields: convFields,
    compute: (v) => {
      const cat = v.cat ?? 'length';
      const table = CONV[cat] ?? CONV.length;
      const x = num(v, 'val');
      if (!Number.isFinite(x)) return { rows: [], err: 'Value — enter a number to convert.' };
      const from = v[`from_${cat}`] ?? table[0][0];
      const to = v[`to_${cat}`] ?? table[0][0];
      const conv = (x: number): string => (Number.isFinite(x) ? String(+x.toPrecision(10)) : '—');
      if (cat === 'temperature') {
        const toC = (u: string, n: number) => (u === 'f' ? ((n - 32) * 5) / 9 : u === 'k' ? n - 273.15 : n);
        const c = toC(from, x);
        const out = to === 'f' ? (c * 9) / 5 + 32 : to === 'k' ? c + 273.15 : c;
        return { rows: [{ k: `${conv(x)} ${from === 'c' ? '°C' : from === 'f' ? '°F' : 'K'} =`, v: `${conv(out)} ${to === 'c' ? '°C' : to === 'f' ? '°F' : 'K'}`, cls: 'hl' }], note: 'Absolute conversions — nothing is fetched.' };
      }
      if (cat === 'fuel') {
        if (!(x > 0)) return { rows: [], err: 'Fuel economy must be positive.' };
        const toL100 = (u: string, n: number) => (u === 'l100' ? n : u === 'kml' ? 100 / n : MPG_PER_L100 / n);
        const fromL100 = (u: string, p: number) => (u === 'l100' ? p : u === 'kml' ? 100 / p : MPG_PER_L100 / p);
        const piv = toL100(from, x);
        if (!Number.isFinite(piv) || piv <= 0) return { rows: [], err: 'Fuel economy value.' };
        return { rows: [{ k: `${conv(x)} ${from} =`, v: `${conv(fromL100(to, piv))} ${to}`, cls: 'hl' }], note: 'MPG is US gallons; economy units invert, so 0 is meaningless.' };
      }
      const fac = (u: string) => table.find((e) => e[0] === u)?.[2];
      const a = fac(from); const b = fac(to);
      if (a === undefined || b === undefined) return { rows: [], err: 'From/To unit selection.' };
      const out = (x * a) / b;
      return { rows: [{ k: `${conv(x)} ${from} =`, v: `${conv(out)} ${to}`, cls: 'hl' }], note: 'Exact defined factors (in, ft, mi, gal, …) rounded to 10 significant digits.' };
    },
  },
  {
    id: 'fuel-cost', code: 'MISC-12', name: 'Fuel cost calculator', family: 'misc',
    job: 'Distance, economy, and pump price to litres/gallons and cash.',
    fields: [
      { id: 'dist', label: 'Distance', def: 300 },
      { id: 'mode', label: 'Economy style', type: 'select', def: 'mpg', options: [['mpg', 'MPG (US) · miles · $/gal'], ['kml', 'km/L · km · $/L'], ['l100', 'L/100 km · km · $/L']] },
      { id: 'econ', label: 'Economy', def: 28 }, { id: 'price', label: 'Price per gallon/litre', def: 3.5 },
    ],
    compute: (v) => {
      const d = num(v, 'dist'); const e = num(v, 'econ'); const p = num(v, 'price');
      if (!(d >= 0)) return { rows: [], err: 'Distance must be non-negative.' };
      if (!(e > 0)) return { rows: [], err: 'Economy must be positive.' };
      if (!(p >= 0)) return { rows: [], err: 'Fuel price must be non-negative.' };
      const mode = v.mode ?? 'mpg';
      const fuel = mode === 'mpg' ? d / e : mode === 'kml' ? d / e : (d * e) / 100;
      const unit = mode === 'mpg' ? 'gal' : 'L';
      const both = mode === 'mpg' ? `≈ ${(MPG_PER_L100 / e).toFixed(1)} L/100 km` : `≈ ${(MPG_PER_L100 / (mode === 'kml' ? 100 / e : e)).toFixed(1)} MPG`;
      return {
        rows: [
          { k: 'Fuel needed', v: `${fx(fuel, 2)} ${unit}`, cls: 'hl' },
          { k: 'Trip cost', v: `$${fx(fuel * p, 2)}`, cls: 'hl' },
          { k: 'Other metric', v: both },
        ],
        note: 'Highway/mixed reality is worse; figures are arithmetic, not measured.',
      };
    },
  },
  {
    id: 'voltage-drop', code: 'MISC-13', name: 'Voltage drop calculator', family: 'misc',
    job: 'Single-phase run: 2·K·I·L/CM to volts lost on the wire.',
    fields: [
      { id: 'mat', label: 'Conductor', type: 'select', def: 'cu', options: [['cu', 'Copper (K = 12.9)'], ['al', 'Aluminium (K = 21.1)']] },
      { id: 'cur', label: 'Current (A)', def: 20 },
      { id: 'len', label: 'One-way length (ft)', def: 100 },
      { id: 'cm', label: 'Wire size (circular mils)', type: 'select', def: '10380', options: [['4110', '#14 (4110 cmil)'], ['6530', '#12 (6530 cmil)'], ['10380', '#10 (10380 cmil)'], ['16510', '#8 (16510 cmil)'], ['26240', '#6 (26240 cmil)'], ['41740', '#4 (41740 cmil)'], ['66360', '#2 (66360 cmil)']] },
      { id: 'sys', label: 'System voltage', type: 'select', def: '120', options: [['120', '120 V'], ['240', '240 V']] },
    ],
    compute: (v) => {
      const k = v.mat === 'al' ? 21.1 : 12.9;
      const i = num(v, 'cur'); const l = num(v, 'len'); const cm = num(v, 'cm'); const sys = num(v, 'sys');
      if (!(i > 0)) return { rows: [], err: 'Current must be positive.' };
      if (!(l > 0)) return { rows: [], err: 'Cable length must be positive.' };
      if (!(cm > 0) || !(sys > 0)) return { rows: [], err: 'Wire size and system voltage.' };
      const vd = (2 * k * i * l) / cm;
      const pctv = (vd / sys) * 100;
      return {
        rows: [
          { k: 'Voltage drop', v: `${fx(vd, 2)} V`, cls: 'hl' },
          { k: 'Drop', v: pc(pctv, 2), cls: pctv <= 3 ? 'hl' : 'err' },
          { k: 'Load voltage', v: `${fx(sys - vd, 1)} V` },
        ],
        note: 'Single-phase 2·K·I·L/CM; the NEC recommends ≤3% branch-circuit drop.',
      };
    },
  },
  {
    id: 'btu', code: 'MISC-14', name: 'BTU calculator', family: 'misc',
    job: 'Room area to rough cooling BTU/hr and tons of refrigeration.',
    fields: [{ id: 'area', label: 'Floor area (sq ft)', def: 400 }],
    compute: (v) => {
      const a = num(v, 'area');
      if (!(a > 0)) return { rows: [], err: 'Floor area must be positive.' };
      const btu = a * 25;
      return {
        rows: [
          { k: 'Cooling load', v: `${Math.round(btu).toLocaleString('en-US')} BTU/hr`, cls: 'hl' },
          { k: 'Tons (RT)', v: fx(btu / 12000, 2), cls: 'hl' },
          { k: 'kW (thermal)', v: fx(btu * 0.00029307107, 2) },
        ],
        note: 'Rough 25 BTU/hr per sq ft; sun, ceiling height, and climate swing it 20–30%.',
      };
    },
  },
  {
    id: 'square-footage', code: 'MISC-15', name: 'Square-footage calculator', family: 'misc',
    job: '“LxW; LxW” room rectangles to total sq ft and sq m.',
    fields: [{ id: 'rects', label: 'Rooms — “LxW” separated by ; (ft)', def: '12x10; 15x12; 8x8' }],
    compute: (v) => {
      const segs = (v.rects ?? '').split(/[;\n]/).map((s) => s.trim()).filter(Boolean);
      if (!segs.length) return { rows: [], err: 'Room list — try “12x10; 15x12”.' };
      const rows: (string | number)[][] = [];
      let sqft = 0;
      for (const seg of segs) {
        const parts = seg.toLowerCase().split('x').map((p) => Number(p));
        if (parts.length !== 2 || !parts.every((n) => Number.isFinite(n) && n > 0)) return { rows: [], err: `Room “${seg}” — use “LxW” in feet.` };
        const area = parts[0] * parts[1];
        sqft += area;
        rows.push([`${parts[0]} × ${parts[1]} ft`, area, area * 0.09290304]);
      }
      return {
        rows: [
          { k: 'Total area', v: `${fx(sqft, 2)} sq ft`, cls: 'hl' },
          { k: 'Metric', v: `${fx(sqft * 0.09290304, 2)} m²`, cls: 'hl' },
        ],
        list: { head: ['Room', 'sq ft', 'sq m'], rows },
      };
    },
  },
  {
    id: 'time-card', code: 'MISC-16', name: 'Time-card calculator', family: 'misc',
    job: '“in,out” punch pairs to weekly hours plus OT over 40.',
    fields: [
      { id: 'pairs', label: 'Punches — “in,out” pairs separated by ; (HH:MM)', def: '09:00,17:00; 09:00,17:30; 08:45,16:15; 09:00,18:00; 09:00,12:00' },
      { id: 'ot', label: 'OT threshold (h / week)', def: 40 },
    ],
    compute: (v) => {
      const segs = (v.pairs ?? '').split(/[;\n]/).map((s) => s.trim()).filter(Boolean);
      if (!segs.length) return { rows: [], err: 'Punch list — try “09:00,17:00; 09:00,17:30”.' };
      const otAt = numOr(v, 'ot', 40);
      if (!(otAt > 0)) return { rows: [], err: 'OT threshold must be positive.' };
      const rows: (string | number)[][] = [];
      let total = 0;
      for (const seg of segs) {
        const parts = seg.split(/[,\s]+/).filter(Boolean);
        if (parts.length !== 2) return { rows: [], err: `Punch pair “${seg}” — use “in,out”.` };
        const a = mins(parts[0]); const b = mins(parts[1]);
        if (a === null) return { rows: [], err: `Punch-in “${parts[0]}” is not HH:MM.` };
        if (b === null) return { rows: [], err: `Punch-out “${parts[1]}” is not HH:MM.` };
        const day = ((b - a + 1440) % 1440) / 60; // midnight-crossing safe
        total += day;
        rows.push([`${parts[0]} → ${parts[1]}`, `${parts[1] <= parts[0] ? '+' : ''}${day.toFixed(2)} h`]);
      }
      const straight = Math.min(total, otAt); const ot = Math.max(0, total - otAt);
      return {
        rows: [
          { k: 'Worked this week', v: `${total.toFixed(2)} h`, cls: 'hl' },
          { k: 'Straight time', v: `${straight.toFixed(2)} h` },
          { k: `Overtime (over ${fx(otAt, 1)} h)`, v: `${ot.toFixed(2)} h`, cls: ot > 0 ? 'hl' : '' },
        ],
        list: { head: ['Shift', 'Hours'], rows },
        note: 'OT is not priced — ×1.5 pay rate applies on many payrolls.',
      };
    },
  },
  {
    id: 'time-zone', code: 'MISC-17', name: 'Time-zone converter', family: 'misc',
    job: 'A local date & time shown across 14 world zones via Intl.',
    fields: [
      { id: 'when', label: 'Date & time (datetime-local)', def: '2026-01-15T14:30' },
      { id: 'focus', label: 'Highlight zone', type: 'select', def: 'Asia/Tokyo', options: [['Local', 'Your local time'], ['America/New_York', 'New York'], ['America/Chicago', 'Chicago'], ['America/Denver', 'Denver'], ['America/Los_Angeles', 'Los Angeles'], ['America/Sao_Paulo', 'São Paulo'], ['Europe/London', 'London'], ['Europe/Paris', 'Paris'], ['Europe/Istanbul', 'Istanbul'], ['Asia/Dubai', 'Dubai'], ['Asia/Kolkata', 'Kolkata'], ['Asia/Shanghai', 'Shanghai'], ['Asia/Tokyo', 'Tokyo'], ['Australia/Sydney', 'Sydney'], ['Pacific/Auckland', 'Auckland']] },
    ],
    compute: (v) => {
      const d = dtm(v.when);
      if (!d) return { rows: [], err: 'Date & time — use “2026-01-15T14:30”.' };
      const fmt = (tz?: string) => {
        try {
          return new Intl.DateTimeFormat('en-US', { timeZone: tz, month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', weekday: 'short' }).format(d);
        } catch { return '—'; }
      };
      const off = (tz?: string) => {
        try {
          return new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'shortOffset' }).formatToParts(d).find((p) => p.type === 'timeZoneName')?.value ?? '';
        } catch { return ''; }
      };
      const zones: [string, string][] = [['America/New_York', 'New York'], ['America/Chicago', 'Chicago'], ['America/Denver', 'Denver'], ['America/Los_Angeles', 'Los Angeles'], ['America/Sao_Paulo', 'São Paulo'], ['Europe/London', 'London'], ['Europe/Paris', 'Paris'], ['Europe/Istanbul', 'Istanbul'], ['Asia/Dubai', 'Dubai'], ['Asia/Kolkata', 'Kolkata'], ['Asia/Shanghai', 'Shanghai'], ['Asia/Tokyo', 'Tokyo'], ['Australia/Sydney', 'Sydney'], ['Pacific/Auckland', 'Auckland']];
      const focus = v.focus && v.focus !== 'Local' ? zones.find(([z]) => z === v.focus) : undefined;
      return {
        rows: [
          { k: 'Your local time', v: `${fmt()} (${off()})`, cls: 'hl' },
          ...(focus ? [{ k: focus[1], v: `${fmt(focus[0])} (${off(focus[0])})`, cls: 'hl' as const }] : []),
        ],
        list: { head: ['City', 'Time', 'Offset'], rows: zones.map(([z, name]) => [name, fmt(z), off(z)]) },
        note: 'Built-in Intl time-zone database; dates before 1970 are not guaranteed.',
      };
    },
  },
  {
    id: 'love', code: 'MISC-18', name: 'Love calculator', family: 'misc',
    job: 'Two names through a hash to one deterministic, meaningless %.',
    fields: [{ id: 'name1', label: 'Name 1', def: 'Alice' }, { id: 'name2', label: 'Name 2', def: 'Bob' }],
    compute: (v) => {
      const a = (v.name1 ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
      const b = (v.name2 ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
      if (!a) return { rows: [], err: 'Name 1 is empty.' };
      if (!b) return { rows: [], err: 'Name 2 is empty.' };
      let h = 2166136261; // FNV-1a; same pair, same answer
      for (let i = 0; i < a.length; i++) { h ^= a.charCodeAt(i); h = Math.imul(h, 16777619); }
      h ^= 0x20; h = Math.imul(h, 16777619);
      for (let i = 0; i < b.length; i++) { h ^= b.charCodeAt(i); h = Math.imul(h, 16777619); }
      const pctv = Math.abs(h) % 101;
      const hearts = '❤'.repeat(Math.round(pctv / 10));
      return {
        rows: [
          { k: 'Love score', v: `${pctv}% ${hearts}`, cls: pctv >= 70 ? 'hl' : '' },
          { k: 'Pairing', v: `${a[0].toUpperCase()}${a.slice(1)} + ${b[0].toUpperCase()}${b.slice(1)}` },
        ],
        note: 'For fun only — a deterministic hash, not a relationship.',
      };
    },
  },
  {
    id: 'gdp', code: 'MISC-19', name: 'GDP calculator', family: 'misc',
    job: 'Population × GDP per capita to a total economy size.',
    fields: [
      { id: 'pop', label: 'Population', def: 331900000 },
      { id: 'pc', label: 'GDP per capita ($)', def: 76300 },
    ],
    compute: (v) => {
      const p = num(v, 'pop'); const g = num(v, 'pc');
      if (!(p >= 0)) return { rows: [], err: 'Population must be non-negative.' };
      if (!Number.isFinite(g)) return { rows: [], err: 'GDP per capita must be a number.' };
      const compact = (x: number) => new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 2, style: 'currency', currency: 'USD' }).format(x);
      return {
        rows: [
          { k: 'Total GDP (PPP-ish)', v: compact(p * g), cls: 'hl' },
          { k: 'Per capita', v: `$${Math.round(g).toLocaleString('en-US')}` },
          { k: 'Population', v: p.toLocaleString('en-US') },
        ],
        note: 'You supply both figures; nothing is fetched. Name the source if you cite it.',
      };
    },
  },
  {
    id: 'gas-mileage', code: 'MISC-20', name: 'Gas mileage calculator', family: 'misc',
    job: 'Trip miles and gallons burned to MPG and L/100 km.',
    fields: [
      { id: 'miles', label: 'Miles driven', def: 320 },
      { id: 'gal', label: 'Gallons used', def: 12.5 },
    ],
    compute: (v) => {
      const m = num(v, 'miles'); const g = num(v, 'gal');
      if (!(m > 0)) return { rows: [], err: 'Miles driven must be positive.' };
      if (!(g > 0)) return { rows: [], err: 'Gallons used must be positive.' };
      const mpg = m / g;
      const l100 = MPG_PER_L100 / mpg;
      return {
        rows: [
          { k: 'MPG (US)', v: fx(mpg, 2), cls: 'hl' },
          { k: 'L/100 km', v: fx(l100, 2), cls: 'hl' },
          { k: 'km/L', v: fx(100 / l100, 2) },
          { k: 'Range per gallon', v: `${fx(mpg, 1)} mi` },
        ],
      };
    },
  },
  {
    id: 'horsepower', code: 'MISC-21', name: 'Horsepower calculator', family: 'misc',
    job: 'Torque (lb-ft) and RPM to horsepower: T × RPM ÷ 5252.',
    fields: [
      { id: 'torque', label: 'Torque (lb-ft)', def: 250 },
      { id: 'rpm', label: 'Engine speed (RPM)', def: 4500 },
    ],
    compute: (v) => {
      const t = num(v, 'torque'); const rpm = num(v, 'rpm');
      if (!(rpm > 0)) return { rows: [], err: 'RPM must be positive.' };
      if (!Number.isFinite(t)) return { rows: [], err: 'Torque must be a number.' };
      const hp = (t * rpm) / 5252.113;
      return {
        rows: [
          { k: 'Horsepower', v: fx(hp, 1), cls: 'hl' },
          { k: 'Kilowatts', v: fx(hp * 0.745699872, 1) },
          { k: 'Torque', v: `${fx(t, 1)} lb-ft @ ${Math.round(rpm)} rpm` },
        ],
        note: 'Constant T×RPM/5252 crosses 1 hp per lb-ft at 5252 rpm.',
      };
    },
  },
  {
    id: 'engine-horsepower', code: 'MISC-22', name: 'Engine horsepower (metric)', family: 'misc',
    job: 'Torque (N·m) and RPM to kW and PS: P = 2π·T·n/60000.',
    fields: [
      { id: 'torque', label: 'Torque (N·m)', def: 250 },
      { id: 'rpm', label: 'Engine speed (RPM)', def: 4500 },
    ],
    compute: (v) => {
      const t = num(v, 'torque'); const n = num(v, 'rpm');
      if (!(n > 0)) return { rows: [], err: 'RPM must be positive.' };
      if (!Number.isFinite(t)) return { rows: [], err: 'Torque must be a number.' };
      const kw = (2 * Math.PI * t * n) / 60000;
      return {
        rows: [
          { k: 'Power', v: `${fx(kw, 1)} kW`, cls: 'hl' },
          { k: 'Metric horsepower', v: `${fx(kw * 1.35962162, 1)} PS`, cls: 'hl' },
          { k: 'Imperial hp', v: fx(kw * 1.34102209, 1) },
          { k: 'Torque', v: `${fx(t, 1)} N·m @ ${Math.round(n)} rpm` },
        ],
      };
    },
  },
  {
    id: 'stair', code: 'MISC-23', name: 'Stair comfort calculator', family: 'misc',
    job: 'Rise and tread to the 2R + T ≈ 25 in stride check.',
    fields: [
      { id: 'rise', label: 'Riser height (in)', def: 7.5 },
      { id: 'tread', label: 'Tread depth (in)', def: 10 },
    ],
    compute: (v) => {
      const r = num(v, 'rise'); const t = num(v, 'tread');
      if (!(r > 0 && r <= 10.5)) return { rows: [], err: 'Riser height (0–10.5 in).' };
      if (!(t > 0 && t <= 20)) return { rows: [], err: 'Tread depth (0–20 in).' };
      const comp = 2 * r + t;
      const verdict = comp >= 24 && comp <= 26 ? 'Comfortable stride' : comp < 24 ? 'Shallow — feels like a ramp' : 'Tall and deep — long stride';
      return {
        rows: [
          { k: '2R + T', v: `${fx(comp, 1)} in`, cls: comp >= 24 && comp <= 26 ? 'hl' : '' },
          { k: 'Verdict', v: verdict },
          { k: 'Slope', v: `${fx((Math.atan(r / t) * 180) / Math.PI, 1)}°` },
        ],
        note: 'Frasers rule 2R+T ≈ 25 in; US code caps rise at 7¾ in and needs 10 in tread.',
      };
    },
  },
  {
    id: 'resistor', code: 'MISC-24', name: 'Resistor colour code', family: 'misc',
    job: 'Four band names in order to the ohms and tolerance.',
    fields: [
      { id: 'b1', label: 'Band 1 (1st digit)', type: 'select', def: 'brown', options: [['black', 'black'], ['brown', 'brown'], ['red', 'red'], ['orange', 'orange'], ['yellow', 'yellow'], ['green', 'green'], ['blue', 'blue'], ['violet', 'violet'], ['grey', 'grey'], ['white', 'white']] },
      { id: 'b2', label: 'Band 2 (2nd digit)', type: 'select', def: 'black', options: [['black', 'black'], ['brown', 'brown'], ['red', 'red'], ['orange', 'orange'], ['yellow', 'yellow'], ['green', 'green'], ['blue', 'blue'], ['violet', 'violet'], ['grey', 'grey'], ['white', 'white']] },
      { id: 'b3', label: 'Band 3 (multiplier)', type: 'select', def: 'red', options: [['black', 'black ×1'], ['brown', 'brown ×10'], ['red', 'red ×100'], ['orange', 'orange ×1k'], ['yellow', 'yellow ×10k'], ['green', 'green ×100k'], ['blue', 'blue ×1M'], ['gold', 'gold ×0.1'], ['silver', 'silver ×0.01']] },
      { id: 'b4', label: 'Band 4 (tolerance)', type: 'select', def: 'gold', options: [['brown', 'brown ±1%'], ['red', 'red ±2%'], ['gold', 'gold ±5%'], ['silver', 'silver ±10%'], ['none', 'none ±20%']] },
    ],
    compute: (v) => {
      const DIG: Record<string, number> = { black: 0, brown: 1, red: 2, orange: 3, yellow: 4, green: 5, blue: 6, violet: 7, grey: 8, white: 9 };
      const MUL: Record<string, number> = { black: 1, brown: 10, red: 100, orange: 1e3, yellow: 1e4, green: 1e5, blue: 1e6, gold: 0.1, silver: 0.01 };
      const TOL: Record<string, string> = { brown: '±1%', red: '±2%', gold: '±5%', silver: '±10%', none: '±20%' };
      const d1 = DIG[v.b1 ?? '']; const d2 = DIG[v.b2 ?? ''];
      if (d1 === undefined || d2 === undefined) return { rows: [], err: 'Band 1/2 colour.' };
      const mul = MUL[v.b3 ?? ''];
      if (mul === undefined) return { rows: [], err: 'Multiplier band colour.' };
      const tol = TOL[v.b4 ?? 'gold'] ?? '±20%';
      const pctv = parseFloat(tol.replace('±', '')) || 20;
      const ohms = (d1 * 10 + d2) * mul;
      const nice = ohms >= 1e6 ? `${fx(ohms / 1e6, 2)} MΩ` : ohms >= 1e3 ? `${fx(ohms / 1e3, 2)} kΩ` : `${fx(ohms, 2)} Ω`;
      return {
        rows: [
          { k: 'Resistance', v: `${nice} ${tol}`, cls: 'hl' },
          { k: 'Exact', v: `${ohms.toLocaleString('en-US')} Ω` },
          { k: 'Range', v: `${(ohms * (1 - pctv / 100)).toLocaleString('en-US', { maximumFractionDigits: 2 })} – ${(ohms * (1 + pctv / 100)).toLocaleString('en-US', { maximumFractionDigits: 2 })} Ω` },
        ],
        note: 'Read bands toward the tolerance band; 4-band resistors only.',
      };
    },
  },
  {
    id: 'ohms-law', code: 'MISC-25', name: "Ohm's law calculator", family: 'misc',
    job: 'Any two of V, I, R solve the third (and the watts).',
    fields: [
      { id: 'solve', label: 'Solve for', type: 'select', def: 'I', options: [['V', 'Voltage (V)'], ['I', 'Current (I)'], ['R', 'Resistance (R)']] },
      { id: 'V', label: 'Voltage (V)', def: 12 },
      { id: 'I', label: 'Current (A)', def: 2 },
      { id: 'R', label: 'Resistance (Ω)', def: 6 },
    ],
    compute: (v) => {
      const V = num(v, 'V'); const I = num(v, 'I'); const R = num(v, 'R');
      const solve = v.solve ?? 'I';
      if (solve === 'V') {
        if (!(I > 0) || !(R >= 0)) return { rows: [], err: 'Current and resistance are the two knowns.' };
        const vv = I * R;
        return { rows: [{ k: 'Voltage', v: `${fx(vv, 3)} V`, cls: 'hl' }, { k: 'Power', v: `${fx(vv * I, 2)} W` }] };
      }
      if (solve === 'I') {
        if (!(R > 0) || !Number.isFinite(V)) return { rows: [], err: 'Voltage and resistance are the two knowns (R > 0).' };
        const ii = V / R;
        return { rows: [{ k: 'Current', v: `${fx(ii, 4)} A`, cls: 'hl' }, { k: 'Power', v: `${fx(V * ii, 2)} W` }] };
      }
      if (!(I > 0) || !Number.isFinite(V)) return { rows: [], err: 'Voltage and current are the two knowns (I > 0).' };
      const rr = V / I;
      return { rows: [{ k: 'Resistance', v: `${fx(rr, 3)} Ω`, cls: 'hl' }, { k: 'Power', v: `${fx(V * I, 2)} W` }] };
    },
  },
  {
    id: 'electricity', code: 'MISC-26', name: 'Electrical power calculator', family: 'misc',
    job: 'P = VI and friends, plus kWh and a costed month of it.',
    fields: [
      { id: 'mode', label: 'Mode', type: 'select', def: 'p_vi', options: [['p_vi', 'Power from V × I'], ['i_pr', 'Current from P & R'], ['r_pvi', 'Resistance from P & V'], ['kwh', 'Energy (kWh)'], ['cost', 'Running cost']] },
      { id: 'V', label: 'Voltage (V)', def: 120 },
      { id: 'I', label: 'Current (A)', def: 15 },
      { id: 'P', label: 'Power (W)', def: 1500 },
      { id: 'R', label: 'Resistance (Ω)', def: 9.6 },
      { id: 'hrs', label: 'Hours / day', def: 6 },
      { id: 'days', label: 'Days / month', def: 30 },
      { id: 'rate', label: 'Tariff ($/kWh)', def: 0.15 },
    ],
    compute: (v) => {
      const mode = v.mode ?? 'p_vi';
      if (mode === 'p_vi') {
        const V = num(v, 'V'); const I = num(v, 'I');
        if (!(V >= 0) || !(I >= 0)) return { rows: [], err: 'Voltage and current.' };
        const P = V * I;
        return { rows: [{ k: 'Power', v: `${fx(P, 1)} W`, cls: 'hl' }, { k: 'Resistance', v: I > 0 ? `${fx(V / I, 2)} Ω` : '—' }, { k: 'Per day (at 6 h)', v: `${fx((P * 6) / 1000, 2)} kWh` }] };
      }
      if (mode === 'i_pr') {
        const P = num(v, 'P'); const R = num(v, 'R');
        if (!(P > 0) || !(R > 0)) return { rows: [], err: 'Power and resistance must be positive.' };
        const I = Math.sqrt(P / R);
        return { rows: [{ k: 'Current', v: `${fx(I, 3)} A`, cls: 'hl' }, { k: 'Voltage', v: `${fx(Math.sqrt(P * R), 1)} V` }] };
      }
      if (mode === 'r_pvi') {
        const P = num(v, 'P'); const V = num(v, 'V');
        if (!(P > 0) || !(V > 0)) return { rows: [], err: 'Power and voltage must be positive.' };
        return { rows: [{ k: 'Resistance', v: `${fx((V * V) / P, 2)} Ω`, cls: 'hl' }, { k: 'Current', v: `${fx(P / V, 3)} A` }] };
      }
      if (mode === 'kwh') {
        const P = num(v, 'P'); const hrs = num(v, 'hrs'); const days = numOr(v, 'days', 30);
        if (!(P >= 0) || !(hrs >= 0) || !(days >= 0)) return { rows: [], err: 'Watts, hours, and days.' };
        const kwh = (P * hrs * days) / 1000;
        return { rows: [{ k: 'Energy', v: `${fx(kwh, 2)} kWh`, cls: 'hl' }, { k: 'Watt-hours', v: `${fx(kwh * 1000, 0)} Wh` }] };
      }
      const P = num(v, 'P'); const hrs = num(v, 'hrs'); const days = numOr(v, 'days', 30); const rate = numOr(v, 'rate', 0.15);
      if (!(P >= 0) || !(hrs >= 0) || !(days >= 0) || !(rate >= 0)) return { rows: [], err: 'Watts, hours, days, and tariff.' };
      const kwh = (P * hrs * days) / 1000;
      return {
        rows: [
          { k: 'Energy', v: `${fx(kwh, 2)} kWh` },
          { k: 'Month cost', v: `$${fx(kwh * rate, 2)}`, cls: 'hl' },
          { k: 'Year cost', v: `$${fx(kwh * rate * 12, 0)}`, cls: 'hl' },
        ],
        note: 'Residential tariff varies by tier and time of use; your bill governs.',
      };
    },
  },
  {
    id: 'shoe-size', code: 'MISC-27', name: 'Shoe-size converter', family: 'misc',
    job: 'US/UK/EU/cm size tables converted through foot length.',
    fields: [
      { id: 'from', label: 'From', type: 'select', def: 'usm', options: SHOE_UNITS },
      { id: 'size', label: 'Size', def: 10 },
      { id: 'to', label: 'To', type: 'select', def: 'cm', options: SHOE_UNITS },
    ],
    compute: (v) => {
      const n = num(v, 'size');
      if (!(n >= 0 && n <= 20)) return { rows: [], err: 'Size — 0 to 20 in the chosen system.' };
      const cm = shoeCm(v.from ?? 'usm', n);
      if (cm === null || !Number.isFinite(cm)) return { rows: [], err: 'Source unit.' };
      const out = shoeFromCm(v.to ?? 'cm', cm);
      if (out === null) return { rows: [], err: 'Target unit.' };
      const label = (u: string) => (SHOE_UNITS.find(([k]) => k === u)?.[1] ?? u);
      return {
        rows: [
          { k: `${fx(n, 1)} ${label(v.from ?? 'usm')} =`, v: `${fx(out, 1)} ${label(v.to ?? 'cm')}`, cls: 'hl' },
          { k: 'Foot length', v: `${cm.toFixed(1)} cm` },
        ],
        note: 'Approximate Brannock-style formulas; brand lasts differ — try before buying.',
      };
    },
  },
  {
    id: 'tip', code: 'MISC-28', name: 'Tip & split calculator', family: 'misc',
    job: 'Bill, tip %, and party size to per-head dollars.',
    fields: [
      { id: 'bill', label: 'Bill total', def: 85.5 },
      { id: 'pct', label: 'Tip %', def: 18 },
      { id: 'split', label: 'Split between', def: 4 },
    ],
    compute: (v) => {
      const b = num(v, 'bill'); const t = numOr(v, 'pct', 18) / 100; const n = Math.round(numOr(v, 'split', 1));
      if (!(b >= 0)) return { rows: [], err: 'Bill must be a non-negative number.' };
      if (!(t >= 0)) return { rows: [], err: 'Tip % must be non-negative.' };
      if (!(n >= 1 && n <= 99)) return { rows: [], err: 'Party size — 1 to 99.' };
      const tip = b * t; const total = b + tip;
      return {
        rows: [
          { k: 'Tip', v: `$${fx(tip, 2)}`, cls: 'hl' },
          { k: 'Total', v: `$${fx(total, 2)}`, cls: 'hl' },
          { k: 'Per person', v: `$${fx(total / n, 2)}`, cls: 'hl' },
        ],
        note: 'Tax tip is not counted pre-tax here; US norm is 15–20%.',
      };
    },
  },
  {
    id: 'mileage', code: 'MISC-29', name: 'Mileage-rate calculator', family: 'misc',
    job: 'Distance covered in a time to speed and per-mile/km pace.',
    fields: [
      { id: 'dist', label: 'Distance', def: 26.2 },
      { id: 'unit', label: 'Unit', type: 'select', def: 'mi', options: [['mi', 'miles'], ['km', 'kilometres']] },
      { id: 'time', label: 'Time taken (HH:MM or decimal h)', def: '4:30' },
    ],
    compute: (v) => {
      const d = num(v, 'dist');
      if (!(d > 0)) return { rows: [], err: 'Distance must be positive.' };
      const h = hours(v.time);
      if (h === null || !(h > 0)) return { rows: [], err: 'Time taken — use “4:30” or decimal hours.' };
      const km = v.unit === 'mi' ? d * 1.609344 : d;
      const kmh = km / h; const mph = d / h;
      const pace = (mins: number) => `${Math.floor(mins)}:${pad2(Math.round((mins % 1) * 60))}`;
      return {
        rows: [
          { k: 'Speed', v: `${fx(mph, 2)} mph / ${fx(kmh, 2)} km/h`, cls: 'hl' },
          { k: 'Pace', v: `${pace(60 / mph)} per mile · ${pace(60 / kmh)} per km` },
        ],
      };
    },
  },
  {
    id: 'density', code: 'MISC-30', name: 'Density calculator', family: 'misc',
    job: 'Mass over volume to g/cm³, kg/m³, and lb/ft³.',
    fields: [
      { id: 'mass', label: 'Mass', def: 500 },
      { id: 'mu', label: 'Mass unit', type: 'select', def: 'g', options: [['mg', 'mg'], ['g', 'g'], ['kg', 'kg'], ['oz', 'oz'], ['lb', 'lb']] },
      { id: 'vol', label: 'Volume', def: 500 },
      { id: 'vu', label: 'Volume unit', type: 'select', def: 'ml', options: [['ml', 'mL / cm³'], ['l', 'L'], ['m3', 'm³'], ['in3', 'in³'], ['ft3', 'ft³'], ['gal', 'gal (US)']] },
    ],
    compute: (v) => {
      const KF: Record<string, number> = { mg: 1e-6, g: 0.001, kg: 1, oz: 0.028349523125, lb: 0.45359237 };
      const VF: Record<string, number> = { ml: 1e-6, l: 1e-3, m3: 1, in3: 1.6387064e-5, ft3: 0.028316846592, gal: 0.003785411784 };
      const m = num(v, 'mass') * (KF[v.mu ?? 'g'] ?? NaN);
      const vol = num(v, 'vol') * (VF[v.vu ?? 'ml'] ?? NaN);
      if (!(m >= 0)) return { rows: [], err: 'Mass must be non-negative.' };
      if (!(vol > 0)) return { rows: [], err: 'Volume must be positive.' };
      const dens = m / vol; // kg/m³
      return {
        rows: [
          { k: 'Density', v: `${fx(dens / 1000, 3)} g/cm³`, cls: 'hl' },
          { k: 'kg/m³', v: fx(dens, 1) },
          { k: 'lb/ft³', v: fx(dens * 0.0624279606, 2) },
        ],
        note: 'Water is 1000 kg/m³ — a good sniff test for the answer.',
      };
    },
  },
  {
    id: 'mass', code: 'MISC-31', name: 'Mass converter', family: 'misc',
    job: 'mg/g/kg/tonne/oz/lb/stone, converted both ways.',
    fields: [
      { id: 'amount', label: 'Amount', def: 70 },
      { id: 'from', label: 'From', type: 'select', def: 'kg', options: [['mg', 'mg'], ['g', 'g'], ['kg', 'kg'], ['t', 'tonne'], ['oz', 'oz'], ['lb', 'lb'], ['st', 'stone']] },
      { id: 'to', label: 'To', type: 'select', def: 'lb', options: [['mg', 'mg'], ['g', 'g'], ['kg', 'kg'], ['t', 'tonne'], ['oz', 'oz'], ['lb', 'lb'], ['st', 'stone']] },
    ],
    compute: (v) => {
      const F: Record<string, number> = { mg: 1e-6, g: 0.001, kg: 1, t: 1000, oz: 0.028349523125, lb: 0.45359237, st: 6.35029318 };
      const a = num(v, 'amount');
      if (!Number.isFinite(a)) return { rows: [], err: 'Amount must be a number.' };
      const f = F[v.from ?? 'kg']; const t = F[v.to ?? 'lb'];
      if (f === undefined || t === undefined) return { rows: [], err: 'Unit selection.' };
      return {
        rows: [
          { k: 'Converted', v: `${fx((a * f) / t, 6)} ${v.to ?? 'lb'}`, cls: 'hl' },
          { k: 'Kilograms', v: `${fx(a * f, 6)} kg` },
        ],
      };
    },
  },
  {
    id: 'weight-converter', code: 'MISC-32', name: 'Weight converter', family: 'misc',
    job: 'kg/lb/oz/stone/tonnes with an st+lb body-weight echo.',
    fields: [
      { id: 'amount', label: 'Weight', def: 72.5 },
      { id: 'from', label: 'From', type: 'select', def: 'kg', options: [['kg', 'kilograms'], ['lb', 'pounds'], ['oz', 'ounces'], ['st', 'stone'], ['t', 'tonnes (t)'], ['uston', 'short tons (US)']] },
      { id: 'to', label: 'To', type: 'select', def: 'lb', options: [['kg', 'kilograms'], ['lb', 'pounds'], ['oz', 'ounces'], ['st', 'stone'], ['t', 'tonnes (t)'], ['uston', 'short tons (US)']] },
    ],
    compute: (v) => {
      const F: Record<string, number> = { kg: 1, lb: 0.45359237, oz: 0.028349523125, st: 6.35029318, t: 1000, uston: 907.18474 };
      const a = num(v, 'amount');
      if (!Number.isFinite(a)) return { rows: [], err: 'Weight must be a number.' };
      const f = F[v.from ?? 'kg']; const t = F[v.to ?? 'lb'];
      if (f === undefined || t === undefined) return { rows: [], err: 'Unit selection.' };
      const kg = a * f;
      const st = Math.floor(kg / 6.35029318); const lb = ((kg / 6.35029318 - st) * 14).toFixed(1);
      return {
        rows: [
          { k: 'Converted', v: `${fx(kg / t, 6)} ${v.to ?? 'lb'}`, cls: 'hl' },
          { k: 'Kilograms', v: `${fx(kg, 4)} kg` },
          { k: 'Stones & pounds', v: `${st} st ${lb} lb` },
        ],
      };
    },
  },
  {
    id: 'speed', code: 'MISC-33', name: 'Speed calculator', family: 'misc',
    job: 'Distance and time to km/h, mph, m/s, and knots.',
    fields: [
      { id: 'dist', label: 'Distance', def: 100 },
      { id: 'unit', label: 'Unit', type: 'select', def: 'km', options: [['km', 'kilometres'], ['mi', 'miles'], ['m', 'metres'], ['ft', 'feet']] },
      { id: 'time', label: 'Time (HH:MM or decimal h)', def: '1:30' },
    ],
    compute: (v) => {
      const d = num(v, 'dist');
      if (!(d > 0)) return { rows: [], err: 'Distance must be positive.' };
      const h = hours(v.time);
      if (h === null || !(h > 0)) return { rows: [], err: 'Time — use “1:30” or decimal hours.' };
      const METERS: Record<string, number> = { km: 1000, mi: 1609.344, m: 1, ft: 0.3048 };
      const ms = (d * (METERS[v.unit ?? 'km'] ?? NaN)) / (h * 3600);
      if (!Number.isFinite(ms)) return { rows: [], err: 'Distance unit.' };
      return {
        rows: [
          { k: 'km/h', v: fx(ms * 3.6, 2), cls: 'hl' },
          { k: 'mph', v: fx(ms * 2.23693629, 2), cls: 'hl' },
          { k: 'm/s', v: fx(ms, 2) },
          { k: 'knots', v: fx(ms * 1.94384449, 2) },
        ],
      };
    },
  },
  {
    id: 'molarity', code: 'MISC-34', name: 'Molarity calculator', family: 'misc',
    job: 'Moles per litre, or grams plus a molar mass to moles.',
    fields: [
      { id: 'mode', label: 'Mode', type: 'select', def: 'moles', options: [['moles', 'Moles & volume'], ['mass', 'Mass & molar mass']] },
      { id: 'moles', label: 'Moles of solute (mol)', def: 0.5, showIf: ['mode', 'moles'] },
      { id: 'mass', label: 'Mass (g)', def: 58.44, showIf: ['mode', 'mass'] },
      { id: 'mw', label: 'Molar mass (g/mol)', def: 58.44, showIf: ['mode', 'mass'] },
      { id: 'vol', label: 'Solution volume (L)', def: 1 },
    ],
    compute: (v) => {
      const V = num(v, 'vol');
      if (!(V > 0)) return { rows: [], err: 'Volume must be positive.' };
      let n: number;
      if (v.mode === 'mass') {
        const m = num(v, 'mass'); const mw = num(v, 'mw');
        if (!(m >= 0)) return { rows: [], err: 'Mass must be non-negative.' };
        if (!(mw > 0)) return { rows: [], err: 'Molar mass must be positive.' };
        n = m / mw;
      } else {
        n = num(v, 'moles');
        if (!(n >= 0)) return { rows: [], err: 'Moles must be non-negative.' };
      }
      const c = n / V;
      return {
        rows: [
          { k: 'Molarity', v: `${fx(c, 4)} mol/L`, cls: 'hl' },
          { k: 'Moles', v: `${fx(n, 4)} mol` },
          { k: 'Concentration', v: `${fx(c, 4)} M` },
        ],
      };
    },
  },
  {
    id: 'molecular-weight', code: 'MISC-35', name: 'Molecular weight calculator', family: 'misc',
    job: '“H2O, C6H12O6” formulas to grams per mole, 30-element table.',
    fields: [{ id: 'formulas', label: 'Chemical formulas (comma separated)', def: 'H2O, C6H12O6, NaCl' }],
    compute: (v) => {
      const items = (v.formulas ?? '').split(',').map((s) => s.trim().replace(/\s+/g, '')).filter(Boolean);
      if (!items.length) return { rows: [], err: 'Formulas — try “H2O, C6H12O6”.' };
      const rows: (string | number)[][] = [];
      for (const f of items) {
        const re = /([A-Z][a-z]?)(\d*\.?\d*)/g;
        let m = re.exec(f);
        if (!m || m.index !== 0) return { rows: [], err: `Formula “${f}” — start with an element symbol.` };
        let mw = 0;
        let consumed = 0;
        while (m) {
          const el = m[1]; const qty = m[2] === '' ? 1 : Number(m[2]);
          const mass = EL[el];
          if (mass === undefined) return { rows: [], err: `Element “${el}” in “${f}” is not in the 30-element table.` };
          if (!(qty > 0)) return { rows: [], err: `Quantity “${m[2]}” after ${el} in “${f}”.` };
          mw += mass * qty;
          consumed += m[0].length;
          m = re.exec(f);
        }
        if (consumed !== f.length) return { rows: [], err: `Formula “${f}” has stray characters — elements + counts only.` };
        rows.push([f, +mw.toFixed(3)]);
      }
      const solo = rows.length === 1 ? String(rows[0][1]) : undefined;
      return {
        rows: [
          { k: 'Molar mass', v: solo ? `${solo} g/mol` : `${rows.length} formulas computed`, cls: 'hl' },
        ],
        list: { head: ['Formula', 'g/mol'], rows },
        note: 'Standard atomic weights rounded; 30 elements — check the periodic table for the rest.',
      };
    },
  },
  {
    id: 'roman-numeral', code: 'MISC-36', name: 'Roman numeral converter', family: 'misc',
    job: 'Integer ↔ Roman both ways, capped at 3999.',
    fields: [
      { id: 'mode', label: 'Direction', type: 'select', def: 'n2r', options: [['n2r', 'Number → Roman'], ['r2n', 'Roman → number']] },
      { id: 'num', label: 'Number (1–3999)', def: 1994, showIf: ['mode', 'n2r'] },
      { id: 'roman', label: 'Roman numeral', def: 'MCMXCIV', showIf: ['mode', 'r2n'] },
    ],
    compute: (v) => {
      const T: [number, string][] = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
      const toRoman = (n: number): string => {
        let rest = n; let out = '';
        for (const [val, sym] of T) { while (rest >= val) { out += sym; rest -= val; } }
        return out;
      };
      if (v.mode === 'r2n') {
        const raw = (v.roman ?? '').trim().toUpperCase();
        if (!raw) return { rows: [], err: 'Roman numeral is empty.' };
        if (!/^[MDCLXVI]+$/.test(raw)) return { rows: [], err: `Roman numeral “${v.roman}” — only M D C L X V I are allowed.` };
        const VAL: Record<string, number> = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 };
        let total = 0;
        for (let i = 0; i < raw.length; i++) {
          const cur = VAL[raw[i]]; const next = VAL[raw[i + 1]] ?? 0;
          total += cur < next ? -cur : cur;
        }
        if (total < 1 || total > 3999 || toRoman(total) !== raw) return { rows: [], err: `Roman numeral “${v.roman}” is not standard form (e.g. use IV, not IIII).` };
        return { rows: [{ k: 'Number', v: String(total), cls: 'hl' }, { k: 'Roman', v: raw }] };
      }
      const n = Number((v.num ?? '').trim());
      if (!Number.isInteger(n) || n < 1 || n > 3999) return { rows: [], err: 'Number — whole 1 to 3999 (no 0, no overline). ' };
      const r = toRoman(n);
      return { rows: [{ k: 'Roman', v: r, cls: 'hl' }, { k: 'Number', v: String(n) }] };
    },
  },
  {
    id: 'golf-handicap', code: 'MISC-37', name: 'Golf handicap calculator', family: 'misc',
    job: 'Round scores to differentials, best-10 average × 0.96.',
    fields: [
      { id: 'scores', label: 'Round scores (comma separated)', def: '88,92,95,90,87,93,89,91,94,86,90,88' },
      { id: 'rating', label: 'Course rating', def: 71.8 },
      { id: 'slope', label: 'Slope rating', def: 130 },
    ],
    compute: (v) => {
      const scores = (v.scores ?? '').split(/[,\s]+/).map((s) => Number(s)).filter((n) => Number.isFinite(n));
      if (!scores.length) return { rows: [], err: 'Scores — comma-separated rounds like “88, 92, 95”.' };
      const rating = num(v, 'rating'); const slope = num(v, 'slope');
      if (!(rating > 0 && rating < 100)) return { rows: [], err: 'Course rating (0–100).' };
      if (!(slope > 0 && slope <= 200)) return { rows: [], err: 'Slope rating (positive, ≤200).' };
      const diffs = scores.map((s) => ({ score: s, diff: ((s - rating) * 113) / slope })).sort((a, b) => a.diff - b.diff);
      const best = diffs.slice(0, 10);
      const avg = best.reduce((s, d) => s + d.diff, 0) / best.length;
      const index = Math.max(0, Math.floor(avg * 0.96 * 10) / 10);
      return {
        rows: [
          { k: 'Handicap index', v: index.toFixed(1), cls: 'hl' },
          { k: 'Differentials', v: String(diffs.length) },
          { k: `Best ${best.length} × 0.96`, v: avg.toFixed(2) },
        ],
        list: { head: ['Score', 'Differential'], rows: best.map((d) => [d.score, d.diff.toFixed(1)]) },
        note: 'Simplified (slope-only) WHS; 20 rounds feed the real index. Course rating is par-adjustment, slope is difficulty.',
      };
    },
  },
  {
    id: 'sleep', code: 'MISC-38', name: 'Sleep-cycle calculator', family: 'misc',
    job: 'Bedtime ↔ wake-up through 90-minute REM cycles.',
    fields: [
      { id: 'bed', label: 'Bedtime (HH:MM)', def: '23:00' },
      { id: 'wake', label: 'Wake-up (HH:MM)', def: '06:45' },
    ],
    compute: (v) => {
      const b = mins(v.bed); const w = mins(v.wake);
      if (b === null) return { rows: [], err: 'Bedtime (HH:MM).' };
      if (w === null) return { rows: [], err: 'Wake-up (HH:MM).' };
      const dur = ((w - b + 1440) % 1440);
      if (dur === 0) return { rows: [], err: 'Bedtime and wake-up cannot be the same minute.' };
      const cycles = Math.floor(dur / 90);
      const ideal = [6, 5, 4].map((k) => hhmm(b + k * 90));
      return {
        rows: [
          { k: 'Time in bed', v: `${hhmm(dur)} (${fx(dur / 60, 1)} h)`, cls: 'hl' },
          { k: 'Full cycles', v: `${cycles} × 90 min = ${hhmm(cycles * 90)}`, cls: 'hl' },
          { k: 'Sleep debt vs 5 cycles', v: cycles < 5 ? `${hhmm((5 - cycles) * 90)} short` : `+${hhmm((cycles - 5) * 90)} over` },
          { k: 'Ideal bedtimes for', v: `${hhmm(w)} → ${ideal.join(' · ')}` },
        ],
        note: 'Add ~15 min to fall asleep; waking mid-cycle is what grogginess is.',
      };
    },
  },
  {
    id: 'tire-size', code: 'MISC-39', name: 'Tire-size calculator', family: 'misc',
    job: 'Width/aspect/rim to true diameter and speedometer error.',
    fields: [
      { id: 'width', label: 'Section width (mm)', def: 225 },
      { id: 'aspect', label: 'Aspect ratio (%)', def: 45 },
      { id: 'rim', label: 'Rim diameter (in)', def: 17 },
      { id: 'ref', label: 'Reference diameter (mm)', def: 632 },
    ],
    compute: (v) => {
      const w = num(v, 'width'); const ar = num(v, 'aspect'); const r = num(v, 'rim'); const ref = num(v, 'ref');
      if (!(w >= 100 && w <= 400)) return { rows: [], err: 'Section width (100–400 mm).' };
      if (!(ar >= 25 && ar <= 90)) return { rows: [], err: 'Aspect ratio (25–90).' };
      if (!(r >= 10 && r <= 30)) return { rows: [], err: 'Rim diameter (10–30 in).' };
      if (!(ref >= 300 && ref <= 900)) return { rows: [], err: 'Reference diameter (300–900 mm).' };
      const dia = 2 * w * (ar / 100) + r * 25.4;
      const err = ((dia - ref) / ref) * 100;
      return {
        rows: [
          { k: 'Overall diameter', v: `${dia.toFixed(1)} mm (${(dia / 25.4).toFixed(2)} in)`, cls: 'hl' },
          { k: 'Circumference', v: `${(Math.PI * dia).toFixed(1)} mm` },
          { k: 'Revolutions / mile', v: Math.round(1609344 / (Math.PI * dia)).toLocaleString('en-US') },
          { k: 'Speedo error vs ref', v: `${err >= 0 ? '+' : ''}${err.toFixed(2)}%`, cls: Math.abs(err) <= 3 ? 'hl' : 'err' },
        ],
        note: 'A true speed of 100 reads 100·(ref/dia); keep changes inside ±3% for the speedometer and gearing.',
      };
    },
  },
  {
    id: 'roofing', code: 'MISC-40', name: 'Roofing calculator', family: 'misc',
    job: 'Plan area and roof pitch to slanted squares of shingles.',
    fields: [
      { id: 'area', label: 'Plan (floor) area (sq ft)', def: 2400 },
      { id: 'pitch', label: 'Pitch (rise per 12 run)', type: 'select', def: '6', options: [['4', '4:12'], ['6', '6:12'], ['8', '8:12'], ['10', '10:12'], ['12', '12:12']] },
    ],
    compute: (v) => {
      const a = num(v, 'area'); const rise = num(v, 'pitch');
      if (!(a > 0)) return { rows: [], err: 'Plan area must be positive.' };
      if (!(rise >= 0 && rise <= 24)) return { rows: [], err: 'Pitch must be 0–24 per foot.' };
      const mult = Math.sqrt(rise * rise + 144) / 12;
      const roof = a * mult;
      return {
        rows: [
          { k: 'Roof surface', v: `${fx(roof, 0)} sq ft`, cls: 'hl' },
          { k: 'Squares', v: fx(roof / 100, 2), cls: 'hl' },
          { k: 'Pitch factor', v: `×${mult.toFixed(3)}` },
        ],
        note: '1 square = 100 sq ft; buy ~10% extra for waste and hips.',
      };
    },
  },
  {
    id: 'tile', code: 'MISC-41', name: 'Tile calculator', family: 'misc',
    job: 'Area, tile size, and waste % to a box order.',
    fields: [
      { id: 'area', label: 'Floor area (sq ft)', def: 150 },
      { id: 'tw', label: 'Tile width (in)', def: 12 },
      { id: 'th', label: 'Tile length (in)', def: 12 },
      { id: 'waste', label: 'Waste / cuts (%)', def: 10 },
      { id: 'box', label: 'Tiles per box', def: 12 },
    ],
    compute: (v) => {
      const a = num(v, 'area'); const tw = num(v, 'tw'); const th = num(v, 'th'); const waste = numOr(v, 'waste', 10); const perBox = Math.round(numOr(v, 'box', 12));
      if (!(a > 0)) return { rows: [], err: 'Floor area must be positive.' };
      if (!(tw > 0) || !(th > 0)) return { rows: [], err: 'Tile width and length must be positive.' };
      if (!(waste >= 0 && waste <= 50)) return { rows: [], err: 'Waste percentage (0–50).' };
      if (!(perBox >= 1)) return { rows: [], err: 'Tiles per box must be at least 1.' };
      const perTile = (tw * th) / 144;
      const count = Math.ceil((a / perTile) * (1 + waste / 100));
      return {
        rows: [
          { k: 'Tiles to buy', v: String(count), cls: 'hl' },
          { k: 'Boxes', v: String(Math.ceil(count / perBox)), cls: 'hl' },
          { k: 'Area with waste', v: `${fx(a * (1 + waste / 100), 1)} sq ft` },
        ],
        note: 'Diagonal laying wants closer to 15% waste; keep a spare box for repairs.',
      };
    },
  },
  {
    id: 'mulch', code: 'MISC-42', name: 'Mulch calculator', family: 'misc',
    job: 'Bed area and depth to cubic yards and 2-cu-ft bags.',
    fields: [
      { id: 'area', label: 'Area (sq ft)', def: 400 },
      { id: 'depth', label: 'Depth (in)', def: 3 },
    ],
    compute: (v) => {
      const a = num(v, 'area'); const d = num(v, 'depth');
      if (!(a > 0)) return { rows: [], err: 'Area must be positive.' };
      if (!(d > 0 && d <= 12)) return { rows: [], err: 'Depth — 0 to 12 inches.' };
      const yd3 = (a * d) / 324;
      return {
        rows: [
          { k: 'Volume', v: `${fx(yd3, 2)} yd³`, cls: 'hl' },
          { k: '2 cu ft bags', v: String(Math.ceil((yd3 * 27) / 2)), cls: 'hl' },
          { k: 'Litres', v: fx(yd3 * 764.555, 0) },
        ],
        note: 'Bark settles ~10%; damp mulch is roughly 0.8 t/yd³.',
      };
    },
  },
  {
    id: 'gravel', code: 'MISC-43', name: 'Gravel calculator', family: 'misc',
    job: 'Area and depth to cubic yards and tonnes of crushed stone.',
    fields: [
      { id: 'area', label: 'Area (sq ft)', def: 200 },
      { id: 'depth', label: 'Depth (in)', def: 4 },
    ],
    compute: (v) => {
      const a = num(v, 'area'); const d = num(v, 'depth');
      if (!(a > 0)) return { rows: [], err: 'Area must be positive.' };
      if (!(d > 0 && d <= 24)) return { rows: [], err: 'Depth — 0 to 24 inches.' };
      const yd3 = (a * d) / 324;
      return {
        rows: [
          { k: 'Volume', v: `${fx(yd3, 2)} yd³`, cls: 'hl' },
          { k: 'Tons', v: fx(yd3 * 1.45, 2), cls: 'hl' },
          { k: 'Tonnes', v: fx(yd3 * 1.315, 2) },
        ],
        note: '≈ 2,900 lb/yd³ for crushed gravel; limestone and recycled concrete differ.',
      };
    },
  },
  {
    id: 'wind-chill', code: 'MISC-44', name: 'Wind-chill calculator', family: 'misc',
    job: 'Cold-air temperature and wind to the NWS 2001 feel.',
    fields: [
      { id: 'temp', label: 'Air temperature', def: 15 },
      { id: 'tu', label: 'Temp unit', type: 'select', def: 'f', options: [['f', '°F'], ['c', '°C']] },
      { id: 'wind', label: 'Wind speed', def: 15 },
      { id: 'ws', label: 'Wind unit', type: 'select', def: 'mph', options: [['mph', 'mph'], ['kmh', 'km/h']] },
    ],
    compute: (v) => {
      const t = num(v, 'temp'); const w = num(v, 'wind');
      if (!Number.isFinite(t)) return { rows: [], err: 'Air temperature must be a number.' };
      if (!(w >= 0)) return { rows: [], err: 'Wind speed must be non-negative.' };
      const tc = v.tu === 'c' ? t : (t - 32) * 5 / 9;
      const kmh = v.ws === 'kmh' ? w : w * 1.609344;
      const valid = tc <= 10 && kmh >= 4.8; // ≤50 °F and ≥3 mph
      const wcC = valid ? 13.12 + 0.6215 * tc - 11.37 * Math.pow(kmh, 0.16) + 0.3965 * tc * Math.pow(kmh, 0.16) : tc;
      return {
        rows: [
          { k: 'Feels like', v: `${fx(wcC, 1)} °C / ${fx((wcC * 9) / 5 + 32, 1)} °F`, cls: wcC < tc ? 'hl' : '' },
          { k: 'Air', v: `${fx(tc, 1)} °C (${fx((tc * 9) / 5 + 32, 1)} °F)` },
          { k: 'Wind', v: `${fx(kmh, 0)} km/h (${fx(kmh / 1.609344, 0)} mph)` },
        ],
        note: 'NWS 2001 index; formula not defined above 50 °F / below 3 mph — plain air temperature shown there.',
      };
    },
  },
  {
    id: 'heat-index', code: 'MISC-45', name: 'Heat-index calculator', family: 'misc',
    job: 'Hot, humid air to the Rothfusz apparent temperature.',
    fields: [
      { id: 'temp', label: 'Air temperature', def: 95 },
      { id: 'tu', label: 'Temp unit', type: 'select', def: 'f', options: [['f', '°F'], ['c', '°C']] },
      { id: 'rh', label: 'Relative humidity (%)', def: 55 },
    ],
    compute: (v) => {
      const t = num(v, 'temp'); const rh = num(v, 'rh');
      if (!Number.isFinite(t)) return { rows: [], err: 'Air temperature must be a number.' };
      if (!(rh >= 0 && rh <= 100)) return { rows: [], err: 'Relative humidity (0–100).' };
      const tf = v.tu === 'c' ? (t * 9) / 5 + 32 : t;
      let hi;
      if (tf >= 80 && rh >= 40) {
        hi = -42.379 + 2.28381 * tf + 11.2191 * rh - 0.000293 * tf * tf - 0.00657 * tf * rh - 0.0273 * rh * rh
          + 0.000331 * tf * tf * rh + 0.0000144 * tf * rh * rh - 0.0000022 * tf * tf * rh * rh;
        if (rh < 13 && tf >= 80 && tf <= 112) hi -= ((13 - rh) / 4) * Math.sqrt(Math.abs((17 - Math.abs(tf - 85)) / 17));
        if (rh > 85 && tf >= 80 && tf <= 105) hi += ((rh - 85) / 10) * ((87 - tf) / 5);
      } else {
        hi = 0.5 * (tf + 61 + (tf - 68) / 9 - rh / 5); // simple blend below the Rothfusz range
      }
      return {
        rows: [
          { k: 'Heat index', v: `${fx(hi, 1)} °F / ${fx((hi - 32) * 5 / 9, 1)} °C`, cls: hi >= 105 ? 'err' : hi >= 90 ? 'hl' : '' },
          { k: 'Air', v: `${fx(tf, 1)} °F` },
          { k: 'Humidity', v: `${fx(rh, 0)}%` },
        ],
        note: 'Rothfusz regression in shade; full sun adds up to 15 °F — and it feeds the alerts.',
      };
    },
  },
  {
    id: 'dew-point', code: 'MISC-46', name: 'Dew-point calculator', family: 'misc',
    job: 'Temperature and humidity to the Magnus dew point.',
    fields: [
      { id: 'temp', label: 'Air temperature', def: 25 },
      { id: 'tu', label: 'Temp unit', type: 'select', def: 'c', options: [['c', '°C'], ['f', '°F']] },
      { id: 'rh', label: 'Relative humidity (%)', def: 60 },
    ],
    compute: (v) => {
      const tIn = num(v, 'temp'); const rh = num(v, 'rh');
      if (!Number.isFinite(tIn)) return { rows: [], err: 'Air temperature must be a number.' };
      if (!(rh > 0 && rh <= 100)) return { rows: [], err: 'Relative humidity (0–100).' };
      const tc = v.tu === 'f' ? ((tIn - 32) * 5) / 9 : tIn;
      const a = 17.62; const b = 243.12; // Magnus/Raabe
      const g = Math.log(rh / 100) + (a * tc) / (b + tc);
      const td = (b * g) / (a - g);
      const spread = tc - td;
      return {
        rows: [
          { k: 'Dew point', v: `${fx(td, 1)} °C / ${fx((td * 9) / 5 + 32, 1)} °F`, cls: 'hl' },
          { k: 'Spread', v: `${fx(spread, 1)} °C`, cls: spread < 3 ? 'hl' : '' },
          { k: 'Comfort', v: td > 21 ? 'Muggy' : td > 16 ? 'Humid' : td > 10 ? 'Comfortable' : 'Dry' },
        ],
        note: 'Magnus formula (Raabe constants); a spread under 3 °C means fog is near.',
      };
    },
  },
  {
    id: 'bandwidth', code: 'MISC-47', name: 'Bandwidth calculator', family: 'misc',
    job: 'Users × per-user Mbps to a sustained link with a data bill.',
    fields: [
      { id: 'users', label: 'Simultaneous users', def: 10 },
      { id: 'per', label: 'Mbps per user', def: 25 },
      { id: 'contention', label: 'Contention ratio', type: 'select', def: '1', options: [['1', '1:1 (guaranteed)'], ['20', '1:20 (shared)'], ['50', '1:50 (best effort)']] },
    ],
    compute: (v) => {
      const users = num(v, 'users'); const per = num(v, 'per'); const c = numOr(v, 'contention', 1);
      if (!(users >= 0)) return { rows: [], err: 'Users must be non-negative.' };
      if (!(per > 0)) return { rows: [], err: 'Mbps per user must be positive.' };
      if (!(c >= 1)) return { rows: [], err: 'Contention ratio.' };
      const peak = users * per; const sus = peak / c;
      const bytes = (sus * 1e6) / 8;
      return {
        rows: [
          { k: 'Peak demand', v: `${fx(peak, 0)} Mbps` },
          { k: 'Sustained link', v: `${fx(sus, 1)} Mbps`, cls: 'hl' },
          { k: 'Data per hour', v: `${fx((bytes * 3600) / 1e9, 2)} GB` },
          { k: 'Data per month', v: `${fx((bytes * 86400 * 30) / 1e12, 2)} TB`, cls: 'hl' },
        ],
        note: 'Uplink-heavy apps (video calls, backups) need headroom; contention is what ISPs share on.',
      };
    },
  },
  {
    id: 'base64', code: 'MISC-48', name: 'Base64 encoder', family: 'misc',
    job: 'UTF-8-safe Base64 encode and decode — text in, text out.',
    fields: [
      { id: 'mode', label: 'Direction', type: 'select', def: 'enc', options: [['enc', 'Encode to Base64'], ['dec', 'Decode from Base64']] },
      { id: 'text', label: 'Text', def: 'Héllo, 世界 👋' },
    ],
    compute: (v) => {
      const s = v.text ?? '';
      if (v.mode === 'dec') {
        try {
          const bin = atob(s.trim());
          const u = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
          const out = new TextDecoder('utf-8', { fatal: true }).decode(u);
          return { rows: [{ k: 'Decoded', v: out, cls: 'hl' }, { k: 'Bytes', v: String(u.length) }], note: 'Decoding validates UTF-8; invalid bytes are reported as an error.' };
        } catch {
          return { rows: [], err: 'Base64 text — not valid Base64 or not UTF-8.' };
        }
      }
      if (s === '') return { rows: [], err: 'Text is empty.' };
      try {
        const bytes = new TextEncoder().encode(s);
        let bin = '';
        for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
        const out = btoa(bin);
        return { rows: [{ k: 'Base64', v: out, cls: 'hl' }, { k: 'Bytes', v: String(bytes.length) }], note: 'UTF-8 first, then btoa — emoji survive the round trip.' };
      } catch {
        return { rows: [], err: 'Text could not be encoded.' };
      }
    },
  },
  {
    id: 'url-encode', code: 'MISC-49', name: 'URL encoder', family: 'misc',
    job: 'Percent-encode a string for URLs, or decode it back.',
    fields: [
      { id: 'mode', label: 'Direction', type: 'select', def: 'enc', options: [['enc', 'Encode'], ['dec', 'Decode']] },
      { id: 'text', label: 'Text', def: 'https://example.com/路径?q=a b&c=+' },
    ],
    compute: (v) => {
      const s = v.text ?? '';
      if (s === '') return { rows: [], err: 'Text is empty.' };
      if (v.mode === 'dec') {
        try {
          const out = decodeURIComponent(s.replace(/\+/g, ' '));
          return { rows: [{ k: 'Decoded', v: out, cls: 'hl' }], note: '“+” is treated as a space, form-style.' };
        } catch {
          return { rows: [], err: 'Text contains an invalid % escape.' };
        }
      }
      const enc = encodeURIComponent(s);
      const form = enc.replace(/ /g, '+').replace(/[!'()*~]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
      return {
        rows: [
          { k: 'URI component', v: enc, cls: 'hl' },
          { k: 'Form style (+ = space)', v: form },
        ],
        note: 'encodeURIComponent leaves ! ‘ ( ) * unescaped in some paths; the form row escapes them and maps spaces to “+”.',
      };
    },
  },
  {
    id: 'time-duration', code: 'MISC-50', name: 'Time-duration calculator', family: 'misc',
    job: 'Two date & times to an elapsed days/hours/minutes breakdown.',
    fields: [
      { id: 'from', label: 'From', def: '2026-01-10T09:15' },
      { id: 'to', label: 'To', def: '2026-03-05T18:45' },
    ],
    compute: (v) => {
      const a = dtm(v.from); const b = dtm(v.to);
      if (!a) return { rows: [], err: 'Start — use “2026-01-10T09:15”.' };
      if (!b) return { rows: [], err: 'End — use “2026-03-05T18:45”.' };
      const ms = b.getTime() - a.getTime();
      if (ms < 0) return { rows: [], err: 'End is before the start.' };
      const mins = Math.floor(ms / 60000);
      const days = Math.floor(mins / 1440); const hrs = Math.floor((mins % 1440) / 60); const mm = mins % 60;
      const parts: string[] = [];
      if (days) parts.push(`${days} day${days > 1 ? 's' : ''}`);
      if (hrs || days) parts.push(`${hrs} h`);
      parts.push(`${mm} min`);
      return {
        rows: [
          { k: 'Elapsed', v: parts.join(' '), cls: 'hl' },
          { k: 'Total hours', v: fx(mins / 60, 2) },
          { k: 'Total minutes', v: mins.toLocaleString('en-US') },
        ],
      };
    },
  },
  {
    id: 'day-counter', code: 'MISC-51', name: 'Day counter', family: 'misc',
    job: 'Two dates to days between — exact, no drift, no network.',
    fields: [
      { id: 'from', label: 'From date', type: 'date', def: '2025-01-01' },
      { id: 'to', label: 'To date', type: 'date', def: '2026-01-01' },
    ],
    compute: (v) => {
      const a = ymd(v.from); const b = ymd(v.to);
      if (!a) return { rows: [], err: 'From date (YYYY-MM-DD).' };
      if (!b) return { rows: [], err: 'To date (YYYY-MM-DD).' };
      const days = Math.round((Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) - Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / DAY);
      const sign = days < 0 ? '-' : '';
      const n = Math.abs(days);
      return {
        rows: [
          { k: 'Days between', v: `${sign}${n.toLocaleString('en-US')}`, cls: 'hl' },
          { k: 'Weeks', v: `${sign}${Math.floor(n / 7)} w ${n % 7} d` },
          { k: 'Months ≈', v: `${sign}${fx(n / 30.437, 1)}` },
          { k: 'Years ≈', v: `${sign}${fx(n / 365.25, 2)}` },
        ],
        note: 'End day is not counted (from → to is a plain date subtraction).',
      };
    },
  },
  {
    id: 'day-of-week', code: 'MISC-52', name: 'Day of the week', family: 'misc',
    job: 'A date to its weekday, ISO week, and day-of-year.',
    fields: [{ id: 'date', label: 'Date', type: 'date', def: '2026-07-04' }],
    compute: (v) => {
      const d = ymd(v.date);
      if (!d) return { rows: [], err: 'Date (YYYY-MM-DD).' };
      const wd = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][d.getDay()];
      const doy = Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(d.getFullYear(), 0, 0)) / DAY);
      const leap = (d.getFullYear() % 4 === 0 && d.getFullYear() % 100 !== 0) || d.getFullYear() % 400 === 0;
      return {
        rows: [
          { k: 'Day of week', v: wd, cls: 'hl' },
          { k: 'Calendar', v: dateStr(d) },
          { k: 'ISO week', v: String(isoWeek(d)) },
          { k: 'Day of year', v: `${doy} / ${leap ? 366 : 365}` },
        ],
        note: 'Weekday comes from the built-in calendar, not a fetch.',
      };
    },
  },
];
