// IP-01…IP-05 (subnet, CIDR planner, address converter, range⇄CIDR, IPv6 helpers)
// all run on this module. Every exported function is proven against
// hand-computed values — the exact-integer IPv4 math and the BigInt IPv6 math.
import { describe, it, expect } from 'vitest';
import {
  parseIPv4, ipv4ToString, ipv4ToDec, decToIPv4,
  maskFromPrefix, prefixFromMask, wildcardFromMask, hostsFromPrefix,
  subnetInfo, rangeToCidrs, cidrToRange, coveringCidr,
  parseIPv6, expandIPv6, compressIPv6, ipv6ToBigIntString, bigIntStringToIPv6,
  ipv6SubnetInfo, ipv6ToBinary,
} from '../src/lib/net';

// 192.168.1.10 = 0xC0A8010A = 3232235786
const A = 3232235786;

describe('parseIPv4', () => {
  it('parses dotted-decimal to a 32-bit unsigned integer', () => {
    expect(parseIPv4('192.168.1.10')).toBe(A);
    expect(parseIPv4('0.0.0.0')).toBe(0);
    expect(parseIPv4('255.255.255.255')).toBe(4294967295);
    expect(parseIPv4('10.0.0.1')).toBe(167772161);
  });
  it('trims surrounding whitespace', () => {
    expect(parseIPv4('  192.168.1.10  ')).toBe(A);
  });
  it('rejects malformed, out-of-range, and leading-zero input', () => {
    expect(parseIPv4('256.1.1.1')).toBeNull();
    expect(parseIPv4('1.2.3')).toBeNull();
    expect(parseIPv4('1.2.3.4.5')).toBeNull();
    expect(parseIPv4('01.2.3.4')).toBeNull(); // strict: no leading zeros
    expect(parseIPv4('1.2. 3.4')).toBeNull(); // inner space fails the octet regex
    expect(parseIPv4(' 1.2.3.4 ')).toBe(16909060); // surrounding whitespace is trimmed
    expect(parseIPv4('')).toBeNull();
    expect(parseIPv4('abc')).toBeNull();
    expect(parseIPv4('-1.2.3.4')).toBeNull();
  });
});

describe('ipv4ToString / ipv4ToDec / decToIPv4', () => {
  it('converts integer back to dotted-decimal', () => {
    expect(ipv4ToString(A)).toBe('192.168.1.10');
    expect(ipv4ToString(0)).toBe('0.0.0.0');
    expect(ipv4ToString(4294967295)).toBe('255.255.255.255');
  });
  it('round-trips every address through string → integer → string', () => {
    for (const s of ['0.0.0.0', '1.2.3.4', '192.168.1.10', '172.16.0.1', '255.255.255.255', '10.20.30.40']) {
      expect(ipv4ToString(parseIPv4(s)!)).toBe(s);
    }
  });
  it('renders decimal strings and parses them back', () => {
    expect(ipv4ToDec(A)).toBe('3232235786');
    expect(decToIPv4('3232235786')).toBe(A);
    expect(decToIPv4('0')).toBe(0);
  });
  it('rejects decimals outside 32-bit range or malformed', () => {
    expect(decToIPv4('4294967296')).toBeNull(); // 2^32
    expect(decToIPv4('1.5')).toBeNull();
    expect(decToIPv4('')).toBeNull();
    expect(decToIPv4('12345678901234')).toBeNull(); // > 10 digits
  });
});

