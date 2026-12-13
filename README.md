# calculators

A calculator hub in the spirit of calculator.net, with one difference: **your data never leaves the browser.**

Load your own CSV or JSON files, compute against them, and export the results — all client-side. No server, no uploads, no analytics, no external requests (fonts are self-hosted).

## Tools

**IP space**
- `IP-01` Subnet calculator — address + prefix → network, broadcast, host range, mask, wildcard (single + batch import)
- `IP-02` CIDR planner — split a block into subnets, or aggregate a list into one covering CIDR
- `IP-03` Address converter — IPv4/IPv6 ↔ decimal, hex, binary
- `IP-04` Range ⇄ CIDR — start–end ranges to a minimal CIDR list, and back
- `IP-05` IPv6 helpers — expand, compress, prefix info, subnet ends

**Financial planning**
- `FIN-01` Loan & amortization — payment, total interest, month-by-month schedule with extra payments (import your loan list)
- `FIN-02` Compound interest — balance growth with monthly contributions, year-by-year table
- `FIN-03` Inflation adjustment — future cost of today's money, or today's value of a future amount
- `FIN-04` Savings goal — months to a goal, or the monthly contribution a deadline demands
Plus four engine-driven families — the long tail of the calculator.net catalog, each a data
spec (`src/lib/specs/*.ts`) rendered by one generic page (`src/pages/c/[id].astro`):

- **Financial planning (engine)** — `FIN-05`…`FIN-69`: mortgage, auto loan, interest, payment,
  retirement, investment, income tax, salary, sales tax, credit card, debt payoff, student loan,
  IRR, ROI, APR, lease, depreciation, rent-vs-buy, and more (65 tools).
- **Health & fitness** — `HEALTH-01`…`HEALTH-28`: BMI, BMR, TDEE, body fat (US Navy), macros,
  ideal weight, calories burned, one-rep max, heart-rate zones, pace, due date, pregnancy
  weeks/gain, GFR (CKD-EPI), BSA, BAC (28 tools).
- **Math** — `MATH-01`…`MATH-42`: expression calculators (own shunting-yard parser, no `eval`),
  fractions, triangle, volume, standard deviation, percentage, matrix, scientific notation,
  big-number arithmetic, prime factorization, and more (42 tools).
- **Everyday & misc** — `MISC-01`…: age, hours, GPA, unit conversion, fuel cost, voltage drop,
  tip, time zones, base64, Roman numerals, molecular weight, and the rest of the long tail.

Adding a calculator = adding a spec object to the family file; the hub, routes, and export
machinery pick it up automatically. Unit-aware fields declare a `group`
(see `src/lib/units.ts`); the rest stay unitless by design.

**Unit system and batch import**

Every page carries a METRIC/IMPERIAL selector in the console header
(persisted in `localStorage`). Switching it re-labels every unit-aware field
across the site and carries entered values through the switch; result rows
like `53.5–72 kg` re-render as `118–158 lb`. Every engine page also accepts
CSV/JSON batch import — headers are the field ids, or plain columns in field
order — computing every row locally into the Detail panel with CSV export.

**Charts**

Where the data has a shape worth seeing — amortization curves, contribution-vs-balance projections, compound growth, activity-factor ladders, the Widmark burn-off — the result arrives with a trend chart as you type. Charts are dependency-free inline SVG (`src/lib/chart.ts`) drawn in the console's own tokens, and they appear only where the data is a series or a real category comparison; scalar tools keep their tables and stay chart-free.

**Utilities**
- `UT-01` Percentage — percent of, is-what-percent, change, increase/decrease
- `UT-02` Date calculator — add/subtract spans, duration between dates, .ics export
- `UT-03` Random — integers, decimals, unique picks from your own list

## Stack

Astro (static output) + TypeScript. Every page is prerendered; the only JavaScript is the small per-tool script that does the math in your browser. The ~150 catalog tools are spec-driven: fields and pure compute functions live in `src/lib/specs/*.ts`, one generic dynamic page renders each. Deployed to GitHub Pages at `/calculators`.

## Development

```sh
npm install
npm run dev      # local dev server
npm run build    # static build into dist/
npm run check    # astro check (types)
npm run preview  # serve the built site
```

## Privacy guarantees

- All computation happens in the page. Files you drop are read with `FileReader` and parsed in memory.
- No network calls after page load: no fonts CDN, no API, no telemetry.
- Exports are generated locally (CSV/JSON/ICS) and downloaded via blob URLs.

## Deploy

`.github/workflows/deploy.yml` builds on push to `main` and publishes `dist/` to GitHub Pages. Enable Pages with **Source: GitHub Actions** in the repo settings.