// MATH family: the general-math long tail from the calculator.net catalog.
// Everything runs locally: expression tools use a small shunting-yard parser
// written here (no eval), and the stats tools use plain number arrays.
import { num, numOr, type Spec, type Field, type Result } from '../spec';

/** Pretty number: integers stay integers, others up to 10 significant digits. */
const f = (x: number): string => {
  if (!Number.isFinite(x)) return '—';
  if (Number.isInteger(x) && Math.abs(x) < 1e15) return String(x);
  return x.toPrecision(10).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '');
};

const gcd = (a: number, b: number): number => {
  a = Math.abs(a); b = Math.abs(b);
  while (b) { [a, b] = [b, a % b]; }
  return a;
};

/** Comma/semicolon/newline list to finite numbers; null when any token is bad. */
const listNums = (s: string): number[] | null => {
  const parts = (s ?? '').split(/[,;\n]/).map((x) => x.trim()).filter((x) => x !== '');
  if (parts.length === 0) return null;
  const ns = parts.map((x) => Number(x));
  return ns.every((n) => Number.isFinite(n)) ? ns : null;
};

// ---- expression engine: tokenizer + shunting-yard + RPN eval ----
const FUNC_NAMES = ['sin', 'cos', 'tan', 'ln', 'log', 'sqrt', 'abs'];
const CONST_NAMES = ['pi', 'e'];
const BIN_PREC: Record<string, number> = { '+': 1, '-': 1, '*': 2, '/': 2, '%': 2, '^': 3 };
const RIGHT_ASSOC = new Set(['^']);

function applyFn(name: string, x: number): number {
  switch (name) {
    case 'sin': case 'cos': case 'tan': return Math[name](x);
    case 'ln': return Math.log(x);
    case 'log': return Math.log10(x);
    case 'sqrt': return Math.sqrt(x);
    case 'abs': return Math.abs(x);
    default: return NaN;
  }
}

/** Evaluate an expression with + - * / ^ % ( ), unary minus, and (sci) functions. */
function evalExpr(src: string, sci: boolean, deg: boolean): number | null {
  const s = (src ?? '').replace(/\s+/g, '').toLowerCase();
  if (s === '' || s.length > 500) return null;
  const allowed = new Set([...FUNC_NAMES, ...CONST_NAMES]);
  const toks: string[] = [];
  let i = 0;
  while (i < s.length) {
    const ch = s[i];
    if ((ch >= '0' && ch <= '9') || ch === '.') {
      let j = i;
      while (j < s.length && ((s[j] >= '0' && s[j] <= '9') || s[j] === '.')) j++;
      // allow scientific notation like 1e3 / 2.5e-4
      if (j < s.length && s[j] === 'e' && ((j + 1 < s.length && s[j + 1] >= '0' && s[j + 1] <= '9') || ((s[j + 1] === '-' || s[j + 1] === '+') && j + 2 < s.length && s[j + 2] >= '0' && s[j + 2] <= '9'))) {
        j++;
        if (s[j] === '-' || s[j] === '+') j++;
        while (j < s.length && s[j] >= '0' && s[j] <= '9') j++;
      }
      const n = Number(s.slice(i, j));
      if (!Number.isFinite(n)) return null;
      toks.push(String(n));
      i = j;
      continue;
    }
    if (ch >= 'a' && ch <= 'z') {
      let j = i;
      while (j < s.length && s[j] >= 'a' && s[j] <= 'z') j++;
      const name = s.slice(i, j);
      if (!sci || !allowed.has(name)) return null;
      toks.push(name);
      i = j;
      continue;
    }
    if ('+-*/^%()'.includes(ch)) {
      const prev = toks.length ? toks[toks.length - 1] : '';
      const expectOperand = toks.length === 0 || prev === '(' || '+-*/^%'.includes(prev) || prev === 'u-';
      if (ch === '-' && expectOperand) toks.push('u-');
      else toks.push(ch);
      i++;
      continue;
    }
    return null;
  }
  // shunting-yard to RPN
  const out: string[] = [];
  const stack: string[] = [];
  for (const t of toks) {
    if (/^[0-9]/.test(t) || t === 'pi' || t === 'e') { out.push(t === 'pi' ? String(Math.PI) : t === 'e' ? String(Math.E) : t); }
    else if (FUNC_NAMES.includes(t)) stack.push(t);
    else if (t === '(') stack.push(t);
    else if (t === ')') {
      while (stack.length && stack[stack.length - 1] !== '(') out.push(stack.pop()!);
      if (!stack.length) return null;
      stack.pop();
      if (stack.length && FUNC_NAMES.includes(stack[stack.length - 1])) out.push(stack.pop()!);
    } else if (t === 'u-') stack.push(t); // unary: never popped early
    else {
      const p = BIN_PREC[t];
      while (stack.length) {
        const top = stack[stack.length - 1];
        if (top === '(' || top === 'u-') break;
        const tp = BIN_PREC[top];
        if (tp === undefined) break;
        if (tp > p || (tp === p && !RIGHT_ASSOC.has(t))) out.push(stack.pop()!);
        else break;
      }
      stack.push(t);
    }
  }
  while (stack.length) {
    const top = stack.pop()!;
    if (top === '(') return null;
    out.push(top);
  }
  // RPN eval
  const st: number[] = [];
  for (const t of out) {
    if (FUNC_NAMES.includes(t)) {
      if (!st.length) return null;
      const x = sci && (t === 'sin' || t === 'cos' || t === 'tan') && deg ? (st.pop()! * Math.PI) / 180 : st.pop()!;
      const r = applyFn(t, x);
      if (!Number.isFinite(r)) return null;
      st.push(r);
      continue;
    }
    if (t === 'u-') {
      if (!st.length) return null;
      st.push(-st.pop()!);
      continue;
    }
    if (/^[0-9]/.test(t)) { st.push(Number(t)); continue; }
    if (st.length < 2) return null;
    const b = st.pop()!; const a = st.pop()!;
    let r: number;
    switch (t) {
      case '+': r = a + b; break;
      case '-': r = a - b; break;
      case '*': r = a * b; break;
      case '/': r = a / b; break;
      case '%': r = a % b; break;
      case '^': r = Math.pow(a, b); break;
      default: return null;
    }
    if (!Number.isFinite(r)) return null;
    st.push(r);
  }
  return st.length === 1 ? st[0] : null;
}

/** Normal CDF via the Abramowitz–Stegun 7.1.26 erf approximation. */
const erf = (x: number): number => {
  const sgn = x < 0 ? -1 : 1;
  const ax = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * ax);
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-ax * ax);
  return sgn * y;
};
const normCdf = (z: number): number => 0.5 * (1 + erf(z / Math.SQRT2));

const CONF_Z: Record<string, number> = { '90': 1.645, '95': 1.96, '99': 2.576 };

const DEGS = (rad: number): string => `${((rad * 180) / Math.PI).toFixed(2)}°`;

// shared field fragments
const CONF: Field = { id: 'conf', label: 'Confidence', type: 'select', def: '95', options: [['90', '90%'], ['95', '95%'], ['99', '99%']] };

