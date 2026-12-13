# bench — local-only calculators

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

**Utilities**
- `UT-01` Percentage — percent of, is-what-percent, change, increase/decrease
- `UT-02` Date calculator — add/subtract spans, duration between dates, .ics export
- `UT-03` Random — integers, decimals, unique picks from your own list

## Stack

Astro (static output) + TypeScript. Every page is prerendered; the only JavaScript is the small per-tool script that does the math in your browser. Deployed to GitHub Pages at `/calculators`.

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