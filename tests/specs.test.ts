// The spec engine: every one of the 187 catalog calculators (FIN/HEALTH/MATH/MISC)
// is data — a fields list plus a pure compute(). This file proves, for ALL of
// them at once: the registry is well-formed, and every calculator produces a
// valid, clean result from its own prefilled defaults. Hand-computed spot
// goldens live in golden.test.ts.
import { describe, it, expect } from 'vitest';
import { SPECS, getSpec } from '../src/lib/specs-index';
import type { Spec, Result } from '../src/lib/spec';

const FAMILY_COUNTS = { fin: 65, health: 28, math: 42, misc: 52 } as const;

/** Values from a spec's own defaults, exactly what the engine page prefills. */
function defaultValues(spec: Spec): Record<string, string> {
  const v: Record<string, string> = {};
  for (const f of spec.fields) {
    if (f.def !== undefined) v[f.id] = String(f.def);
    else if (f.type === 'select') v[f.id] = f.options?.[0]?.[0] ?? '';
    else if (f.type === 'date') v[f.id] = '2000-01-01';
    else if (f.type === 'text') v[f.id] = '';
    else v[f.id] = '1';
  }
  return v;
}

const dirty = (s: string) => /NaN|undefined|Infinity|null/.test(s);

describe('registry', () => {
  it('holds every catalog calculator: 187 specs across four families', () => {
    expect(SPECS).toHaveLength(187);
    const byFamily: Record<string, number> = { fin: 0, health: 0, math: 0, misc: 0 };
    for (const s of SPECS) byFamily[s.family]++;
    expect(byFamily).toEqual(FAMILY_COUNTS);
  });
  it('is sorted by id with unique ids and codes', () => {
    const ids = SPECS.map((s) => s.id);
    expect(ids).toEqual([...ids].sort((a, b) => a.localeCompare(b)));
    expect(new Set(ids).size).toBe(ids.length);
    const codes = SPECS.map((s) => s.code);
    expect(new Set(codes).size).toBe(codes.length);
  });
  it('codes follow the FAMILY-nn scheme and match their family', () => {
    for (const s of SPECS) {
      expect(s.code).toMatch(/^[A-Z]+-\d+$/);
      expect(s.code.startsWith(s.family.toUpperCase().slice(0, 4))).toBe(true);
    }
  });
  it('every spec is complete: name, job, fields, compute', () => {
    for (const s of SPECS) {
      expect(s.name.length).toBeGreaterThan(0);
      expect(s.job.length).toBeGreaterThan(0);
      expect(s.fields.length).toBeGreaterThan(0);
      expect(typeof s.compute).toBe('function');
      const fids = s.fields.map((f) => f.id);
      expect(new Set(fids).size).toBe(fids.length); // no duplicate field ids
      for (const f of s.fields) {
        if (f.type === 'select') {
          expect((f.options?.length ?? 0)).toBeGreaterThan(0);
          if (f.def !== undefined) {
            expect(f.options!.some(([val]) => val === String(f.def))).toBe(true);
          }
        }
      }
    }
  });
  it('getSpec finds by id and returns undefined for unknown ids', () => {
    expect(getSpec('bmi')?.code).toBe('HEALTH-01');
    expect(getSpec('mortgage')?.code).toBe('FIN-05');
    expect(getSpec('no-such-calculator')).toBeUndefined();
  });
});

describe('every calculator computes from its own defaults', () => {
  it('never throws, never returns null, and never shows dirty numbers', () => {
    for (const spec of SPECS) {
      const values = defaultValues(spec);
      let result;
      expect(() => { result = spec.compute(values); }, `${spec.id} threw on defaults`).not.toThrow();
      expect(result, `${spec.id} returned null on defaults`).not.toBeNull();
      const r = result!;
      expect(r.err, `${spec.id} errored on defaults: ${r.err}`).toBeUndefined();
      expect(r.rows.length, `${spec.id} has no rows`).toBeGreaterThan(0);
      for (const row of r.rows) {
        expect(typeof row.k).toBe('string');
        expect(typeof row.v).toBe('string');
        expect(dirty(row.k), `${spec.id} row key dirty: ${row.k}`).toBe(false);
        expect(dirty(row.v), `${spec.id} row value dirty: ${row.k}=${row.v}`).toBe(false);
      }
      if (r.list) {
        for (const cell of r.list.rows.flat()) {
          expect(dirty(String(cell)), `${spec.id} list cell dirty: ${cell}`).toBe(false);
        }
      }
      if (r.chart) {
        expect(r.chart.x.length).toBeGreaterThan(0);
        expect(r.chart.series.length).toBeGreaterThan(0);
        for (const ser of r.chart.series) {
          for (const val of ser.values) {
            expect(Number.isFinite(val), `${spec.id} chart value not finite`).toBe(true);
          }
        }
      }
    }
  });

  it('is deterministic: same inputs produce identical results', () => {
    for (const spec of SPECS) {
      // password/dice/age are random- or clock-based; skip the equality check there
      if (['password', 'dice', 'age'].includes(spec.id)) continue;
      const values = defaultValues(spec);
      expect(JSON.stringify(spec.compute(values)), `${spec.id} not deterministic`).toBe(JSON.stringify(spec.compute(values)));
    }
  });
});

describe('invalid input is handled, never thrown', () => {
  // 42 of the 187 specs compute from internal fallbacks (num → Number('') = 0,
  // numOr defaults, prefilled field defs) instead of rejecting empty input — by
  // design. The universal contract is robustness: nothing throws, and nothing
  // ever renders a dirty number (NaN / undefined / Infinity).
  it('empty values never throw and never yield dirty numbers', () => {
    for (const spec of SPECS) {
      let result: Result | null | undefined;
      expect(() => { result = spec.compute({}); }, `${spec.id} threw on empty input`).not.toThrow();
      if (result === null || result === undefined) continue;
      const r = result;
      for (const row of r.rows) {
        expect(dirty(row.k), `${spec.id} empty-input row key dirty: ${row.k}`).toBe(false);
        expect(dirty(row.v), `${spec.id} empty-input row value dirty: ${row.k}=${row.v}`).toBe(false);
      }
      if (r.list) {
        for (const cell of r.list.rows.flat()) {
          expect(dirty(String(cell)), `${spec.id} empty-input list cell dirty: ${cell}`).toBe(false);
        }
      }
    }
  });
});