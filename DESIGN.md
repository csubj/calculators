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

## Motion

- One authored moment per page at most; prefers-reduced-motion respected. Rail expansion is the hub's single motion.

## Privacy as design

- The "LOCAL ONLY" status chip in the header is the product's promise, rendered as console status — not a marketing badge.