describe('maskFromPrefix / prefixFromMask / wildcardFromMask / hostsFromPrefix', () => {
  it('builds the exact mask for each prefix length', () => {
    expect(maskFromPrefix(0)).toBe(0);
    expect(maskFromPrefix(1)).toBe(2147483648); // 0x80000000
    expect(maskFromPrefix(24)).toBe(4294967040); // 0xFFFFFF00
    expect(maskFromPrefix(31)).toBe(4294967294); // 0xFFFFFFFE
    expect(maskFromPrefix(32)).toBe(4294967295); // 0xFFFFFFFF
  });
  it('rejects prefixes outside 0–32', () => {
    expect(Number.isNaN(maskFromPrefix(-1))).toBe(true);
    expect(Number.isNaN(maskFromPrefix(33))).toBe(true);
  });
  it('recovers the prefix from a contiguous mask', () => {
    expect(prefixFromMask(4294967040)).toBe(24);
    expect(prefixFromMask(0)).toBe(0);
    expect(prefixFromMask(4294967295)).toBe(32);
    expect(prefixFromMask(4294967294)).toBe(31);
    expect(prefixFromMask(2147483648)).toBe(1);
  });
  it('rejects non-contiguous masks', () => {
    expect(prefixFromMask(4042322160)).toBeNull(); // 0xF0F0F0F0
    expect(prefixFromMask(2147483649)).toBeNull(); // 0x80000001
  });
  it('computes the wildcard as the mask complement', () => {
    expect(wildcardFromMask(4294967040)).toBe(255);
    expect(wildcardFromMask(0)).toBe(4294967295);
  });
  it('counts usable hosts, with RFC 3021 /31 and single /32 addresses', () => {
    expect(hostsFromPrefix(24)).toBe(254);
    expect(hostsFromPrefix(16)).toBe(65534);
    expect(hostsFromPrefix(30)).toBe(2);
    expect(hostsFromPrefix(31)).toBe(2); // point-to-point links
    expect(hostsFromPrefix(32)).toBe(1);
    expect(hostsFromPrefix(0)).toBe(4294967294);
  });
});

describe('subnetInfo', () => {
  it('splits 192.168.1.10/24 into network, broadcast, and host range', () => {
    const i = subnetInfo(A, 24)!;
    expect(i.network).toBe(3232235776); // 192.168.1.0
    expect(i.broadcast).toBe(3232236031); // 192.168.1.255
    expect(i.first).toBe(3232235777); // 192.168.1.1
    expect(i.last).toBe(3232236030); // 192.168.1.254
    expect(i.hosts).toBe(254);
    expect(i.mask).toBe(4294967040);
    expect(i.wildcard).toBe(255);
    expect(i.prefix).toBe(24);
    expect(ipv4ToString(i.network)).toBe('192.168.1.0');
    expect(ipv4ToString(i.broadcast)).toBe('192.168.1.255');
  });
  it('handles the whole internet at /0', () => {
    const i = subnetInfo(A, 0)!;
    expect(i.network).toBe(0);
    expect(i.broadcast).toBe(4294967295);
    expect(i.first).toBe(1);
    expect(i.last).toBe(4294967294);
    expect(i.hosts).toBe(4294967294);
  });
  it('treats /31 as two usable point-to-point addresses and /32 as one', () => {
    const i31 = subnetInfo(3232235522, 31)!; // 192.168.1.2/31
    expect(i31.first).toBe(i31.network);
    expect(i31.last).toBe(i31.broadcast);
    expect(i31.hosts).toBe(2);
    const i32 = subnetInfo(3232235525, 32)!; // 192.168.1.5/32
    expect(i32.first).toBe(i32.network);
    expect(i32.last).toBe(i32.broadcast);
    expect(i32.hosts).toBe(1);
  });
  it('rejects invalid prefixes', () => {
    expect(subnetInfo(A, 33)).toBeNull();
    expect(subnetInfo(A, -1)).toBeNull();
  });
});

