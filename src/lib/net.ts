// IPv4 / IPv6 math. Everything here is exact integer arithmetic — no floats.

export function parseIPv4(input: string): number | null {
  const s = input.trim();
  if (!/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.test(s)) return null;
  const parts = s.split('.');
  for (const p of parts) {
    if (p.length > 1 && p.startsWith('0')) return null; // strict: no leading zeros
    if (Number(p) > 255) return null;
  }
  const [a, b, c, d] = parts.map(Number);
  return (((a * 256 + b) * 256 + c) * 256 + d) >>> 0;
}

export function ipv4ToString(n: number): string {
  return [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.');
}

export function ipv4ToDec(n: number): string {
  return (n >>> 0).toString(10);
}

export function decToIPv4(dec: string): number | null {
  const s = dec.trim();
  if (!/^\d{1,10}$/.test(s)) return null;
  const n = Number(s);
  if (!Number.isSafeInteger(n) || n > 0xffffffff) return null;
  return n >>> 0;
}

export function maskFromPrefix(p: number): number {
  if (p < 0 || p > 32) return NaN;
  return p === 0 ? 0 : (0xffffffff << (32 - p)) >>> 0;
}

export function prefixFromMask(mask: number): number | null {
  let p = 0;
  let seenZero = false;
  for (let i = 31; i >= 0; i--) {
    const bit = (mask >>> i) & 1;
    if (bit) {
      if (seenZero) return null; // not contiguous
      p++;
    } else {
      seenZero = true;
    }
  }
  return p;
}

export function wildcardFromMask(mask: number): number {
  return (~mask) >>> 0;
}

export function hostsFromPrefix(p: number): number {
  if (p >= 32) return 1;
  if (p === 31) return 2; // RFC 3021 point-to-point
  return 2 ** (32 - p) - 2;
}

export interface SubnetInfo {
  network: number;
  broadcast: number;
  first: number;
  last: number;
  hosts: number;
  mask: number;
  wildcard: number;
  prefix: number;
}

export function subnetInfo(addr: number, prefix: number): SubnetInfo | null {
  if (!(prefix >= 0 && prefix <= 32)) return null;
  const mask = maskFromPrefix(prefix);
  const network = (addr & mask) >>> 0;
  const broadcast = (network | (~mask >>> 0)) >>> 0;
  const first = prefix >= 31 ? network : network + 1;
  const last = prefix >= 31 ? broadcast : broadcast - 1;
  return {
    network,
    broadcast,
    first,
    last,
    hosts: hostsFromPrefix(prefix),
    mask,
    wildcard: wildcardFromMask(mask),
    prefix,
  };
}

/** Greedy: minimal set of CIDRs covering [start, end] inclusive. */
export function rangeToCidrs(startStr: string, endStr: string): { cidrs: string[]; error?: string } {
  const s = parseIPv4(startStr);
  const e = parseIPv4(endStr);
  if (s === null || e === null) {
    return { cidrs: [], error: 'Both endpoints must be valid dotted-decimal IPv4 addresses.' };
  }
  if (s > e) {
    return { cidrs: [], error: 'Start address is greater than end address.' };
  }
  const cidrs: string[] = [];
  let cur = s;
  while (cur <= e) {
    let size = 1;
    while (size * 2 <= e - cur + 1 && (cur & (size * 2 - 1)) === 0) size *= 2;
    const prefix = 32 - Math.round(Math.log2(size));
    cidrs.push(`${ipv4ToString(cur)}/${prefix}`);
    cur += size;
  }
  return { cidrs };
}

export function cidrToRange(cidrStr: string): { start: number; end: number; prefix: number } | null {
  const m = cidrStr.trim().match(/^(\d{1,3}(?:\.\d{1,3}){3})\/(\d{1,2})$/);
  if (!m) return null;
  const addr = parseIPv4(m[1]);
  const p = Number(m[2]);
  if (addr === null || !(p >= 0 && p <= 32)) return null;
  const info = subnetInfo(addr, p);
  if (!info) return null;
  return { start: info.network, end: info.broadcast, prefix: p };
}

/** Smallest single CIDR containing every address in the list (common prefix). */
export function coveringCidr(cidrs: string[]): { cidr: string; single: boolean; error?: string } | null {
  const parsed: { addr: number; prefix: number }[] = [];
  for (const c of cidrs) {
    const m = c.trim().match(/^(\d{1,3}(?:\.\d{1,3}){3})\/(\d{1,2})$/);
    if (!m) return null;
    const addr = parseIPv4(m[1]);
    if (addr === null) return null;
    const prefix = Number(m[2]);
    if (prefix > 32) return null;
    parsed.push({ addr, prefix });
  }
  if (parsed.length === 0) return null;
  // smallest block containing every input: capped by the inputs' own prefixes
  // (a lone /24 must aggregate to itself, not to a /32 of its network address)
  let p = 32;
  for (const e of parsed) p = Math.min(p, e.prefix);
  for (let i = 1; i < parsed.length; i++) {
    let bits = 32;
    let x = parsed[0].addr ^ parsed[i].addr;
    while (x !== 0) {
      bits--;
      x >>>= 1;
    }
    p = Math.min(p, bits);
  }
  const cover = (parsed[0].addr & maskFromPrefix(p)) >>> 0;
  const single = rangeToCidrs(ipv4ToString(cover), ipv4ToString((cover | (~maskFromPrefix(p) >>> 0)) >>> 0)).cidrs.length === 1;
  return { cidr: `${ipv4ToString(cover)}/${p}`, single };
}

// ---------- IPv6 (BigInt) ----------

const MASK128 = (1n << 128n) - 1n;

function groupsFromHex(gs: string[]): bigint | null {
  let v = 0n;
  for (const g of gs) {
    if (!/^[0-9a-f]{1,4}$/.test(g)) return null;
    v = (v << 16n) | BigInt(parseInt(g, 16));
  }
  return v;
}

export function parseIPv6(input: string): bigint | null {
  let s = input.trim().toLowerCase();
  if (!s) return null;
  if (s.includes('.')) return null; // embedded IPv4 not supported
  const idx = s.indexOf('::');
  if (idx >= 0) {
    if (s.indexOf('::', idx + 1) >= 0) return null;
    const head = s.slice(0, idx);
    const tail = s.slice(idx + 2);
    const headG = head ? head.split(':') : [];
    const tailG = tail ? tail.split(':') : [];
    const missing = 8 - headG.length - tailG.length;
    if (missing < 1) return null;
    return groupsFromHex([...headG, ...Array(missing).fill('0'), ...tailG]);
  }
  const gs = s.split(':');
  if (gs.length !== 8) return null;
  return groupsFromHex(gs);
}

function bigToGroups(v: bigint): string[] {
  const gs: string[] = [];
  for (let i = 7; i >= 0; i--) gs.push(((v >> BigInt(i * 16)) & 0xffffn).toString(16));
  return gs;
}

export function expandIPv6(input: string): string | null {
  const v = parseIPv6(input);
  if (v === null) return null;
  return bigToGroups(v).map((g) => g.padStart(4, '0')).join(':');
}

export function compressIPv6(input: string): string | null {
  const v = parseIPv6(input);
  if (v === null) return null;
  const gs = bigToGroups(v);
  let bestStart = -1;
  let bestLen = 0;
  let curStart = -1;
  let curLen = 0;
  for (let i = 0; i < 8; i++) {
    if (gs[i] === '0') {
      if (curStart < 0) {
        curStart = i;
        curLen = 1;
      } else {
        curLen++;
      }
      if (curLen > bestLen) {
        bestStart = curStart;
        bestLen = curLen;
      }
    } else {
      curStart = -1;
      curLen = 0;
    }
  }
  if (bestLen < 2) return gs.join(':'); // RFC 5952: never shorten a single group
  const before = gs.slice(0, bestStart).join(':');
  const after = gs.slice(bestStart + bestLen).join(':');
  return `${before}::${after}`;
}

export function ipv6ToBigIntString(input: string): string | null {
  const v = parseIPv6(input);
  return v === null ? null : v.toString(10);
}

export function bigIntStringToIPv6(dec: string): string | null {
  const s = dec.trim();
  if (!/^\d{1,39}$/.test(s)) return null;
  const v = BigInt(s);
  if (v > MASK128) return null;
  return groupsToCompressed(v);
}

function groupsToCompressed(v: bigint): string {
  const gs = bigToGroups(v);
  let bestStart = -1;
  let bestLen = 0;
  let curStart = -1;
  let curLen = 0;
  for (let i = 0; i < 8; i++) {
    if (gs[i] === '0') {
      if (curStart < 0) {
        curStart = i;
        curLen = 1;
      } else curLen++;
      if (curLen > bestLen) {
        bestStart = curStart;
        bestLen = curLen;
      }
    } else {
      curStart = -1;
      curLen = 0;
    }
  }
  if (bestLen < 2) return gs.join(':');
  const before = gs.slice(0, bestStart).join(':');
  const after = gs.slice(bestStart + bestLen).join(':');
  return `${before}::${after}`;
}

export interface IPv6SubnetInfo {
  network: string;
  first: string;
  last: string;
  total: string;
  prefix: number;
}

export function ipv6SubnetInfo(addrStr: string, prefix: number): IPv6SubnetInfo | null {
  const v = parseIPv6(addrStr);
  if (v === null || !(prefix >= 0 && prefix <= 128)) return null;
  const shift = BigInt(128 - prefix);
  const mask = prefix === 0 ? 0n : ((~0n << shift) & MASK128);
  const network = v & mask;
  const last = network | ((1n << shift) - 1n);
  return {
    network: groupsToCompressed(network),
    first: groupsToCompressed(network),
    last: groupsToCompressed(last),
    total: (1n << shift).toString(10),
    prefix,
  };
}

export function ipv6ToBinary(input: string): string | null {
  const v = parseIPv6(input);
  if (v === null) return null;
  let bits = '';
  for (let i = 7; i >= 0; i--) {
    bits += ((v >> BigInt(i * 16)) & 0xffffn).toString(2).padStart(16, '0');
  }
  return bits;
}