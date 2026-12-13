# DESIGN — The Dark Console

The visual direction chosen for calculators: a **graphite instrument console**. Everything reads as a fitted case of precision tools, not a cheerful web app.

## Ground & panels

- Ground `#101216`, panels one step up (`--panel`, `--raise`), fields darker still (`--field`).
- Depth comes from **hairline seams** (`--seam`), never drop shadows. A panel is a cut-out in the case, not a floating card.
- One accent: `--accent #45c4a2` (teal) — reserved for state: live values, focus, success. `--warn` (amber) and `--err` (red) only for actual over-limit / invalid states.

## Type

- Self-hosted variable faces only: **Chivo** (UI) + **JetBrains Mono** (all numerics, codes, addresses). Zero external requests.
- Tool codes (`IP-01`, `FIN-03`, …) are mono, small, dim — the console's part numbers.
- Tabular numerals everywhere numbers appear.

## Layout

- Hub: tool tiles in a grid, families as a collapsible rail. Every tile states its job in one line.
- Tool pages: two-or-three panel grid — inputs left, results right, wide table panels span the grid.
- Capacity always reads as a **gauge fill** (savings goal progress), never as a bare percentage.

## States

- Every computed page updates live as you type; no submit buttons except draws/clears.
- Empty states say what to do next; error states name the offending input.
- Destructive actions (Clear data) are visually isolated in red.


## Charts

- A chart earns its panel only where the data's shape *is* the answer — balances over time, activity ladders, category comparisons, a Widmark curve falling to zero. Scalar-only tools (date diff, percentage) stay chartless; decoration is noise in an instrument case.
- Dependency-free inline SVG (`src/lib/chart.ts`): zero-anchored y-domain with nice ticks, hairline gridlines in `--seam`, no chart furniture beyond the ticks.
- Series carry `--accent` (primary) and a muted secondary; baselines and comparison runs are hairline dashes, never heavier strokes.
- Legend and tick numbers are JetBrains Mono, tabular. Every chart ships a `role="img"` aria-label that states the shape of the story, not the pixel count.
- Redraws are rAF-debounced through one ResizeObserver; when a result turns into an error, the chart hides itself rather than showing stale ink.
## Motion

- One authored moment per page at most; prefers-reduced-motion respected. Rail expansion is the hub's single motion.

## Privacy as design

- The "LOCAL ONLY" status chip in the header is the product's promise, rendered as console status — not a marketing badge.