describe('rangeToCidrs (IP-04 range → CIDR)', () => {
  it('collapses a full /24-aligned block into one CIDR', () => {
    expect(rangeToCidrs('192.168.0.0', '192.168.255.255')).toEqual({ cidrs: ['192.168.0.0/16'] });
  });
  it('splits an odd range into the minimal CIDR set', () => {
    expect(rangeToCidrs('10.0.0.1', '10.0.0.3')).toEqual({ cidrs: ['10.0.0.1/32', '10.0.0.2/31'] });
  });
  it('handles a single address', () => {
    expect(rangeToCidrs('1.1.1.1', '1.1.1.1')).toEqual({ cidrs: ['1.1.1.1/32'] });
  });
  it('covers an aligned 8-address block as one /29', () => {
    expect(rangeToCidrs('10.0.0.8', '10.0.0.15')).toEqual({ cidrs: ['10.0.0.8/29'] });
  });
  it('splits an unaligned range across block boundaries', () => {
    // .4–.11 straddles the /30 boundary at .8 → two /30s, not one /29
    expect(rangeToCidrs('10.0.0.4', '10.0.0.11')).toEqual({ cidrs: ['10.0.0.4/30', '10.0.0.8/30'] });
  });
  it('errors on inverted or unparsable endpoints', () => {
    expect(rangeToCidrs('10.0.0.5', '10.0.0.4').error).toBeDefined();
    expect(rangeToCidrs('bad', '10.0.0.4').error).toBeDefined();
    expect(rangeToCidrs('10.0.0.4', 'nope').error).toBeDefined();
  });
});

describe('cidrToRange (IP-04 CIDR → range)', () => {
  it('expands a /24 to its full address range', () => {
    expect(cidrToRange('192.168.1.0/24')).toEqual({ start: 3232235776, end: 3232236031, prefix: 24 });
  });
  it('expands a /8', () => {
    const r = cidrToRange('10.0.0.0/8')!;
    expect(r.start).toBe(167772160);
    expect(r.end).toBe(184549375);
  });
  it('round-trips with rangeToCidrs for aligned blocks', () => {
    const r = cidrToRange('172.16.4.0/22')!;
    expect(rangeToCidrs(ipv4ToString(r.start), ipv4ToString(r.end))).toEqual({ cidrs: ['172.16.4.0/22'] });
  });
  it('rejects malformed CIDRs', () => {
    expect(cidrToRange('bad')).toBeNull();
    expect(cidrToRange('10.0.0.0')).toBeNull(); // no prefix
    expect(cidrToRange('10.0.0.0/33')).toBeNull();
    expect(cidrToRange('999.0.0.0/8')).toBeNull();
  });
});

describe('coveringCidr (IP-02 aggregate)', () => {
  it('aggregates two adjacent /24s into a /23', () => {
    expect(coveringCidr(['192.168.0.0/24', '192.168.1.0/24'])).toEqual({ cidr: '192.168.0.0/23', single: true });
  });
  it('falls back to 0.0.0.0/0 for unrelated blocks', () => {
    const c = coveringCidr(['10.0.0.0/8', '192.168.0.0/16'])!;
    expect(c.cidr).toBe('0.0.0.0/0');
  });
  it('returns a single CIDR for one input', () => {
    expect(coveringCidr(['192.168.5.0/24'])).toEqual({ cidr: '192.168.5.0/24', single: true });
  });
  it('rejects empty and malformed lists', () => {
    expect(coveringCidr([])).toBeNull();
    expect(coveringCidr(['bad'])).toBeNull();
  });
});

