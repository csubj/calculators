// Spec-driven calculator engine: one generic page per tool, so the long
// calculator.net-style catalog lives as data, not as 170 hand-written pages.

import type { ChartSpec } from './chart';

export type FieldType = 'number' | 'select' | 'text' | 'date';

export interface Field {
  id: string;
  label: string;
  type?: FieldType;
  def?: string | number;
  /** select options: [value, label] */
  options?: [string, string][];
  min?: number;
  max?: number;
  step?: string;
  /** show this field only when [fieldId] === value (client hides otherwise) */
  showIf?: [string, string];
  suffix?: string;
  /** unit group for the global METRIC/IMPERIAL selector (see src/lib/units.ts) */
  group?: string;
}
export interface Row {
  k: string;
  v: string;
  cls?: 'hl' | 'err' | '';
}


export interface List {
  head: string[];
  rows: (string | number)[][];
}
export interface Result {
  rows: Row[];
  list?: List;
  /** optional trend chart drawn above the detail table on engine pages */
  chart?: ChartSpec;
  note?: string;
  /** names the offending input; shown in red instead of rows */
  err?: string;
}
export interface Spec {
  id: string;
  code: string;
  name: string;
  job: string;
  family: 'fin' | 'health' | 'math' | 'misc';
  fields: Field[];
  /** null => invalid inputs; the page shows an error naming the panel. */
  compute: (v: Record<string, string>) => Result | null;
}

/** Read a numeric field; NaN when empty or unparsable. */
export function num(v: Record<string, string>, id: string): number {
  return Number((v[id] ?? '').trim());
}

/** Read a numeric field with a fallback (empty counts as fallback). */
export function numOr(v: Record<string, string>, id: string, fallback: number): number {
  const raw = (v[id] ?? '').trim();
  if (raw === '') return fallback;
  const n = Number(raw);
  return Number.isFinite(n) ? n : fallback;
}

export function ok(n: number): boolean {
  return Number.isFinite(n);
}