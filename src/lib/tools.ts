// The tool registry: one source of truth for the hub, rail, and headers.
// Hand-written bespoke tools live here; engine-driven tools come from the
// spec files via specs-index so adding a spec family needs no edit here.
import { SPECS } from './specs-index';
import type { Spec } from './spec';

export type Family = 'ip' | 'fin' | 'health' | 'math' | 'misc' | 'util';

export interface Tool {
  code: string;
  name: string;
  job: string;
  href: string;
  family: Family;
}

export const FAMILIES = [
  { id: 'ip', label: 'IP SPACE' },
  { id: 'fin', label: 'FINANCIAL PLANNING' },
  { id: 'health', label: 'HEALTH & FITNESS' },
  { id: 'math', label: 'MATH' },
  { id: 'misc', label: 'EVERYDAY & MISC' },
  { id: 'util', label: 'UTILITIES' },
] as const;

const BESPOKE: Tool[] = [
  { code: 'IP-01', name: 'Subnet calculator', job: 'Address + prefix → network, broadcast, host range, mask, wildcard.', href: '/ip/subnet', family: 'ip' },
  { code: 'IP-02', name: 'CIDR planner', job: 'Split a block into subnets, aggregate a list into one covering CIDR.', href: '/ip/planner', family: 'ip' },
  { code: 'IP-03', name: 'Address converter', job: 'IPv4 and IPv6 ↔ decimal, hex, and binary.', href: '/ip/converter', family: 'ip' },
  { code: 'IP-04', name: 'Range ⇄ CIDR', job: 'Start–end addresses to a minimal CIDR list, and CIDR back to a range.', href: '/ip/range', family: 'ip' },
  { code: 'IP-05', name: 'IPv6 helpers', job: 'Expand, compress, prefix info, and subnet ends for IPv6.', href: '/ip/ipv6', family: 'ip' },
  { code: 'FIN-01', name: 'Loan & amortization', job: 'Payment, total interest, and a month-by-month schedule with extra payments.', href: '/fin/loan', family: 'fin' },
  { code: 'FIN-02', name: 'Compound interest', job: 'Growth of a balance with monthly contributions, year by year.', href: '/fin/compound', family: 'fin' },
  { code: 'FIN-03', name: 'Inflation adjustment', job: "What money will cost later, or what a future amount is worth today.", href: '/fin/inflation', family: 'fin' },
  { code: 'FIN-04', name: 'Savings goal', job: 'Months to a goal, or the monthly contribution a deadline demands.', href: '/fin/goal', family: 'fin' },
  { code: 'UT-01', name: 'Percentage', job: 'Percent of, is-what-percent, change, increase and decrease.', href: '/util/percent', family: 'util' },
  { code: 'UT-02', name: 'Date calculator', job: 'Add or subtract days, weeks, months, years; duration between dates.', href: '/util/date', family: 'util' },
  { code: 'UT-03', name: 'Random', job: 'Integers, decimals, and picks from your own list.', href: '/util/random', family: 'util' },
];

function engineTools(): Tool[] {
  return SPECS.map((s: Spec) => ({
    code: s.code,
    name: s.name,
    job: s.job,
    href: `/c/${s.id}`,
    family: s.family as Family,
  }));
}

export const TOOLS: Tool[] = [...BESPOKE, ...engineTools()];

export function toolsByFamily(family: Family): Tool[] {
  return TOOLS.filter((t) => t.family === family);
}