// Minimal dependency-free SVG charts for the console.
// No canvas, no CDN, no dependencies: series arrive as plain arrays and are
// drawn as inline SVG with the console's hairlines and tokens, so a chart
// reads as part of the instrument case — never as a floating web widget.

export interface ChartSeries {
  name: string;
  /** one value per x tick; the chart skips series whose length mismatches */
  values: number[];
  kind?: 'line' | 'area' | 'bar';
  /** primary = teal (the live value), secondary = dim ink (references/comparators) */
  tone?: 'primary' | 'secondary';
  dashed?: boolean;
}

export interface ChartSpec {
  x: string[];
  series: ChartSeries[];
  /** spoken description for assistive tech; defaults to series names */
  aria?: string;
}

const PAD = { l: 54, r: 12, t: 10, b: 20 };
const H = 240;

const INK = {
  primary: 'var(--accent)',
  secondary: 'var(--ink-dim)',
  primaryArea: 'var(--accent-dim)',
  secondaryArea: 'rgba(139, 148, 163, 0.10)',
  primaryBar: 'rgba(69, 196, 162, 0.32)',
  secondaryBar: 'rgba(139, 148, 163, 0.28)',
};

const esc = (s: string): string =>
  s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string);

function trimNum(n: number): string {
  return String(Number(n.toPrecision(3)));
}

/** Compact axis label: 900, 1.5k, 250k, 1.2M, 3B. */
export function fmtTick(n: number): string {
  if (!Number.isFinite(n)) return '';
  if (n === 0) return '0';
  const a = Math.abs(n);
  if (a >= 1e9) return `${trimNum(n / 1e9)}B`;
  if (a >= 1e6) return `${trimNum(n / 1e6)}M`;
  if (a >= 1e3) return `${trimNum(n / 1e3)}k`;
  if (a < 1) return String(Number(n.toFixed(2)));
  return trimNum(n);
}

interface Domain {
  lo: number;
  hi: number;
  ticks: number[];
}

