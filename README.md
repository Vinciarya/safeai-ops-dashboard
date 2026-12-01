<div align="center">

# Ops overview

**The page an operations lead opens first.**
Thirty days of usage for eight services, cleaned, compared and ranked, so the one thing that needs attention is the first thing on screen.

![Dashboard screenshot](docs/dashboard.jpg)

</div>

## Run it

You need **Node 20 or newer** and **pnpm**. If you have Node but not pnpm, run `corepack enable` once.

```bash
pnpm start
```

That one command installs dependencies, builds the page and serves the page and the API on **http://localhost:3000**. Set `PORT` to use another port.

| Command | What it does |
|---|---|
| `pnpm start` | Install, build and serve everything on one port |
| `pnpm dev` | API and page with hot reload. Open http://localhost:5173 |
| `pnpm test` | 33 server tests: data cleaning, math, alert and API |
| `pnpm test:api` | Postman collection through newman, 49 assertions. Needs the server running |
| `pnpm typecheck` · `pnpm lint` | Types and lint for both packages |

## What the page tells you

Read top to bottom, it answers three questions in order.

1. **Is anything getting worse?** The Fleet health gauge shows healthy services out of eight, with the degrading service named beside it, and a chip at the top says which service is degrading. Today that is `search`: error rate **0.84% → 2.70%** (3.2×) and avg p95 **336 → 1,105 ms** (3.3×) over the last 7 days. Every other service moved less than 11%.
2. **How is the whole fleet doing?** Four tiles for error rate, avg daily p95, healthy services and cost, each against the period just before it, each with a small daily chart.
3. **Which service, and since when?** A daily traffic chart you can read day by day, a heatmap of error rate by service and day, and a breakdown of where requests go.

Switch between 7, 14 and 30 days. The **Services** view lists every service with a status filter and a search box, and each row opens a side sheet with its numbers day by day. **Data fixes** lists what the API changed. **Export** downloads the selected period as CSV. Filters live in the URL, so a view can be shared.

## What was wrong with the data

The API cleans `data/service-usage.json` once at startup and records every fix. The page lists them under **Data fixes**, so nothing is changed silently.

| Problem | Where | What I did |
|---|---|---|
| A row named `Payments-API` with web-gateway's numbers | 2026-10-19 | Relabeled it `web-gateway`. Its requests, p95 and cost match web-gateway, and web-gateway had no row that day. Without this, payments would be counted twice |
| An exact duplicate row | payments-api, 2026-10-12 | Dropped it |
| A negative cost of −$130.28 | search, 2026-10-09 | Set it to empty and left it out of totals. It may be a refund, so I did not guess its sign |
| Missing p95 latency | media-resize 10-05, auth-api 10-15 | Kept as empty. Averages skip them rather than count them as 0 ms |
| Rows out of date order | around 10-25 | Sorted by date and service |

The cleaning code also drops rows that fail validation, such as more errors than requests, and flags any service with a missing day. This dataset has none of either.

## How it decides something is getting worse

A service is **degrading** when its error rate or its avg p95 is at least **1.5×** the previous period, and by a real amount: at least +0.5 points of error rate, or +100 ms.

The alert always compares the **last 7 days of data with the 7 days before**, whatever range you pick. That has two effects:

- A narrow date filter cannot hide a regression.
- Both windows contain the same weekdays, so the weekend traffic dip, about half of weekday traffic, never sets it off.

## How it works

```text
data/service-usage.json
        │  read once at startup
        ▼
server/src/dataset.ts    parse with zod, apply the fixes above, record each one
        │
        ▼
server/src/summary.ts    running totals per service, so any date range costs one subtraction
        │
        ▼
server/src/app.ts        GET /api/dashboard?service&from&to
        │                validate the query, cache the encoded response, send JSON
        ▼
web/src/app/             React page: one request per filter change
```

The cleaning and the math are plain functions with no web framework in them, so the tests call them directly. Express is a thin layer on top.

