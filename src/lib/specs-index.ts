// Aggregates every family spec file via glob: adding a family = adding a file.
import type { Spec } from './spec';

const modules = import.meta.glob('./specs/*.ts', { eager: true }) as Record<string, { SPECS: Spec[] }>;

export const SPECS: Spec[] = Object.values(modules)
  .flatMap((m) => m.SPECS)
  .sort((a, b) => a.id.localeCompare(b.id));

export function getSpec(id: string): Spec | undefined {
  return SPECS.find((s) => s.id === id);
}