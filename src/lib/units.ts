// Global unit system: one METRIC/IMPERIAL choice in the console header,
// persisted in localStorage, broadcast to every page via a custom event.
// Unit-aware spec fields declare a `group`; the generic engine page uses
// this module to flip input labels, convert entered values, and convert
// row values back for display. Canonical values always stay what compute
// was written against (cm, kg, km…) — conversion happens only at the edges.

import type { Field } from './spec';

export type UnitSystem = 'metric' | 'imperial';

export const UNITS_EVENT = 'calc:units';
const STORAGE_KEY = 'calc:units';

let current: UnitSystem = 'metric';
try {
  current = localStorage.getItem(STORAGE_KEY) === 'imperial' ? 'imperial' : 'metric';
} catch {
  /* private mode: keep the default, session-only */
}

export function getUnitSystem(): UnitSystem {
  return current;
}

export function setUnitSystem(sys: UnitSystem): void {
  if (sys === current) return; // nothing changed: skip the redundant persist, dataset write, and broadcast
  current = sys;
  try {
    localStorage.setItem(STORAGE_KEY, sys);
  } catch {
    /* non-fatal: the choice just won't persist */
  }
  document.documentElement.dataset.units = sys;
  document.dispatchEvent(new CustomEvent<UnitSystem>(UNITS_EVENT, { detail: sys }));
}

// ---------- groups ----------

interface GroupCustom {
  /** canonical → display (pace: km → min per mile) */
  output: (canon: number) => number;
}

interface GroupDef {
  canon: { label: string; factor?: number };
  imp: { label: string; factor?: number; custom?: GroupCustom };
}

const KG_PER_LB = 0.45359237;
const KM_PER_MI = 1.609344;
const kg2lb = (kg: number): number => kg / KG_PER_LB;

/**
 * Groups keyed by what the canonical unit is. Factors are exact where
 * defined (2.54, 0.45359237); `custom` covers the reciprocal case (pace:
 * canonical km → display minutes per mile).
 */
export const GROUPS: Record<string, GroupDef> = {
  height: {
    canon: { label: 'cm', factor: 1 },
    imp: { label: 'in', factor: 1 / 2.54 },
  },
  weight: {
    canon: { label: 'kg', factor: 1 },
    imp: { label: 'lb', factor: 1 / KG_PER_LB },
  },
  length: {
    canon: { label: 'cm', factor: 1 },
    imp: { label: 'in', factor: 1 / 2.54 },
  },
  pace: {
    canon: { label: '/km' },
    imp: { label: '/mi', custom: { output: (pacePerKm) => pacePerKm * KM_PER_MI } },
  },
};

export type UnitGroupKey = keyof typeof GROUPS;

interface FieldRegEntry {
  group: UnitGroupKey;
  /** per-field display override, e.g. concrete thickness shows inches, not feet */
  imp?: GroupDef['imp'];
}

/**
 * Fields the global unit system takes over, keyed by `specId:fieldId`.
 * The canonical value is whatever `compute` expects; the display unit is
 * only what the user sees and types. A field's own `group` declaration is
 * authoritative — the registry covers specs written before groups existed
 * and carries per-field display overrides.
 */
const FIELD_REGISTRY: Record<string, FieldRegEntry> = {
  'bmi:h': { group: 'height' },
  'bmr:h': { group: 'height' },
  'tdee:h': { group: 'height' },
  'calorie:h': { group: 'height' },
  'body-fat:h': { group: 'height' },
  'army-body-fat:h': { group: 'height' },
  'lean-body-mass:h': { group: 'height' },
  'healthy-weight:h': { group: 'height' },
  'overweight:h': { group: 'height' },
  'pregnancy-weight-gain:h': { group: 'height' },
  'body-type:h': { group: 'height' },
  'bsa:h': { group: 'height' },
  'body-fat:neck': { group: 'height' },
  'body-fat:waist': { group: 'height' },
  'body-fat:hip': { group: 'height' },
  'army-body-fat:neck': { group: 'height' },
  'army-body-fat:waist': { group: 'height' },
  'army-body-fat:hip': { group: 'height' },
  'body-type:wrist': { group: 'height' },
  'bmi:w': { group: 'weight' },
  'bmr:w': { group: 'weight' },
  'tdee:w': { group: 'weight' },
  'calorie:w': { group: 'weight' },
  'lean-body-mass:w': { group: 'weight' },
  'protein:w': { group: 'weight' },
  'calories-burned:w': { group: 'weight' },
  'one-rep-max:w': { group: 'weight' },
  'pregnancy-weight-gain:w': { group: 'weight' },
  'bac:w': { group: 'weight' },
  'pace:dist': { group: 'pace' },
  'concrete:l': { group: 'length' },
  'concrete:w': { group: 'length' },
  'concrete:t': { group: 'length', imp: { label: 'in', factor: 1 / 2.54 } },
};

export function fieldGroup(specId: string, fieldId: string, declared?: UnitGroupKey): FieldRegEntry | undefined {
  const key = `${specId}:${fieldId}`;
  if (declared) return FIELD_REGISTRY[key] ?? { group: declared };
  return FIELD_REGISTRY[key];
}

// ---------- composite rows ----------

interface RowConv {
  /** display string → canonical number (e.g. '5:16' → 5.2667 min) */
  parse?: (s: string) => number;
  /** canonical number → display string (e.g. 8.478 → '8:29') */
  format?: (n: number) => string;
  /** canonical → display scale (kg→lb, min/km→min/mi) */
  convert: (n: number) => number;
  /** unit word as compute writes it ('kg', '/km') */
  canonLabel: string;
  /** unit word it becomes in imperial ('lb', '/mi') */
  impLabel: string;
}