/** Zero-anchored domain with nice 1/2/2.5/5 × 10ⁿ ticks. */
function domainOf(vals: number[]): Domain {
  let lo = 0;
  let hi = 0;
  for (const v of vals) {
    if (!Number.isFinite(v)) continue;
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  if (hi - lo < 1e-12) hi = lo + 1;
  const rough = (hi - lo) / 4;
  const mag = 10 ** Math.floor(Math.log10(rough));
  let step = mag;
  for (const m of [1, 2, 2.5, 5, 10]) {
    step = m * mag;
    if (step >= rough) break;
  }
  const dLo = Math.floor(lo / step) * step;
  const dHi = Math.ceil(hi / step) * step;
  const ticks: number[] = [];
  for (let t = dLo; t <= dHi + step * 1e-6; t += step) ticks.push(Number(t.toPrecision(12)));
  return { lo: dLo, hi: dHi, ticks };
}

/**
 * Draw spec into el (innerHTML replaced by legend + inline svg).
 * Measures el.clientWidth; call again on resize (chartHost does this).
 */
export function renderChart(el: HTMLElement, spec: ChartSpec): void {
  const n = spec.x.length;
  const series = spec.series.filter((s) => s.values.length === n && s.values.some((v) => Number.isFinite(v)));
  if (n === 0 || series.length === 0) {
    el.hidden = true;
    el.innerHTML = '';
    return;
  }
  const dom = domainOf(series.flatMap((s) => s.values));
  const w = Math.max(260, Math.floor(el.clientWidth || el.parentElement?.clientWidth || 640));
  const pw = w - PAD.l - PAD.r;
  const ph = H - PAD.t - PAD.b;
  const xs = (i: number): number => (n === 1 ? PAD.l + pw / 2 : PAD.l + (i / (n - 1)) * pw);
  const ys = (v: number): number => PAD.t + ph * (1 - (v - dom.lo) / (dom.hi - dom.lo));
  const zeroY = ys(0);

  const parts: string[] = [];

  // gridlines + y ticks — hairlines only, the zero seam sits one step brighter
  for (const t of dom.ticks) {
    const y = Math.round(ys(t)) + 0.5;
    const isZero = Math.abs(t) < 1e-12;
    parts.push(
      `<line x1="${PAD.l}" x2="${w - PAD.r}" y1="${y}" y2="${y}" stroke="${isZero ? 'var(--seam)' : 'var(--seam-soft)'}"/>`,
    );
    parts.push(`<text class="chart-tick" x="${PAD.l - 8}" y="${y + 3}" text-anchor="end">${fmtTick(t)}</text>`);
  }

  // x labels: first and last pinned, the rest thinned to fit
  const maxLabels = Math.max(2, Math.min(n, Math.floor(pw / 58)));
  const taken = new Set<number>();
  for (let k = 0; k < maxLabels; k++) {
    const i = Math.round((k * (n - 1)) / (maxLabels - 1));
    if (taken.has(i)) continue;
    taken.add(i);
    const anchor = i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle';
    parts.push(`<text class="chart-tick" x="${xs(i).toFixed(1)}" y="${H - 6}" text-anchor="${anchor}">${esc(spec.x[i])}</text>`);
  }

  // bars first so lines read on top
  const bars = series.filter((s) => s.kind === 'bar');
  const barW = bars.length ? Math.min(36, (pw / n) * (bars.length > 1 ? 0.62 : 0.5)) : 0;
  for (const s of series) {
    const tone = s.tone ?? 'primary';
    const col = tone === 'primary' ? INK.primary : INK.secondary;
    if (s.kind === 'bar') {
      const gi = bars.indexOf(s);
      const groupW = barW * bars.length;
      s.values.forEach((v, i) => {
        if (!Number.isFinite(v)) return;
        const x = PAD.l + ((i + 0.5) * pw) / n - groupW / 2 + gi * barW;
        const y = ys(v);
        parts.push(
          `<rect x="${x.toFixed(1)}" y="${Math.min(zeroY, y).toFixed(1)}" width="${Math.max(2, barW - 2).toFixed(1)}" height="${Math.max(1, Math.abs(zeroY - y)).toFixed(1)}" fill="${tone === 'primary' ? INK.primaryBar : INK.secondaryBar}"/>`,
        );
      });
      continue;
    }
    const pts = s.values.map((v, i) => `${xs(i).toFixed(1)},${ys(v).toFixed(1)}`).join(' ');
    if (s.kind === 'area') {
      parts.push(
        `<polygon points="${xs(0).toFixed(1)},${zeroY.toFixed(1)} ${pts} ${xs(n - 1).toFixed(1)},${zeroY.toFixed(1)}" fill="${tone === 'primary' ? INK.primaryArea : INK.secondaryArea}"/>`,
      );
    }
    parts.push(
      `<polyline points="${pts}" fill="none" stroke="${col}" stroke-width="1.5" stroke-linejoin="round" ${s.dashed ? 'stroke-dasharray="4 3"' : ''}/>`,
    );
    // the live value gets a terminal dot — the console's way of marking "now"
    parts.push(`<circle cx="${xs(n - 1).toFixed(1)}" cy="${ys(s.values[n - 1]).toFixed(1)}" r="2.5" fill="${col}"/>`);
  }

  const legend = series
    .map((s) => {
      const tone = s.tone ?? 'primary';
      const col = tone === 'primary' ? INK.primary : INK.secondary;
      const sw =
        s.kind === 'bar'
          ? `<svg width="14" height="9" aria-hidden="true"><rect x="4" y="0.5" width="6" height="8" fill="${tone === 'primary' ? INK.primaryBar : INK.secondaryBar}" stroke="${col}" stroke-width="1"/></svg>`
          : `<svg width="14" height="9" aria-hidden="true"><line x1="0" y1="4.5" x2="14" y2="4.5" stroke="${col}" stroke-width="1.5" ${s.dashed ? 'stroke-dasharray="4 3"' : ''}/></svg>`;
      return `<span class="item">${sw}${esc(s.name)}</span>`;
    })
    .join('');

  const aria = spec.aria ?? `${series.map((s) => s.name).join(', ')} across ${n} points`;
  el.innerHTML =
    `<div class="chart-legend">${legend}</div>` +
    `<svg class="chart-svg" width="${w}" height="${H}" viewBox="0 0 ${w} ${H}" role="img" aria-label="${esc(aria)}">${parts.join('')}</svg>`;
}

/**
 * Host a chart in a container: set(spec) draws or clears; the host re-draws
 * itself when the container resizes (rAF-debounced). Pages keep only a
 * one-line `chart.set(...)` call in their run() function.
 */
export function chartHost(el: HTMLElement): { set(spec: ChartSpec | null): void } {
  let current: ChartSpec | null = null;
  let pending = 0;
  const usable = (s: ChartSpec | null): s is ChartSpec =>
    !!s && s.x.length > 0 && s.series.some((se) => se.values.length === s.x.length && se.values.some(Number.isFinite));
  const draw = () => {
    if (usable(current) && !el.hidden) renderChart(el, current);
  };
  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(() => {
      if (el.hidden) return;
      cancelAnimationFrame(pending);
      pending = requestAnimationFrame(draw);
    }).observe(el);
  }
  return {
    set(spec) {
      if (!usable(spec)) {
        current = null;
        el.hidden = true;
        el.innerHTML = '';
        return;
      }
      current = spec;
      el.hidden = false;
      draw();
    },
  };
}
