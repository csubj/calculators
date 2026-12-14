// HEALTH-01…28 + the global METRIC/IMPERIAL engine (src/lib/units.ts).
// The unit module reads localStorage/document at import time, so the DOM is
// stubbed before the dynamic import. Conversion goldens use the exact
// defined factors (2.54 cm/in, 0.45359237 kg/lb, 1.609344 km/mi).
import { describe, it, expect, vi } from 'vitest';

const store = new Map<string, string>();
const listeners: { type: string; detail: unknown }[] = [];
const documentElement = { dataset: {} as Record<string, string> };

// Stub the DOM before the module import: units.ts reads localStorage at load.
vi.stubGlobal('localStorage', {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => store.set(k, v),
  removeItem: (k: string) => store.delete(k),
});
vi.stubGlobal('document', {
  documentElement,
  dispatchEvent: (e: { type: string; detail: unknown }) => { listeners.push(e); return true; },
});

const units = await import('../src/lib/units');

describe('unit system state', () => {
  it('starts metric when nothing is stored', () => {
    expect(units.getUnitSystem()).toBe('metric');
  });
  it('switching to imperial persists, sets the dataset, and broadcasts', () => {
    units.setUnitSystem('imperial');
    expect(units.getUnitSystem()).toBe('imperial');
    expect(store.get('calc:units')).toBe('imperial');
    expect(documentElement.dataset.units).toBe('imperial');
    const last = listeners[listeners.length - 1];
    expect(last.type).toBe('calc:units');
    expect(last.detail).toBe('imperial');
  });
  it('re-setting the same system does not re-broadcast', () => {
    const before = listeners.length;
    units.setUnitSystem('imperial');
    expect(listeners.length).toBe(before);
  });
  it('switches back to metric', () => {
    units.setUnitSystem('metric');
    expect(units.getUnitSystem()).toBe('metric');
    expect(store.get('calc:units')).toBe('metric');
  });
});

const hField = { id: 'h', label: 'Height (cm)', def: 170, group: 'height' } as const;
const wField = { id: 'w', label: 'Weight (kg)', def: 70, group: 'weight' } as const;

describe('labelFor', () => {
  it('shows the canonical label in metric and the imperial one in imperial', () => {
    expect(units.labelFor('bmi', hField as never, 'metric')).toBe('Height (cm)');
    expect(units.labelFor('bmi', hField as never, 'imperial')).toBe('Height (in)');
    expect(units.labelFor('bmi', wField as never, 'imperial')).toBe('Weight (lb)');
  });
  it('returns null for fields the unit system does not manage', () => {
    expect(units.labelFor('bmi', { id: 'age', label: 'Age (years)' } as never, 'imperial')).toBeNull();
  });
  it('honours the per-field imperial override (concrete thickness is inches)', () => {
    const t = { id: 't', label: 'Thickness (ft)' } as never;
    expect(units.labelFor('concrete', t, 'imperial')).toBe('Thickness (in)');
  });
});

describe('displayInput (user text → canonical)', () => {
  it('passes metric input through unchanged', () => {
    expect(units.displayInput('bmi', hField as never, '180', 'metric')).toBe('180');
  });
  it('converts inches to cm exactly (70.87 in = 180.0098 cm)', () => {
    expect(units.displayInput('bmi', hField as never, '70.87', 'imperial')).toBe('180.0098');
  });
  it('converts pounds to kg (154.32 lb = 69.9984 kg)', () => {
    expect(units.displayInput('bmi', wField as never, '154.32', 'imperial')).toBe('69.9984');
  });
  it('round-trips in → cm → in and lb → kg → lb', () => {
    const cm = units.displayInput('bmi', hField as never, '70', 'imperial'); // 70 in = 177.8 cm
    expect(cm).toBe('177.8');
    expect(units.displayOutput('bmi', 'h', Number(cm), 'imperial')).toBe('70');
    const kg = units.displayInput('bmi', wField as never, '154.3236', 'imperial');
    expect(Number(kg)).toBeCloseTo(70, 3);
    expect(units.displayOutput('bmi', 'w', Number(kg), 'imperial')).toBe('154.324');
  });
  it('returns raw text for empty, non-numeric, or unmanaged fields', () => {
    expect(units.displayInput('bmi', hField as never, '', 'imperial')).toBe('');
    expect(units.displayInput('bmi', hField as never, 'abc', 'imperial')).toBe('abc');
    expect(units.displayInput('bmi', { id: 'age', label: 'Age' } as never, '30', 'imperial')).toBeNull();
  });
  it('converts the concrete thickness override (6 in = 15.24 cm)', () => {
    const t = { id: 't', label: 'Thickness (ft)' } as never;
    expect(units.displayInput('concrete', t, '6', 'imperial')).toBe('15.24');
  });
});

describe('displayOutput (canonical → user text)', () => {
  it('shows the canonical value in metric', () => {
    expect(units.displayOutput('bmi', 'w', 70, 'metric')).toBe('70');
  });
  it('converts kg → lb (70 kg = 154.324 lb)', () => {
    expect(units.displayOutput('bmi', 'w', 70, 'imperial')).toBe('154.324');
  });
  it('converts cm → in (180 cm = 70.866 in)', () => {
    expect(units.displayOutput('bmi', 'h', 180, 'imperial')).toBe('70.866');
  });
  it('returns null for unmanaged fields and non-finite values', () => {
    expect(units.displayOutput('bmi', 'age', 30, 'imperial')).toBeNull();
    expect(units.displayOutput('bmi', 'w', Number.NaN, 'imperial')).toBeNull();
  });
});

describe('rowDisplay (composite result rows)', () => {
  it('converts the BMI healthy band kg → lb', () => {
    expect(units.rowDisplay('bmi', 'Healthy band', '53.5–72 kg', 'imperial')).toBe('117.947–158.733 lb');
  });
  it('converts a pace composite min/km → min/mi (5:16 /km = 8:29 /mi)', () => {
    expect(units.rowDisplay('pace', 'Pace', '5:16 /km', 'imperial')).toBe('8:29 /mi');
  });
  it('does nothing in metric or for unregistered rows', () => {
    expect(units.rowDisplay('bmi', 'Healthy band', '53.5–72 kg', 'metric')).toBeNull();
    expect(units.rowDisplay('bmi', 'Unknown', '53.5–72 kg', 'imperial')).toBeNull();
  });
});