describe('IPv6 parsing and formatting (IP-03, IP-05)', () => {
  it('parses compressed and full forms to the same BigInt', () => {
    expect(parseIPv6('2001:db8::1')).toBe(parseIPv6('2001:db8:0:0:0:0:0:1'));
    expect(parseIPv6('2001:db8::1')).toBe(0x20010db8000000000000000000000001n);
    expect(parseIPv6('::')).toBe(0n);
    expect(parseIPv6('::1')).toBe(1n);
  });
  it('expands to the full 8-group form', () => {
    expect(expandIPv6('2001:db8::1')).toBe('2001:0db8:0000:0000:0000:0000:0000:0001');
    expect(expandIPv6('::')).toBe('0000:0000:0000:0000:0000:0000:0000:0000');
  });
  it('compresses per RFC 5952 (longest run, leftmost, never a single group)', () => {
    expect(compressIPv6('2001:db8:0:0:0:0:0:1')).toBe('2001:db8::1');
    expect(compressIPv6('2001:db8:0:0:0:0:1:0')).toBe('2001:db8::1:0'); // 4-run beats trailing 1
    expect(compressIPv6('1:2:3:4:5:6:7:0')).toBe('1:2:3:4:5:6:7:0'); // single zero stays
    expect(compressIPv6('0:0:1:2:3:4:5:6')).toBe('::1:2:3:4:5:6');
    expect(compressIPv6('::')).toBe('::');
  });
  it('round-trips parse → compress → parse', () => {
    for (const s of ['2001:db8::1', 'fe80::', '::1', '2001:41d0::cd30:b100']) {
      expect(parseIPv6(compressIPv6(s)!)).toBe(parseIPv6(s));
    }
  });
  it('rejects invalid forms', () => {
    expect(parseIPv6('')).toBeNull();
    expect(parseIPv6(':::1')).toBeNull(); // two ::
    expect(parseIPv6('1:2:3:4:5:6:7:8:9')).toBeNull(); // nine groups
    expect(parseIPv6('1:2:3:4:5:6:7')).toBeNull(); // seven groups, no ::
    expect(parseIPv6('::1.2.3.4')).toBeNull(); // embedded IPv4 unsupported
    expect(parseIPv6('12345::1')).toBeNull(); // over-long group
    expect(parseIPv6('g1::2')).toBeNull(); // bad hex
  });
  it('converts to and from 128-bit decimal', () => {
    expect(ipv6ToBigIntString('::1')).toBe('1');
    expect(bigIntStringToIPv6('1')).toBe('::1');
    expect(bigIntStringToIPv6('340282366920938463463374607431768211455')).toBe('ffff:ffff:ffff:ffff:ffff:ffff:ffff:ffff'); // 2^128 − 1
    expect(bigIntStringToIPv6('340282366920938463463374607431768211456')).toBeNull(); // 2^128 overflows
    expect(bigIntStringToIPv6('abc')).toBeNull();
  });
});

describe('ipv6SubnetInfo (IP-05 subnet ends)', () => {
  it('computes the /32 block around 2001:db8::', () => {
    const i = ipv6SubnetInfo('2001:db8::', 32)!;
    expect(i.network).toBe('2001:db8::');
    expect(i.first).toBe('2001:db8::');
    expect(i.last).toBe('2001:db8:ffff:ffff:ffff:ffff:ffff:ffff');
    expect(i.total).toBe((2n ** 96n).toString());
    expect(i.prefix).toBe(32);
  });
  it('computes the whole space at /0', () => {
    const i = ipv6SubnetInfo('::', 0)!;
    expect(i.network).toBe('::');
    expect(i.last).toBe('ffff:ffff:ffff:ffff:ffff:ffff:ffff:ffff');
    expect(i.total).toBe((2n ** 128n).toString());
  });
  it('handles a /64 inside 2001:db8', () => {
    const i = ipv6SubnetInfo('2001:db8:1:2:3:4:5:6', 64)!;
    expect(i.network).toBe('2001:db8:1:2::');
    expect(i.last).toBe('2001:db8:1:2:ffff:ffff:ffff:ffff');
    expect(i.total).toBe((2n ** 64n).toString());
  });
  it('rejects bad addresses and prefixes', () => {
    expect(ipv6SubnetInfo('bad', 64)).toBeNull();
    expect(ipv6SubnetInfo('2001:db8::', 129)).toBeNull();
    expect(ipv6SubnetInfo('2001:db8::', -1)).toBeNull();
  });
});

describe('ipv6ToBinary (IP-03 converter)', () => {
  it('renders 128 bits, big-endian, per group', () => {
    const b = ipv6ToBinary('2001:db8::1')!;
    expect(b).toHaveLength(128);
    expect(b.startsWith('0010000000000001')).toBe(true); // 0x2001
    expect(b.slice(16, 32)).toBe('0000110110111000'); // 0x0db8
    expect(b.endsWith('0000000000000001')).toBe(true); // 0x0001
    expect(ipv6ToBinary('::')).toBe('0'.repeat(128));
    expect(ipv6ToBinary('bad')).toBeNull();
  });
});