### API

`GET /api/dashboard` takes optional `service`, `from` and `to` (`YYYY-MM-DD`). Without dates it returns the last 7 days.

It returns the selected and previous periods, the KPIs, every service's numbers and status, the daily rows, the alerts and the data fixes. The type lives in [`server/src/types.ts`](server/src/types.ts) and the page imports it, so the two cannot drift apart.

A bad query gets a `400` that names the parameter, for example `{"param": "to", "message": "must be on or after from"}`. Internal errors return `{"error": "Internal error"}` and never a stack trace.

## How I checked it

- **Tests that state what the user sees.** Expected values come from the data file, never from the code under test. One test compares the running totals with a plain sum for all 465 possible date ranges.
- **The real server.** A Postman collection in [`postman/`](postman/) runs 9 requests and 49 assertions, covering filters, every validation error, the 404, security headers and stack-trace leaks.
- **Measured, not guessed.** Five alternating runs per side with the bottleneck found by profiling. Two of my predictions were wrong, and [`docs/benchmarks.md`](docs/benchmarks.md) says so: running totals were 4× faster, not 30×, and the cache gave about 2×, not 1.5×.
- **In a browser.** Desktop and 390 px phone width, no sideways scroll, no console errors in the production build.

| Measure | Result |
|---|---|
| Server CPU per dashboard request | 734 µs → 376 µs with the response cache |
| Default response on the wire | 12.2 KB → 2.8 KB with brotli |
| Cache memory with every possible query filled | 24 MB |

## Decisions worth knowing

- **One endpoint, not four.** The page always needs everything for one filter, so one request keeps the cards, chart and table in step.
- **Empty over invented.** Missing p95 and the negative cost stay empty instead of being guessed.
- **One correction written down, not a clever matcher.** The relabeled row is a single entry in a table with its reason next to it. A generic check still flags any other conflicting rows.
- **Black and white.** A monochrome palette with a light and a dark theme, so the only colours on the page are the red and green that mean worse and better.
- **Motion with a purpose.** Numbers count up, the tab pill stretches to the tab you pick, the chart lens glides to the day you point at and the theme switch wipes from the button. All of it turns off with the system's reduced-motion setting.

## What I would change

**Replace the fixed 1.5× threshold with a per-service baseline that knows the day of the week.** Today a service that degrades slowly over three weeks never crosses 1.5× in any single week, and a service with very low traffic can cross it by noise. A rolling baseline per weekday would catch the first and ignore the second.

Next on the list:

**CI**
- Add a GitHub Actions workflow that runs `pnpm typecheck`, `pnpm lint`, `pnpm test` and the Postman collection against a started server on every pull request. Today those checks only run on my machine.
- Fail the build if the JavaScript bundle grows past a set size.

**UI**
- Add component tests with Testing Library for the filters, the URL state and the alert card. The page has no automated tests yet, only browser checks.
- Let the alert say when the problem started. For search, the climb begins around Oct 21.
- Keyboard shortcuts for the filters, and a screen reader pass on the charts.

**Optimization**
- Load the Services and Data fixes views on demand. The JavaScript bundle is 452 KB, 143 KB gzipped.
- Precompute every response at startup instead of on first request. There are only 4,185 possible queries, and this removes the slow first hit.
- Validate data when it arrives, so a bad row is rejected at the source instead of cleaned at startup.

## Where I stopped

The brief, the stretches and the checks above are done. This went well past the suggested hour. The spec, benchmarks and response cache are more than an ops lead opening one page needs, and I would cut them first in a timed exercise.

## Layout

```text
├── data/service-usage.json   the dataset from the brief
├── server/
│   ├── src/                  dataset, summary, app, types, and their tests
│   └── bench/                micro benchmark and load test script
├── web/src/app/              the page, its views and charts
├── postman/                  API contract tests
└── docs/                     backend spec and benchmark results
```
