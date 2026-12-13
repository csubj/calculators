# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Astro (static output, deployed to GitHub Pages). User chose this over plain static HTML/CSS/JS and SvelteKit. No server runtime — GitHub Pages serves static files only.

## Users

Privacy-conscious people who need real calculations done on their own data: network engineers and homelabbers working with IP space, people planning loans, savings, retirement, and tax money, runners and lifters tracking pace and macros, students and teachers on math drills, and general users who want everyday tools (age, unit conversion, time zones). Their situation: they have data in spreadsheets, notes, or their head, and they will not paste or upload it to a website that phones home. Their job: get a correct answer fast, then take the result (or their data in, data out) without a server ever seeing it.

## Product Purpose

A calculator hub in the spirit of calculator.net — many small, focused calculators — where every computation happens entirely in the browser. The differentiator: users can load their own data (CSV/JSON files) into the app, run calculations over it locally, and export results. Nothing is uploaded, no accounts, no tracking. Success means: a visitor opens a calculator, points it at their own data, gets a correct answer, and can export it — with zero network requests carrying their data.

## Positioning

Local-only computation with data I/O: neighboring calculator sites are server-side, ad-supported, and offer no way to run calculations over the user's own data. This app's mechanism — all logic in the browser, import your data, export your results — is a privacy guarantee a static site can truthfully make, because there is no backend to send it to.

## Operating Context

- Hosted on GitHub Pages; the repo builds a static Astro site and publishes it.
- Users arrive by URL on desktop and mobile browsers; everything must work offline-capable once loaded.
- Data arrives as CSV or JSON files (from spreadsheets, exports, or hand-written notes) dragged/dropped or file-picked into the browser.
- Results leave via file export (CSV/JSON) and clipboard copy — never via a server.
- Calculators are linked from a single hub/index; each calculator is a standalone page so it can be linked and shared directly.

## Capabilities and Constraints

Launch set (confirmed):
- **IP space suite:** subnet/CIDR calculator (network, broadcast, host range, mask options), CIDR planner (split/aggregate subnets, host counts), IP address converter (IPv4/IPv6 ↔ decimal/hex/binary), IP-range tools (range → CIDR list, CIDR → range), IPv6 address/planning helpers.
- **Financial planning suite:** loan & amortization calculator (payment, total interest, month-by-month schedule with extra payments, batch import), compound interest growth (monthly contributions, year-by-year table), inflation adjustment (future cost / today's value), savings goal (time to goal or required monthly contribution, progress gauge).
- **Universal tools:** percentage calculator, date calculator (add/subtract days, duration), random number/pick tools.

Constraints:
- No server-side processing of any kind; no network calls that carry user data. No analytics or telemetry.
- Static GitHub Pages deployment: no Node runtime in production, no server-side rendering at request time.
- Import formats: CSV and JSON. Export formats: CSV and JSON (plus copy-to-clipboard for single values).
- Import formats: CSV and JSON. Export formats: CSV and JSON (plus copy-to-clipboard for single values).
- A site-wide METRIC/IMPERIAL unit choice lives in the console header; it governs only unit-aware inputs (health/concrete/pace family), never the stored computation. Batch import works on every engine page.
- Later additions must keep the same local-only guarantee.

Undecided (do not invent): app name/brand, domain, logo, color/typography direction (to be established in design work), whether URL sharing of calculator state is offered (must never include imported private data by default).

## Evidence on Hand

Empty repo apart from LICENSE and a 13-byte README. No brand assets, no content, no testimonials, no benchmarks exist. Future work must not fabricate any of these.

## Product Principles

1. **Privacy by architecture** — computation happens entirely in the browser; user data never leaves the device; the app makes no requests that can carry it.
2. **Data is the user's** — import in, export out; every result can leave as a file or clipboard text; no lock-in, no accounts.
3. **Correctness is credibility** — subnet math, loan payments, and compound growth must be exact and verifiable; a wrong answer in a planner costs real money.
4. **One job per tool** — each calculator is a standalone, focused page; the hub stays a scannable index, never a wall of forms.
5. **Works where it loads** — once the page is open it functions offline; slow or absent network must not break a calculation.