/**
 * Result rows can be composites ('53.5–72 kg', '5:16 /km'), which a plain
 * numeric field conversion cannot express. Keyed by `specId#rowKey`.
 */
const ROWS: Record<string, RowConv> = {
  'bmi#Healthy band': { convert: kg2lb, canonLabel: 'kg', impLabel: 'lb' },
  'pace#Pace': {
    parse: (s) => {
      const m = /^(\d+):(\d{1,2})$/.exec(s.trim());
      return m ? Number(m[1]) + Number(m[2]) / 60 : NaN;
    },
    format: (min) => `${Math.floor(min)}:${String(Math.round((min % 1) * 60)).padStart(2, '0')}`,
    convert: (pacePerKm) => pacePerKm * KM_PER_MI,
    canonLabel: '/km',
    impLabel: '/mi',
  },
};

// ---------- conversions ----------

function typeIsNumber(field: Field): boolean {
  return field.type === undefined || field.type === 'number';
}

function roundIn(x: number): number {
  if (!Number.isFinite(x)) return x;
  // 4 dp with a toPrecision scrub: 170in round-trips to 170, not 169.9997
  return Math.round(Number(x.toPrecision(10)) * 1e4) / 1e4;
}

function roundOut(x: number): number {
  if (!Number.isFinite(x)) return x;
  // Kill float artifacts from unit factors (70kg → 154.32lb → 69.99999kg)
  // and keep displays readable (154.3236, not 154.323599).
  return Math.round(Number(x.toPrecision(9)) * 1e3) / 1e3;
}

/** Strip a trailing unit parenthetical so the group label can replace it. */
function stripTrailingUnits(label: string): string {
  return label.replace(/\s*\((?:cm|kg|km|in|lb|mm|m|ft|mi|oz|st|g|L|ml)\)\s*$/, '').trim();
}

/** Label for a unit field in the given system; null when the field is not unit-aware. */
export function labelFor(specId: string, field: Field, sys: UnitSystem): string | null {
  const entry = fieldGroup(specId, field.id, field.group as UnitGroupKey | undefined);
  if (!entry) return null;
  const display = sys === 'imperial' ? (entry.imp ?? GROUPS[entry.group].imp) : GROUPS[entry.group].canon;
  return `${stripTrailingUnits(field.label)} (${display.label})`;
}

/**
 * User-entered text → the canonical string compute expects.
 * Returns null when the field is not unit-aware (caller uses the raw value).
 */
export function displayInput(specId: string, field: Field, raw: string, sys: UnitSystem): string | null {
  const entry = fieldGroup(specId, field.id, field.group as UnitGroupKey | undefined);
  if (!entry || !typeIsNumber(field)) return null;
  const trimmed = raw.trim();
  if (trimmed === '') return raw;
  const n = Number(trimmed);
  if (!Number.isFinite(n)) return raw;
  if (sys === 'metric') return String(n);
  const display = entry.imp ?? GROUPS[entry.group].imp;
  const canon = GROUPS[entry.group].canon;
  // display unit = `factor` canonical units; canonical = display / factor
  const ratio = (display.factor ?? 1) / (canon.factor ?? 1);
  return String(roundIn(n / ratio));
}

/**
 * Canonical number → display string for the current system.
 * Returns null when the field is not unit-aware (caller shows canonical).
 */
export function displayOutput(
  specId: string,
  fieldId: string,
  canon: number,
  sys: UnitSystem,
  declared?: UnitGroupKey,
): string | null {
  const entry = fieldGroup(specId, fieldId, declared);
  if (!entry || !Number.isFinite(canon)) return null;
  if (sys === 'metric') return String(canon);
  const display = entry.imp ?? GROUPS[entry.group].imp;
  const groupCanon = GROUPS[entry.group].canon;
  const ratio = (display.factor ?? 1) / (groupCanon.factor ?? 1);
  const v = display.custom ? display.custom.output(canon) : canon * ratio;
  return String(roundOut(v));
}

/**
 * Composite result-row value ('53.5–72 kg', '5:16 /km') → the same string
 * with numbers and unit word swapped for the current system. Returns null
 * when nothing is registered (caller shows the canonical string).
 */
export function rowDisplay(specId: string, key: string, value: string, sys: UnitSystem): string | null {
  if (sys === 'metric') return null;
  const rc = ROWS[`${specId}#${key}`];
  if (!rc || !value) return null;
  const word = rc.canonLabel;
  // Timed composite ('5:16 /km') when the row carries parse/format hooks —
  // checked first so the seconds part is not mistaken for a standalone
  // number-with-unit by the numeric branch below.
  if (rc.parse && rc.format) {
    const m = new RegExp(`^(\\d+):(\\d{1,2})\\s*${word.replace('/', '\\/')}$`).exec(value.trim());
    if (m) {
      const canon = rc.parse(`${m[1]}:${m[2]}`);
      if (Number.isFinite(canon)) return `${rc.format(roundOut(rc.convert(canon)))} ${rc.impLabel}`;
    }
  }
  // Numeric list with an embedded canonical unit word: convert each number.
  const numRe = new RegExp(`(-?\\d+(?:\\.\\d+)?(?:\\s*[–-]\\s*-?\\d+(?:\\.\\d+)?)?)\\s*${word}`, 'g');
  if (numRe.test(value)) {
    numRe.lastIndex = 0;
    return value.replace(numRe, (_all, nums: string) => {
      const conv = nums.split(/\s*[–-]\s*/).map((s) => String(roundOut(rc.convert(Number(s))))).join('–');
      return `${conv} ${rc.impLabel}`;
    });
  }
  return null;
}