export const SPECS: Spec[] = [
  {
    id: 'expression-basic', code: 'MATH-01', name: 'Basic expression calculator', family: 'math',
    job: 'Evaluate + - * / ^ % ( ) with a safe local parser.',
    fields: [{ id: 'expr', label: 'Expression', type: 'text', def: '(2 + 3) * 4 ^ 2 % 7' }],
    compute: (v) => {
      const r = evalExpr(v.expr ?? '', false, false);
      if (r === null) return { rows: [], err: 'Expression is not a valid + - * / ^ % ( ) formula.' };
      return { rows: [{ k: 'Result', v: f(r), cls: 'hl' }] };
    },
  },
  {
    id: 'expression-scientific', code: 'MATH-02', name: 'Scientific expression calculator', family: 'math',
    job: 'The basic parser plus sin cos tan ln log sqrt abs pi e.',
    fields: [
      { id: 'expr', label: 'Expression', type: 'text', def: 'sin(pi / 2) + sqrt(16) * log(100)' },
      { id: 'ang', label: 'Trig angles', type: 'select', def: 'rad', options: [['rad', 'Radians'], ['deg', 'Degrees']] },
    ],
    compute: (v) => {
      const r = evalExpr(v.expr ?? '', true, v.ang === 'deg');
      if (r === null) return { rows: [], err: 'Expression is not valid — check functions, constants, and parentheses.' };
      return { rows: [{ k: 'Result', v: f(r), cls: 'hl' }, { k: 'Angle mode', v: v.ang === 'deg' ? 'degrees' : 'radians' }] };
    },
  },
  {
    id: 'fraction', code: 'MATH-03', name: 'Fraction calculator', family: 'math',
    job: 'Add, subtract, multiply, divide two fractions exactly and reduced.',
    fields: [
      { id: 'a', label: 'Numerator a', def: 1 }, { id: 'b', label: 'Denominator b', def: 3 },
      { id: 'op', label: 'Operation', type: 'select', def: 'add', options: [['add', 'Add'], ['sub', 'Subtract'], ['mul', 'Multiply'], ['div', 'Divide']] },
      { id: 'c', label: 'Numerator c', def: 1 }, { id: 'd', label: 'Denominator d', def: 4 },
    ],
    compute: (v) => {
      const a = num(v, 'a'); const b = num(v, 'b'); const c = num(v, 'c'); const d = num(v, 'd');
      if (![a, b, c, d].every(Number.isFinite)) return { rows: [], err: 'All fraction fields must be numbers.' };
      if (b === 0) return { rows: [], err: 'Denominator b cannot be zero.' };
      if (d === 0) return { rows: [], err: 'Denominator d cannot be zero.' };
      let n: number; let m: number;
      switch (v.op) {
        case 'add': n = a * d + c * b; m = b * d; break;
        case 'sub': n = a * d - c * b; m = b * d; break;
        case 'mul': n = a * c; m = b * d; break;
        case 'div':
          if (c === 0) return { rows: [], err: 'Cannot divide by the fraction c/d = 0.' };
          n = a * d; m = b * c; break;
        default: return { rows: [], err: 'Unknown operation.' };
      }
      const g = gcd(n, m) || 1;
      n /= g; m /= g;
      if (m < 0) { n = -n; m = -m; }
      return {
        rows: [
          { k: 'Exact result', v: `${n}/${m}`, cls: 'hl' },
          { k: 'Decimal', v: f(n / m) },
        ],
      };
    },
  },
  {
    id: 'triangle', code: 'MATH-04', name: 'Triangle calculator', family: 'math',
    job: 'Three sides to perimeter, Heron area, and all three angles.',
    fields: [{ id: 'a', label: 'Side a', def: 3 }, { id: 'b', label: 'Side b', def: 4 }, { id: 'c', label: 'Side c', def: 5 }],
    compute: (v) => {
      const a = num(v, 'a'); const b = num(v, 'b'); const c = num(v, 'c');
      if (![a, b, c].every(Number.isFinite) || a <= 0 || b <= 0 || c <= 0) return { rows: [], err: 'All three sides must be positive numbers.' };
      if (a + b <= c || a + c <= b || b + c <= a) return { rows: [], err: `Sides ${a}, ${b}, ${c} fail the triangle inequality.` };
      const s = (a + b + c) / 2;
      const area = Math.sqrt(s * (s - a) * (s - b) * (s - c));
      const A = Math.acos((b * b + c * c - a * a) / (2 * b * c));
      const B = Math.acos((a * a + c * c - b * b) / (2 * a * c));
      const C = Math.PI - A - B;
      return {
        rows: [
          { k: 'Perimeter', v: f(a + b + c) },
          { k: 'Area (Heron)', v: f(area), cls: 'hl' },
          { k: 'Angle A (opposite a)', v: DEGS(A) },
          { k: 'Angle B (opposite b)', v: DEGS(B) },
          { k: 'Angle C (opposite c)', v: DEGS(C) },
        ],
      };
    },
  },
  {
    id: 'volume', code: 'MATH-05', name: 'Volume calculator', family: 'math',
    job: 'Shape and dimensions to volume and surface area.',
    fields: [
      { id: 'shape', label: 'Shape', type: 'select', def: 'prism', options: [['prism', 'Rectangular prism'], ['cyl', 'Cylinder'], ['sphere', 'Sphere'], ['cone', 'Cone'], ['pyramid', 'Pyramid']] },
      { id: 'l', label: 'Length', def: 4, showIf: ['shape', 'prism'] }, { id: 'w', label: 'Width', def: 3, showIf: ['shape', 'prism'] }, { id: 'h', label: 'Height', def: 5, showIf: ['shape', 'prism'] },
      { id: 'h', label: 'Height', def: 10, showIf: ['shape', 'cyl'] },
      { id: 'r', label: 'Radius', def: 3, showIf: ['shape', 'cyl'] },
      { id: 'r', label: 'Radius', def: 3, showIf: ['shape', 'sphere'] },
      { id: 'r', label: 'Radius', def: 3, showIf: ['shape', 'cone'] },
      { id: 'h', label: 'Height', def: 8, showIf: ['shape', 'cone'] },
      { id: 'l', label: 'Base length', def: 6, showIf: ['shape', 'pyramid'] }, { id: 'w', label: 'Base width', def: 4, showIf: ['shape', 'pyramid'] }, { id: 'h', label: 'Height', def: 9, showIf: ['shape', 'pyramid'] },
    ],
    compute: (v) => {
      const shape = v.shape ?? 'prism';
      let vol = NaN; let surf: string | null = null;
      if (shape === 'prism') {
        const l = num(v, 'l'); const w = num(v, 'w'); const h = num(v, 'h');
        if (![l, w, h].every((x) => Number.isFinite(x) && x > 0)) return { rows: [], err: 'Length, width, and height must be positive.' };
        vol = l * w * h; surf = f(2 * (l * w + l * h + w * h));
      } else if (shape === 'cyl') {
        const r = num(v, 'r'); const h = num(v, 'h');
        if (!(Number.isFinite(r) && r > 0 && Number.isFinite(h) && h > 0)) return { rows: [], err: 'Radius and height must be positive.' };
        vol = Math.PI * r * r * h; surf = f(2 * Math.PI * r * (r + h));
      } else if (shape === 'sphere') {
        const r = num(v, 'r');
        if (!(Number.isFinite(r) && r > 0)) return { rows: [], err: 'Radius must be positive.' };
        vol = (4 / 3) * Math.PI * r ** 3; surf = f(4 * Math.PI * r * r);
      } else if (shape === 'cone') {
        const r = num(v, 'r'); const h = num(v, 'h');
        if (!(Number.isFinite(r) && r > 0 && Number.isFinite(h) && h > 0)) return { rows: [], err: 'Radius and height must be positive.' };
        vol = (1 / 3) * Math.PI * r * r * h; surf = f(Math.PI * r * (r + Math.sqrt(r * r + h * h)));
      } else {
        const l = num(v, 'l'); const w = num(v, 'w'); const h = num(v, 'h');
        if (![l, w, h].every((x) => Number.isFinite(x) && x > 0)) return { rows: [], err: 'Base length, base width, and height must be positive.' };
        vol = (l * w * h) / 3;
      }
      const rows: Result['rows'] = [{ k: 'Volume', v: f(vol), cls: 'hl' }];
      if (surf !== null) rows.push({ k: 'Surface area', v: surf });
      else rows.push({ k: 'Surface area', v: '— (rectangular pyramid needs slant height)' });
      return { rows };
    },
  },
  {
    id: 'std-dev', code: 'MATH-06', name: 'Standard deviation calculator', family: 'math',
    job: 'A data list to mean, sample SD, and population SD.',
    fields: [{ id: 'data', label: 'Values, comma separated', type: 'text', def: '12, 5, 8, 20, 15' }],
    compute: (v) => {
      const xs = listNums(v.data ?? '');
      if (!xs || xs.length < 2) return { rows: [], err: 'Standard deviation needs at least two numeric values.' };
      const mean = xs.reduce((s, x) => s + x, 0) / xs.length;
      const ss = xs.reduce((s, x) => s + (x - mean) ** 2, 0);
      return {
        rows: [
          { k: 'Mean', v: f(mean) },
          { k: 'Sample standard deviation', v: f(Math.sqrt(ss / (xs.length - 1))), cls: 'hl' },
          { k: 'Population standard deviation', v: f(Math.sqrt(ss / xs.length)), cls: 'hl' },
        ],
      };
    },
  },
  {
    id: 'sequence', code: 'MATH-07', name: 'Sequence calculator', family: 'math',
    job: 'A number list to arithmetic or geometric detection and the next value.',
    fields: [{ id: 'data', label: 'Sequence, comma separated', type: 'text', def: '2, 5, 8, 11' }],
    compute: (v) => {
      const xs = listNums(v.data ?? '');
      if (!xs || xs.length < 2) return { rows: [], err: 'Give at least two sequence values.' };
      const diffs = xs.slice(1).map((x, i) => x - xs[i]);
      const arith = diffs.every((d) => d === diffs[0]);
      const ratios = xs.slice(1).map((x, i) => (xs[i] !== 0 ? x / xs[i] : NaN));
      const geom = ratios.every((r) => r === ratios[0] && Number.isFinite(r));
      if (arith) {
        const next = xs[xs.length - 1] + diffs[0];
        return { rows: [{ k: 'Type', v: 'Arithmetic' }, { k: 'Common difference', v: f(diffs[0]) }, { k: 'Next value', v: f(next), cls: 'hl' }] };
      }
      if (geom) {
        const next = xs[xs.length - 1] * ratios[0];
        return { rows: [{ k: 'Type', v: 'Geometric' }, { k: 'Common ratio', v: f(ratios[0]) }, { k: 'Next value', v: f(next), cls: 'hl' }] };
      }
      return { rows: [], err: 'The sequence is neither arithmetic nor geometric.' };
    },
  },
  {
    id: 'percent-error', code: 'MATH-08', name: 'Percent error calculator', family: 'math',
    job: 'Measured vs actual values to percent error.',
    fields: [{ id: 'meas', label: 'Measured value', def: 98 }, { id: 'act', label: 'Actual value', def: 100 }],
    compute: (v) => {
      const m = num(v, 'meas'); const a = num(v, 'act');
      if (!Number.isFinite(m) || !Number.isFinite(a)) return { rows: [], err: 'Measured and actual must be numbers.' };
      if (a === 0) return { rows: [], err: 'Actual value cannot be zero.' };
      return { rows: [{ k: 'Percent error', v: `${(Math.abs(m - a) / Math.abs(a) * 100).toFixed(4)}%`, cls: 'hl' }, { k: 'Absolute error', v: f(Math.abs(m - a)) }] };
    },
  },
  {
    id: 'exponent', code: 'MATH-09', name: 'Exponent calculator', family: 'math',
    job: 'Base raised to a power, fractional exponents included.',
    fields: [{ id: 'base', label: 'Base', def: 2 }, { id: 'pow', label: 'Power', def: 10 }],
    compute: (v) => {
      const b = num(v, 'base'); const p = num(v, 'pow');
      if (!Number.isFinite(b) || !Number.isFinite(p)) return { rows: [], err: 'Base and power must be numbers.' };
      if (b < 0 && !Number.isInteger(p)) return { rows: [], err: `Negative base ${f(b)} with a fractional power has no real result.` };
      const r = Math.pow(b, p);
      if (!Number.isFinite(r)) return { rows: [], err: `Base ${f(b)} to power ${f(p)} overflows.` };
      return { rows: [{ k: `${f(b)} ^ ${f(p)}`, v: f(r), cls: 'hl' }] };
    },
  },
  {
    id: 'binary', code: 'MATH-10', name: 'Binary calculator', family: 'math',
    job: 'Binary to decimal or decimal to binary, with 8-bit two’s complement.',
    fields: [
      { id: 'mode', label: 'Direction', type: 'select', def: 'b2d', options: [['b2d', 'Binary → decimal'], ['d2b', 'Decimal → binary']] },
      { id: 'x', label: 'Value', type: 'text', def: '10110' },
    ],
    compute: (v) => {
      const raw = (v.x ?? '').trim();
      if (v.mode === 'b2d') {
        if (!/^[01]+$/.test(raw)) return { rows: [], err: `Binary input “${raw}” must contain only 0s and 1s.` };
        const n = parseInt(raw, 2);
        const tc = ((n % 256) + 256) % 256;
        return {
          rows: [
            { k: 'Decimal', v: String(n), cls: 'hl' },
            { k: '8-bit two’s complement', v: tc.toString(2).padStart(8, '0'), cls: n < -128 || n > 127 ? 'err' : '' },
          ],
          note: n < -128 || n > 127 ? 'Value is outside the 8-bit two’s complement range −128…127.' : undefined,
        };
      }
      const n = Number(raw);
      if (!Number.isInteger(n)) return { rows: [], err: `Decimal input “${raw}” must be an integer.` };
      const bits = (n >>> 0).toString(2);
      const tc = ((n % 256) + 256) % 256;
      return {
        rows: [
          { k: 'Binary', v: bits, cls: 'hl' },
          { k: '8-bit two’s complement', v: tc.toString(2).padStart(8, '0'), cls: n < -128 || n > 127 ? 'err' : '' },
        ],
        note: n < -128 || n > 127 ? 'Value is outside the 8-bit two’s complement range −128…127.' : undefined,
      };
    },
  },
  {
    id: 'hex', code: 'MATH-11', name: 'Hex calculator', family: 'math',
    job: 'Hex to decimal or decimal to hex, with the 8-bit value row.',
    fields: [
      { id: 'mode', label: 'Direction', type: 'select', def: 'h2d', options: [['h2d', 'Hex → decimal'], ['d2h', 'Decimal → hex']] },
      { id: 'x', label: 'Value', type: 'text', def: 'FF' },
    ],
    compute: (v) => {
      const raw = (v.x ?? '').trim();
      if (v.mode === 'h2d') {
        if (!/^[0-9a-fA-F]+$/.test(raw)) return { rows: [], err: `Hex input “${raw}” must contain only 0-9, a-f.` };
        const n = parseInt(raw, 16);
        return { rows: [{ k: 'Decimal', v: String(n), cls: 'hl' }, { k: '8-bit value', v: (((n % 256) + 256) % 256).toString(16).toUpperCase().padStart(2, '0') }] };
      }
      const n = Number(raw);
      if (!Number.isInteger(n)) return { rows: [], err: `Decimal input “${raw}” must be an integer.` };
      return { rows: [{ k: 'Hexadecimal', v: (n >>> 0).toString(16).toUpperCase(), cls: 'hl' }, { k: '8-bit value', v: (((n % 256) + 256) % 256).toString(16).toUpperCase().padStart(2, '0') }] };
    },
  },
  {
    id: 'half-life', code: 'MATH-12', name: 'Half-life calculator', family: 'math',
    job: 'Starting amount, half-life, and elapsed time to what remains.',
    fields: [{ id: 'n0', label: 'Starting amount N₀', def: 100 }, { id: 't', label: 'Half-life', def: 5730 }, { id: 'e', label: 'Elapsed time', def: 1000 }],
    compute: (v) => {
      const n0 = num(v, 'n0'); const t = num(v, 't'); const e = num(v, 'e');
      if (!Number.isFinite(n0) || n0 < 0) return { rows: [], err: 'Starting amount must be non-negative.' };
      if (!Number.isFinite(t) || t <= 0) return { rows: [], err: 'Half-life must be positive.' };
      if (!Number.isFinite(e) || e < 0) return { rows: [], err: 'Elapsed time must be non-negative.' };
      const frac = Math.pow(0.5, e / t);
      return {
        rows: [
          { k: 'Fraction remaining', v: `${(frac * 100).toFixed(4)}%`, cls: 'hl' },
          { k: 'Amount remaining', v: f(n0 * frac), cls: 'hl' },
          { k: 'Half-lives elapsed', v: f(e / t) },
        ],
      };
    },
  },
  {
    id: 'quadratic', code: 'MATH-13', name: 'Quadratic equation solver', family: 'math',
    job: 'a, b, c to the discriminant and real or complex roots.',
    fields: [{ id: 'a', label: 'a', def: 1 }, { id: 'b', label: 'b', def: -3 }, { id: 'c', label: 'c', def: -10 }],
    compute: (v) => {
      const a = num(v, 'a'); const b = num(v, 'b'); const c = num(v, 'c');
      if (!Number.isFinite(a) || !Number.isFinite(b) || !Number.isFinite(c)) return { rows: [], err: 'a, b, and c must be numbers.' };
      if (a === 0) return { rows: [], err: 'a cannot be zero — that is not a quadratic.' };
      const d = b * b - 4 * a * c;
      const rows: Result['rows'] = [{ k: 'Discriminant', v: f(d), cls: d >= 0 ? '' : 'err' }];
      if (d > 0) {
        const r1 = (-b + Math.sqrt(d)) / (2 * a);
        const r2 = (-b - Math.sqrt(d)) / (2 * a);
        rows.push({ k: 'Root 1', v: f(r1), cls: 'hl' }, { k: 'Root 2', v: f(r2), cls: 'hl' });
      } else if (d === 0) {
        rows.push({ k: 'Root (double)', v: f(-b / (2 * a)), cls: 'hl' });
      } else {
        const re = -b / (2 * a); const im = Math.sqrt(-d) / (2 * Math.abs(a));
        rows.push({ k: 'Root 1', v: `${f(re)} + ${f(im)}i`, cls: 'hl' }, { k: 'Root 2', v: `${f(re)} − ${f(im)}i`, cls: 'hl' });
      }
      return { rows };
    },
  },
  {
    id: 'slope', code: 'MATH-14', name: 'Slope-intercept calculator', family: 'math',
    job: 'Two points to slope, y-intercept, and the line equation.',
    fields: [{ id: 'x1', label: 'x₁', def: 1 }, { id: 'y1', label: 'y₁', def: 2 }, { id: 'x2', label: 'x₂', def: 3 }, { id: 'y2', label: 'y₂', def: 6 }],
    compute: (v) => {
      const x1 = num(v, 'x1'); const y1 = num(v, 'y1'); const x2 = num(v, 'x2'); const y2 = num(v, 'y2');
      if (![x1, y1, x2, y2].every(Number.isFinite)) return { rows: [], err: 'Both points must be numbers.' };
      if (x1 === x2) return { rows: [], err: 'A vertical line (x₁ = x₂) has an undefined slope.' };
      const m = (y2 - y1) / (x2 - x1);
      const b = y1 - m * x1;
      const sign = b < 0 ? '−' : '+';
      return {
        rows: [
          { k: 'Slope', v: f(m), cls: 'hl' },
          { k: 'y-intercept', v: f(b) },
          { k: 'Equation', v: `y = ${f(m)}x ${sign} ${f(Math.abs(b))}`, cls: 'hl' },
        ],
      };
    },
  },
  {
    id: 'log', code: 'MATH-15', name: 'Logarithm calculator', family: 'math',
    job: 'A number to its log at any base, plus ln and log10.',
    fields: [{ id: 'x', label: 'x', def: 100 }, { id: 'base', label: 'Base', def: 10 }],
    compute: (v) => {
      const x = num(v, 'x'); const b = num(v, 'base');
      if (!Number.isFinite(x) || x <= 0) return { rows: [], err: 'x must be a positive number.' };
      if (!Number.isFinite(b) || b <= 0 || b === 1) return { rows: [], err: 'Base must be positive and not 1.' };
      return {
        rows: [
          { k: `log_${f(b)}(x)`, v: f(Math.log(x) / Math.log(b)), cls: 'hl' },
          { k: 'ln(x)', v: f(Math.log(x)) },
          { k: 'log₁₀(x)', v: f(Math.log10(x)) },
        ],
      };
    },
  },
  {
    id: 'area', code: 'MATH-16', name: 'Area calculator', family: 'math',
    job: 'Shape and dimensions to area for six common shapes.',
    fields: [
      { id: 'shape', label: 'Shape', type: 'select', def: 'rect', options: [['rect', 'Rectangle'], ['tri', 'Triangle'], ['circ', 'Circle'], ['ell', 'Ellipse'], ['trap', 'Trapezoid'], ['para', 'Parallelogram']] },
      { id: 'w', label: 'Width / base', def: 5 }, { id: 'h', label: 'Height', def: 3 },
      { id: 'r', label: 'Radius', def: 4, showIf: ['shape', 'circ'] },
      { id: 'a', label: 'Semi-major axis a', def: 5, showIf: ['shape', 'ell'] }, { id: 'b', label: 'Semi-minor axis b', def: 3, showIf: ['shape', 'ell'] },
      { id: 'c', label: 'Top side c', def: 3, showIf: ['shape', 'trap'] },
    ],
    compute: (v) => {
      const shape = v.shape ?? 'rect';
      const w = num(v, 'w'); const h = num(v, 'h');
      const pos = (x: number) => Number.isFinite(x) && x > 0;
      if (shape === 'rect' || shape === 'para') {
        if (!pos(w) || !pos(h)) return { rows: [], err: 'Width and height must be positive.' };
        return { rows: [{ k: 'Area', v: f(w * h), cls: 'hl' }] };
      }
      if (shape === 'tri') {
        if (!pos(w) || !pos(h)) return { rows: [], err: 'Base and height must be positive.' };
        return { rows: [{ k: 'Area', v: f((w * h) / 2), cls: 'hl' }] };
      }
      if (shape === 'circ') {
        const r = num(v, 'r');
        if (!pos(r)) return { rows: [], err: 'Radius must be positive.' };
        return { rows: [{ k: 'Area', v: f(Math.PI * r * r), cls: 'hl' }] };
      }
      if (shape === 'ell') {
        const a = num(v, 'a'); const b = num(v, 'b');
        if (!pos(a) || !pos(b)) return { rows: [], err: 'Both semi-axes must be positive.' };
        return { rows: [{ k: 'Area', v: f(Math.PI * a * b), cls: 'hl' }] };
      }
      const c = num(v, 'c');
      if (!pos(w) || !pos(h) || !pos(c)) return { rows: [], err: 'Both parallel sides and the height must be positive.' };
      return { rows: [{ k: 'Area', v: f(((w + c) * h) / 2), cls: 'hl' }] };
    },
  },
  {
    id: 'sample-size', code: 'MATH-17', name: 'Sample size calculator', family: 'math',
    job: 'Confidence, margin of error, and sigma to the needed n.',
    fields: [CONF, { id: 'e', label: 'Margin of error E', def: 3 }, { id: 'sigma', label: 'Standard deviation σ', def: 15 }],
    compute: (v) => {
      const z = CONF_Z[v.conf ?? '95'] ?? 1.96;
      const e = num(v, 'e'); const s = num(v, 'sigma');
      if (!Number.isFinite(e) || e <= 0) return { rows: [], err: 'Margin of error must be positive.' };
      if (!Number.isFinite(s) || s <= 0) return { rows: [], err: 'Sigma must be positive.' };
      const n = Math.ceil((z * s / e) ** 2);
      return { rows: [{ k: 'Sample size n', v: String(n), cls: 'hl' }, { k: 'z used', v: String(z) }] };
    },
  },
  {
    id: 'probability', code: 'MATH-18', name: 'Probability calculator', family: 'math',
    job: 'Per-trial probability and trial count to at-least-one probability.',
    fields: [{ id: 'p', label: 'Probability per trial p', def: 0.1 }, { id: 'n', label: 'Number of trials n', def: 5 }],
    compute: (v) => {
      const p = num(v, 'p'); const n = num(v, 'n');
      if (!Number.isFinite(p) || p < 0 || p > 1) return { rows: [], err: 'p must be between 0 and 1.' };
      if (!Number.isInteger(n) || n < 1) return { rows: [], err: 'n must be a positive whole number.' };
      return { rows: [{ k: 'P(at least one)', v: `${((1 - Math.pow(1 - p, n)) * 100).toFixed(4)}%`, cls: 'hl' }, { k: 'Formula', v: `1 − (1 − ${f(p)})^${f(n)}` }] };
    },
  },
  {
    id: 'statistics', code: 'MATH-19', name: 'Statistics calculator', family: 'math',
    job: 'A data list to count, sum, mean, median, mode, min, max, range.',
    fields: [{ id: 'data', label: 'Values, comma separated', type: 'text', def: '4, 8, 15, 16, 23, 42' }],
    compute: (v) => {
      const xs = listNums(v.data ?? '');
      if (!xs || xs.length === 0) return { rows: [], err: 'Enter at least one numeric value.' };
      const sorted = [...xs].sort((p, q) => p - q);
      const mean = xs.reduce((s, x) => s + x, 0) / xs.length;
      const mid = Math.floor(sorted.length / 2);
      const median = sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
      const counts = new Map<number, number>();
      for (const x of xs) counts.set(x, (counts.get(x) ?? 0) + 1);
      let mode = NaN; let best = 0;
      for (const [x, c] of counts) if (c > best) { best = c; mode = x; }
      if (best < 2) mode = NaN;
      return {
        rows: [
          { k: 'Count', v: String(xs.length) },
          { k: 'Sum', v: f(xs.reduce((s, x) => s + x, 0)) },
          { k: 'Mean', v: f(mean) },
          { k: 'Median', v: f(median) },
          { k: 'Mode', v: Number.isNaN(mode) ? 'none' : f(mode) },
          { k: 'Min', v: f(sorted[0]) },
          { k: 'Max', v: f(sorted[sorted.length - 1]) },
          { k: 'Range', v: f(sorted[sorted.length - 1] - sorted[0]) },
        ],
      };
    },
  },
  {
    id: 'summary-stats', code: 'MATH-20', name: 'Summary statistics', family: 'math',
    job: 'The short version: mean, median, mode, range only.',
    fields: [{ id: 'data', label: 'Values, comma separated', type: 'text', def: '4, 8, 15, 16, 23, 42' }],
    compute: (v) => {
      const xs = listNums(v.data ?? '');
      if (!xs || xs.length === 0) return { rows: [], err: 'Enter at least one numeric value.' };
      const sorted = [...xs].sort((p, q) => p - q);
      const mean = xs.reduce((s, x) => s + x, 0) / xs.length;
      const mid = Math.floor(sorted.length / 2);
      const median = sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
      const counts = new Map<number, number>();
      for (const x of xs) counts.set(x, (counts.get(x) ?? 0) + 1);
      let mode = NaN; let best = 0;
      for (const [x, c] of counts) if (c > best) { best = c; mode = x; }
      return {
        rows: [
          { k: 'Mean', v: f(mean) },
          { k: 'Median', v: f(median) },
          { k: 'Mode', v: best < 2 ? 'none' : f(mode) },
          { k: 'Range', v: f(sorted[sorted.length - 1] - sorted[0]) },
        ],
      };
    },
  },
  {
    id: 'perm-comb', code: 'MATH-21', name: 'Permutations & combinations', family: 'math',
    job: 'n and r to nPr and nCr.',
    fields: [{ id: 'n', label: 'n', def: 10 }, { id: 'r', label: 'r', def: 3 }],
    compute: (v) => {
      const n = num(v, 'n'); const r = num(v, 'r');
      if (!Number.isInteger(n) || n < 0) return { rows: [], err: 'n must be a non-negative whole number.' };
      if (!Number.isInteger(r) || r < 0) return { rows: [], err: 'r must be a non-negative whole number.' };
      if (n > 300) return { rows: [], err: 'n must be 300 or less.' };
      const nPr = r > n ? 0 : Array.from({ length: r }, (_, i) => n - i).reduce((s, x) => s * x, 1);
      const nCr = r > n ? 0 : Array.from({ length: r }, (_, i) => (n - i) / (i + 1)).reduce((s, x) => s * x, 1);
      return { rows: [{ k: `nPr = ${n}P${r}`, v: f(nPr), cls: 'hl' }, { k: `nCr = ${n}C${r}`, v: f(Math.round(nCr)), cls: 'hl' }] };
    },
  },
  {
    id: 'z-score', code: 'MATH-22', name: 'Z-score calculator', family: 'math',
    job: 'A value, mean, and sigma to the z-score and percentile.',
    fields: [{ id: 'x', label: 'Value x', def: 75 }, { id: 'mean', label: 'Mean', def: 70 }, { id: 'sigma', label: 'Standard deviation σ', def: 5 }],
    compute: (v) => {
      const x = num(v, 'x'); const mu = num(v, 'mean'); const s = num(v, 'sigma');
      if (!Number.isFinite(x) || !Number.isFinite(mu)) return { rows: [], err: 'x and mean must be numbers.' };
      if (!Number.isFinite(s) || s <= 0) return { rows: [], err: 'Sigma must be positive.' };
      const z = (x - mu) / s;
      return { rows: [{ k: 'z-score', v: f(z), cls: 'hl' }, { k: 'Percentile', v: `${(normCdf(z) * 100).toFixed(2)}%` }] };
    },
  },
  {
    id: 'confidence-interval', code: 'MATH-23', name: 'Confidence interval calculator', family: 'math',
    job: 'Sample mean, sigma, and n to the CI bounds.',
    fields: [CONF, { id: 'mean', label: 'Sample mean', def: 50 }, { id: 'sigma', label: 'Sigma (population SD)', def: 8 }, { id: 'n', label: 'Sample size n', def: 30 }],
    compute: (v) => {
      const z = CONF_Z[v.conf ?? '95'] ?? 1.96;
      const mu = num(v, 'mean'); const s = num(v, 'sigma'); const n = num(v, 'n');
      if (!Number.isFinite(mu)) return { rows: [], err: 'Sample mean must be a number.' };
      if (!Number.isFinite(s) || s <= 0) return { rows: [], err: 'Sigma must be positive.' };
      if (!Number.isFinite(n) || n < 1) return { rows: [], err: 'Sample size must be positive.' };
      const m = z * s / Math.sqrt(n);
      return {
        rows: [
          { k: `z for ${v.conf ?? '95'}%`, v: String(z) },
          { k: 'Margin of error', v: f(m) },
          { k: `CI (${v.conf ?? '95'}%)`, v: `${f(mu - m)} to ${f(mu + m)}`, cls: 'hl' },
        ],
      };
    },
  },
  {
    id: 'ratio', code: 'MATH-24', name: 'Ratio calculator', family: 'math',
    job: 'a:b:c simplified to integers and scaled to a target total.',
    fields: [{ id: 'a', label: 'a', def: 2 }, { id: 'b', label: 'b', def: 3 }, { id: 'c', label: 'c', def: 5 }, { id: 'total', label: 'Target total', def: 100 }],
    compute: (v) => {
      const a = num(v, 'a'); const b = num(v, 'b'); const c = num(v, 'c'); const t = num(v, 'total');
      if (![a, b, c].every((x) => Number.isFinite(x) && x > 0)) return { rows: [], err: 'All ratio parts must be positive.' };
      const g = gcd(gcd(a, b), c) || 1;
      const sa = a / g; const sb = b / g; const sc = c / g;
      const rows: Result['rows'] = [{ k: 'Simplified ratio', v: `${f(sa)}:${f(sb)}:${f(sc)}`, cls: 'hl' }];
      if (Number.isInteger(t) && t > 0) {
        const sum = sa + sb + sc;
        const scale = t / sum;
        rows.push({ k: `Scaled to total ${f(t)}`, v: `${f(sa * scale)} : ${f(sb * scale)} : ${f(sc * scale)}`, cls: 'hl' });
      } else {
        rows.push({ k: 'Scaled to total', v: Number.isFinite(t) ? 'target total must be a positive integer' : 'enter a target total' });
      }
      return { rows };
    },
  },
  {
    id: 'distance', code: 'MATH-25', name: 'Distance calculator', family: 'math',
    job: 'Two points to the Euclidean distance between them.',
    fields: [{ id: 'x1', label: 'x₁', def: 0 }, { id: 'y1', label: 'y₁', def: 0 }, { id: 'x2', label: 'x₂', def: 3 }, { id: 'y2', label: 'y₂', def: 4 }],
    compute: (v) => {
      const x1 = num(v, 'x1'); const y1 = num(v, 'y1'); const x2 = num(v, 'x2'); const y2 = num(v, 'y2');
      if (![x1, y1, x2, y2].every(Number.isFinite)) return { rows: [], err: 'Both points must be numbers.' };
      return { rows: [{ k: 'Distance', v: f(Math.hypot(x2 - x1, y2 - y1)), cls: 'hl' }] };
    },
  },
  {
    id: 'circle', code: 'MATH-26', name: 'Circle calculator', family: 'math',
    job: 'Radius to diameter, circumference, and area.',
    fields: [{ id: 'r', label: 'Radius', def: 5 }],
    compute: (v) => {
      const r = num(v, 'r');
      if (!Number.isFinite(r) || r <= 0) return { rows: [], err: 'Radius must be positive.' };
      return {
        rows: [
          { k: 'Diameter', v: f(2 * r) },
          { k: 'Circumference', v: f(2 * Math.PI * r), cls: 'hl' },
          { k: 'Area', v: f(Math.PI * r * r), cls: 'hl' },
        ],
      };
    },
  },
  {
    id: 'surface-area', code: 'MATH-27', name: 'Surface area calculator', family: 'math',
    job: 'Box, cylinder, or sphere dimensions to surface area.',
    fields: [
      { id: 'shape', label: 'Shape', type: 'select', def: 'box', options: [['box', 'Box'], ['cyl', 'Cylinder'], ['sphere', 'Sphere']] },
      { id: 'l', label: 'Length', def: 4, showIf: ['shape', 'box'] }, { id: 'w', label: 'Width', def: 3, showIf: ['shape', 'box'] }, { id: 'h', label: 'Height', def: 5, showIf: ['shape', 'box'] },
      { id: 'r', label: 'Radius', def: 3, showIf: ['shape', 'cyl'] },
      { id: 'h', label: 'Height', def: 8, showIf: ['shape', 'cyl'] },
      { id: 'r', label: 'Radius', def: 3, showIf: ['shape', 'sphere'] },
    ],
    compute: (v) => {
      const shape = v.shape ?? 'box';
      if (shape === 'sphere') {
        const r = num(v, 'r');
        if (!Number.isFinite(r) || r <= 0) return { rows: [], err: 'Radius must be positive.' };
        return { rows: [{ k: 'Surface area', v: f(4 * Math.PI * r * r), cls: 'hl' }] };
      }
      if (shape === 'cyl') {
        const r = num(v, 'r'); const h = num(v, 'h');
        if (!Number.isFinite(r) || r <= 0 || !Number.isFinite(h) || h <= 0) return { rows: [], err: 'Radius and height must be positive.' };
        return { rows: [{ k: 'Surface area', v: f(2 * Math.PI * r * (r + h)), cls: 'hl' }] };
      }
      const l = num(v, 'l'); const w = num(v, 'w'); const h = num(v, 'h');
      if (![l, w, h].every((x) => Number.isFinite(x) && x > 0)) return { rows: [], err: 'Length, width, and height must be positive.' };
      return { rows: [{ k: 'Surface area', v: f(2 * (l * w + l * h + w * h)), cls: 'hl' }] };
    },
  },
  {
    id: 'pythagorean', code: 'MATH-28', name: 'Pythagorean theorem calculator', family: 'math',
    job: 'Two known sides of a right triangle to the missing one.',
    fields: [
      { id: 'mode', label: 'Find', type: 'select', def: 'hyp', options: [['hyp', 'Hypotenuse'], ['leg', 'A leg']] },
      { id: 'a', label: 'Leg a', def: 3, showIf: ['mode', 'hyp'] }, { id: 'b', label: 'Leg b', def: 4, showIf: ['mode', 'hyp'] },
      { id: 'a', label: 'Known leg a', def: 3, showIf: ['mode', 'leg'] }, { id: 'c', label: 'Hypotenuse c', def: 5, showIf: ['mode', 'leg'] },
    ],
    compute: (v) => {
      if (v.mode === 'leg') {
        const a = num(v, 'a'); const c = num(v, 'c');
        if (!Number.isFinite(a) || a <= 0) return { rows: [], err: 'Known leg a must be positive.' };
        if (!Number.isFinite(c) || c <= 0) return { rows: [], err: 'Hypotenuse c must be positive.' };
        if (a >= c) return { rows: [], err: 'A leg must be shorter than the hypotenuse.' };
        return { rows: [{ k: 'Missing leg b', v: f(Math.sqrt(c * c - a * a)), cls: 'hl' }] };
      }
      const a = num(v, 'a'); const b = num(v, 'b');
      if (!Number.isFinite(a) || a <= 0 || !Number.isFinite(b) || b <= 0) return { rows: [], err: 'Both legs must be positive.' };
      return { rows: [{ k: 'Hypotenuse c', v: f(Math.sqrt(a * a + b * b)), cls: 'hl' }] };
    },
  },
  {
    id: 'right-triangle', code: 'MATH-29', name: 'Right triangle solver', family: 'math',
    job: 'Two known sides (mode-picked) to all sides and angles.',
    fields: [
      { id: 'mode', label: 'Find', type: 'select', def: 'c', options: [['c', 'Side c (hypotenuse)'], ['a', 'Side a'], ['b', 'Side b']] },
      { id: 'a', label: 'Side a', def: 3 }, { id: 'b', label: 'Side b', def: 4 }, { id: 'c', label: 'Side c (hypotenuse)', def: 5 },
    ],
    compute: (v) => {
      const mode = v.mode ?? 'c';
      let a = NaN; let b = NaN; let c = NaN;
      if (mode === 'c') { a = num(v, 'a'); b = num(v, 'b'); c = Math.hypot(a, b); }
      else if (mode === 'a') { b = num(v, 'b'); c = num(v, 'c'); a = c > b ? Math.sqrt(c * c - b * b) : NaN; }
      else { a = num(v, 'a'); c = num(v, 'c'); b = c > a ? Math.sqrt(c * c - a * a) : NaN; }
      if (![a, b, c].every((x) => Number.isFinite(x) && x > 0)) return { rows: [], err: 'Given sides must be positive; in leg mode the hypotenuse must exceed the known leg.' };
      const A = Math.asin(a / c); const B = Math.asin(b / c);
      return {
        rows: [
          { k: 'Side a', v: f(a) }, { k: 'Side b', v: f(b) }, { k: 'Side c (hypotenuse)', v: f(c) },
          { k: 'Angle A', v: DEGS(A), cls: 'hl' }, { k: 'Angle B', v: DEGS(B), cls: 'hl' }, { k: 'Angle C', v: '90.00°' },
        ],
      };
    },
  },
  {
    id: 'root', code: 'MATH-30', name: 'Root calculator', family: 'math',
    job: 'A number to its nth root.',
    fields: [{ id: 'x', label: 'x', def: 27 }, { id: 'n', label: 'Root degree n', def: 3 }],
    compute: (v) => {
      const x = num(v, 'x'); const n = num(v, 'n');
      if (!Number.isFinite(x) || !Number.isFinite(n)) return { rows: [], err: 'x and n must be numbers.' };
      if (n === 0) return { rows: [], err: 'Root degree n cannot be zero.' };
      if (x < 0 && !(Number.isInteger(n) && Math.abs(n) % 2 === 1)) return { rows: [], err: `The ${f(n)}th root of ${f(x)} is not a real number.` };
      const r = x < 0 ? -Math.pow(-x, 1 / n) : Math.pow(x, 1 / n);
      const an = Math.abs(n);
      const suf = an % 100 >= 11 && an % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][an % 10] ?? 'th';
      return { rows: [{ k: `The ${an}${suf} root of ${f(x)}`, v: f(r), cls: 'hl' }] };
    },
  },
  {
    id: 'lcm', code: 'MATH-31', name: 'LCM calculator', family: 'math',
    job: 'A list of integers to their least common multiple.',
    fields: [{ id: 'data', label: 'Numbers, comma separated', type: 'text', def: '12, 18, 20' }],
    compute: (v) => {
      const xs = listNums(v.data ?? '');
      if (!xs || xs.length === 0) return { rows: [], err: 'Enter at least one number.' };
      if (!xs.every((x) => Number.isInteger(x))) return { rows: [], err: 'LCM needs whole numbers only.' };
      let l = Math.abs(xs[0]);
      for (const x of xs.slice(1)) {
        const a = Math.abs(x);
        l = (l / (gcd(l, a) || 1)) * a;
      }
      return { rows: [{ k: 'LCM', v: f(l), cls: 'hl' }] };
    },
  },
  {
    id: 'gcf', code: 'MATH-32', name: 'GCF calculator', family: 'math',
    job: 'A list of integers to their greatest common factor.',
    fields: [{ id: 'data', label: 'Numbers, comma separated', type: 'text', def: '24, 36, 60' }],
    compute: (v) => {
      const xs = listNums(v.data ?? '');
      if (!xs || xs.length === 0) return { rows: [], err: 'Enter at least one number.' };
      if (!xs.every((x) => Number.isInteger(x))) return { rows: [], err: 'GCF needs whole numbers only.' };
      let g = Math.abs(xs[0]);
      for (const x of xs.slice(1)) g = gcd(g, Math.abs(x));
      return { rows: [{ k: 'GCF', v: f(g), cls: 'hl' }] };
    },
  },
  {
    id: 'factor', code: 'MATH-33', name: 'Factor calculator', family: 'math',
    job: 'A number to the full list of its divisors.',
    fields: [{ id: 'n', label: 'Number n', def: 36 }],
    compute: (v) => {
      const n = num(v, 'n');
      if (!Number.isInteger(n) || n <= 0) return { rows: [], err: 'n must be a positive whole number.' };
      if (n > 1e7) return { rows: [], err: 'n must be 10,000,000 or less.' };
      const divs: number[] = [];
      for (let i = 1; i * i <= n; i++) {
        if (n % i === 0) { divs.push(i); if (i !== n / i) divs.push(n / i); }
      }
      divs.sort((a, b) => a - b);
      return {
        rows: [{ k: 'Count of divisors', v: String(divs.length) }],
        list: { head: ['Divisors'], rows: divs.map((d) => [d]) },
      };
    },
  },
  {
    id: 'rounding', code: 'MATH-34', name: 'Rounding calculator', family: 'math',
    job: 'A number rounded to a chosen number of decimal places.',
    fields: [
      { id: 'x', label: 'Number', def: 3.14159 },
      { id: 'd', label: 'Decimal places', type: 'select', def: '2', options: [['0', '0'], ['1', '1'], ['2', '2'], ['3', '3'], ['4', '4'], ['6', '6']] },
    ],
    compute: (v) => {
      const x = num(v, 'x');
      if (!Number.isFinite(x)) return { rows: [], err: 'Number must be a valid number.' };
      const d = Math.max(0, Math.min(10, Math.round(numOr(v, 'd', 2))));
      return { rows: [{ k: `Rounded to ${d} place${d === 1 ? '' : 's'}`, v: x.toFixed(d), cls: 'hl' }] };
    },
  },
  {
    id: 'matrix', code: 'MATH-35', name: 'Matrix calculator', family: 'math',
    job: 'Add, subtract, multiply, or determinant of 2×2 / 3×3 matrices.',
    fields: [
      { id: 'op', label: 'Operation', type: 'select', def: 'add', options: [['add', 'Add'], ['sub', 'Subtract'], ['mul', 'Multiply'], ['det', 'Determinant']] },
      { id: 'A', label: 'Matrix A, rows as "a,b,c; d,e,f"', type: 'text', def: '1,2; 3,4' },
      { id: 'B', label: 'Matrix B', type: 'text', def: '5,6; 7,8', },
    ],
    compute: (v) => {
      const parse = (s: string): number[][] | null => {
        const rows = (s ?? '').split(';').map((r) => r.split(',').map((x) => Number(x.trim())));
        if (rows.length === 0 || rows.length > 3) return null;
        const len = rows[0].length;
        if (len !== 2 && len !== 3) return null;
        if (!rows.every((r) => r.length === len && r.every((x) => Number.isFinite(x)))) return null;
        return rows;
      };
      const A = parse(v.A ?? '');
      if (!A) return { rows: [], err: 'Matrix A must be 2×2 or 3×3, rows separated by semicolons.' };
      const op = v.op ?? 'add';
      if (op === 'det') {
        if (A.length === 2) {
          return { rows: [{ k: 'det(A)', v: f(A[0][0] * A[1][1] - A[0][1] * A[1][0]), cls: 'hl' }] };
        }
        const d = A[0][0] * (A[1][1] * A[2][2] - A[1][2] * A[2][1]) - A[0][1] * (A[1][0] * A[2][2] - A[1][2] * A[2][0]) + A[0][2] * (A[1][0] * A[2][1] - A[1][1] * A[2][0]);
        return { rows: [{ k: 'det(A)', v: f(d), cls: 'hl' }] };
      }
      const B = parse(v.B ?? '');
      if (!B) return { rows: [], err: 'Matrix B must be 2×2 or 3×3, rows separated by semicolons.' };
      if (A.length !== B.length || A[0].length !== B[0].length) return { rows: [], err: 'Matrix dimensions must match for this operation.' };
      if (op === 'mul') {
        const out = A.map((_, i) => A[i].map((_, j) => A[i].reduce((s, xk, k) => s + xk * B[k][j], 0)));
        return { rows: [{ k: 'A × B', v: 'see table below' }], list: { head: out[0].map((_, j) => `col ${j + 1}`), rows: out } };
      }
      const out = A.map((row, i) => row.map((x, j) => (op === 'sub' ? x - B[i][j] : x + B[i][j])));
      const label = op === 'sub' ? 'A − B' : 'A + B';
      return { rows: [{ k: label, v: 'see table below' }], list: { head: out[0].map((_, j) => `col ${j + 1}`), rows: out } };
    },
  },
  {
    id: 'sci-notation', code: 'MATH-36', name: 'Scientific notation converter', family: 'math',
    job: 'A number to scientific notation, or back again.',
    fields: [
      { id: 'mode', label: 'Direction', type: 'select', def: 'to', options: [['to', 'Number → scientific'], ['from', 'Scientific → number']] },
      { id: 'x', label: 'Value', type: 'text', def: '12345.678' },
    ],
    compute: (v) => {
      const raw = (v.x ?? '').trim();
      if (v.mode === 'from') {
        const s = raw.replace(/\s+/g, '').replace(/×/g, '').replace(/\*10\^/g, 'e').replace(/10\^/g, 'e').replace(/^e/, '1e');
        const n = Number(s);
        if (!Number.isFinite(n)) return { rows: [], err: `Could not parse “${raw}” — try forms like 3.5e4 or 3.5 × 10^4.` };
        return { rows: [{ k: 'Value', v: f(n), cls: 'hl' }] };
      }
      const n = Number(raw);
      if (!Number.isFinite(n) || n === 0) return { rows: [], err: n === 0 ? 'Zero has no scientific mantissa.' : 'Value must be a finite number.' };
      const [mant, exp] = n.toExponential().split('e');
      return { rows: [{ k: 'Scientific notation', v: `${mant} × 10^${Number(exp)}`, cls: 'hl' }, { k: 'Plain', v: f(n) }] };
    },
  },
  {
    id: 'big-number', code: 'MATH-37', name: 'Big number calculator', family: 'math',
    job: 'Add, subtract, or multiply integers beyond double precision.',
    fields: [
      { id: 'op', label: 'Operation', type: 'select', def: 'add', options: [['add', 'Add'], ['sub', 'Subtract'], ['mul', 'Multiply']] },
      { id: 'a', label: 'First integer', type: 'text', def: '9007199254740993' },
      { id: 'b', label: 'Second integer', type: 'text', def: '1' },
    ],
    compute: (v) => {
      const sa = (v.a ?? '').trim(); const sb = (v.b ?? '').trim();
      if (!/^-?\d+$/.test(sa) || !/^-?\d+$/.test(sb)) return { rows: [], err: 'Both inputs must be integer strings.' };
      let a: bigint; let b: bigint; let r: bigint;
      try { a = BigInt(sa); b = BigInt(sb); } catch { return { rows: [], err: 'Inputs are too large to parse.' }; }
      switch (v.op) {
        case 'add': r = a + b; break;
        case 'sub': r = a - b; break;
        case 'mul': r = a * b; break;
        default: return { rows: [], err: 'Unknown operation.' };
      }
      return { rows: [{ k: `${sa} ${v.op === 'add' ? '+' : v.op === 'sub' ? '−' : '×'} ${sb}`, v: r.toString(), cls: 'hl' }] };
    },
  },
  {
    id: 'prime-factorization', code: 'MATH-38', name: 'Prime factorization', family: 'math',
    job: 'A number to its prime factorization string and factor list.',
    fields: [{ id: 'n', label: 'Number n', def: 360 }],
    compute: (v) => {
      const n = num(v, 'n');
      if (!Number.isInteger(n) || n < 2) return { rows: [], err: 'n must be a whole number of 2 or more.' };
      if (n > 1e12) return { rows: [], err: 'n must be 1,000,000,000,000 or less.' };
      let rem = n; const factors: number[] = [];
      for (let p = 2; p * p <= rem; p++) {
        while (rem % p === 0) { factors.push(p); rem /= p; }
      }
      if (rem > 1) factors.push(rem);
      const parts: string[] = [];
      let i = 0;
      while (i < factors.length) {
        let j = i;
        while (j + 1 < factors.length && factors[j + 1] === factors[i]) j++;
        const cnt = j - i + 1;
        parts.push(cnt > 1 ? `${factors[i]}^${cnt}` : String(factors[i]));
        i = j + 1;
      }
      return {
        rows: [{ k: 'Factorization', v: parts.join(' × '), cls: 'hl' }, { k: 'Number of prime factors (with multiplicity)', v: String(factors.length) }],
        list: { head: ['Prime factors'], rows: factors.map((p) => [p]) },
      };
    },
  },
  {
    id: 'common-factor', code: 'MATH-39', name: 'Common factors calculator', family: 'math',
    job: 'Two numbers to the list of divisors they share.',
    fields: [{ id: 'a', label: 'First number', def: 24 }, { id: 'b', label: 'Second number', def: 36 }],
    compute: (v) => {
      const a = num(v, 'a'); const b = num(v, 'b');
      if (!Number.isInteger(a) || a <= 0) return { rows: [], err: 'First number must be a positive whole number.' };
      if (!Number.isInteger(b) || b <= 0) return { rows: [], err: 'Second number must be a positive whole number.' };
      const g = gcd(a, b);
      const divs: number[] = [];
      for (let i = 1; i * i <= g; i++) {
        if (g % i === 0) { divs.push(i); if (i !== g / i) divs.push(g / i); }
      }
      divs.sort((x, y) => x - y);
      return {
        rows: [{ k: 'GCF', v: f(g) }, { k: 'Count of common factors', v: String(divs.length) }],
        list: { head: ['Common factors'], rows: divs.map((d) => [d]) },
      };
    },
  },
  {
    id: 'long-division', code: 'MATH-40', name: 'Long division calculator', family: 'math',
    job: 'Dividend and divisor to quotient, remainder, and the step list.',
    fields: [{ id: 'dividend', label: 'Dividend', def: 1234 }, { id: 'divisor', label: 'Divisor', def: 7 }],
    compute: (v) => {
      const dv = num(v, 'dividend'); const ds = num(v, 'divisor');
      if (!Number.isInteger(dv)) return { rows: [], err: 'Dividend must be a whole number.' };
      if (!Number.isInteger(ds) || ds === 0) return { rows: [], err: 'Divisor must be a non-zero whole number.' };
      const A = Math.abs(dv); const D = Math.abs(ds);
      const digits = String(A);
      let rem = 0; let q = '';
      const steps: (string | number)[][] = [];
      for (let i = 0; i < digits.length; i++) {
        const cur = rem * 10 + Number(digits[i]);
        const qd = Math.floor(cur / D);
        const prod = qd * D;
        rem = cur - prod;
        q += String(qd);
        steps.push([String(i + 1), cur, qd, prod, rem]);
      }
      const negQ = (dv < 0) !== (ds < 0);
      const qn = Number(q || '0') * (negQ ? -1 : 1);
      const rn = (dv < 0 ? -1 : 1) * rem;
      return {
        rows: [
          { k: 'Quotient', v: String(qn), cls: 'hl' },
          { k: 'Remainder', v: String(rn), cls: 'hl' },
          { k: 'Check', v: `${qn} × ${ds} + ${rn} = ${qn * ds + rn}` },
        ],
        list: { head: ['Step', 'Partial', 'Digit', '× divisor', 'Remainder'], rows: steps },
      };
    },
  },
  {
    id: 'average', code: 'MATH-41', name: 'Average calculator', family: 'math',
    job: 'A comma list to its arithmetic mean.',
    fields: [{ id: 'data', label: 'Values, comma separated', type: 'text', def: '10, 20, 30, 40' }],
    compute: (v) => {
      const xs = listNums(v.data ?? '');
      if (!xs || xs.length === 0) return { rows: [], err: 'Enter at least one numeric value.' };
      const mean = xs.reduce((s, x) => s + x, 0) / xs.length;
      return { rows: [{ k: 'Average', v: f(mean), cls: 'hl' }, { k: 'Count', v: String(xs.length) }] };
    },
  },
  {
    id: 'p-value', code: 'MATH-42', name: 'P-value calculator', family: 'math',
    job: 'A z-score to the two-tailed p-value.',
    fields: [{ id: 'z', label: 'z-score', def: 1.96 }],
    compute: (v) => {
      const z = num(v, 'z');
      if (!Number.isFinite(z)) return { rows: [], err: 'z must be a number.' };
      const p = Math.max(0, 2 * (1 - normCdf(Math.abs(z))));
      return { rows: [{ k: 'Two-tailed p-value', v: p.toPrecision(6), cls: 'hl' }, { k: 'At |z| = 1.96', v: '≈ 0.05 (the usual threshold)' }] };
    },
  },
];
