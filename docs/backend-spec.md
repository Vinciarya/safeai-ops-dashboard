# Backend spec

## Goal

An operations lead opens the dashboard each morning and has ten minutes. The backend gives the page one answer per filter choice. The answer covers which services exist, the daily rows, two or three numbers to decide from, the services that are getting worse, and what was fixed in the data.

The backend loads `data/service-usage.json` once, cleans it, and serves it through one validated endpoint.

## Scope

In scope:

- Cleaning the dataset and recording every fix.
- KPIs for a selected range compared with the range just before it.
- A degradation alert.
- One endpoint, `GET /api/dashboard`, with `service`, `from`, and `to` filters.
- Validation of every query parameter.
- Tests for the cleaning, the math, and the endpoint.
- Measured performance numbers in the README.

Out of scope:

- A database, authentication, and live data.
- Search. The UI can filter the service list in the browser.

## Design

The design has a pure core and a thin HTTP layer. Three independent reviews ranked it first out of four candidates.

```text
server/src/
├── dataset.ts      parse with zod, clean, record issues. Pure.
├── summary.ts      running totals, KPIs, alerts. Pure.
├── app.ts          createApp(model): query validation, routes, response cache, errors
├── index.ts        read the file, build the model, listen
├── types.ts        the response type, also imported by web/
├── dataset.test.ts
├── summary.test.ts
└── app.test.ts
```

Express code never contains business logic. `dataset.ts` and `summary.ts` never import Express.

## Data cleaning

`loadDataset(json: unknown): Dataset` runs these steps in this order. Each step that changes data adds a `DataIssue`.

| Step | Rule | Issue kind | Rows affected in the dataset |
|---|---|---|---|
| 1. Validate | Each row must match the schema: a valid `YYYY-MM-DD` date, non-empty strings, integers `requests ≥ 0` and `0 ≤ errors ≤ requests`, `p95_ms` a number or null, `cost_usd` a number. A row that fails is dropped. | `invalid_row` | 0 |
| 2. Correct | Apply `CORRECTIONS`, matched exactly on date, service, and region. | `relabeled` | 1 (2026-10-19 `Payments-API` becomes `web-gateway`) |
| 3. Normalize | Trim and lowercase service names. This runs after step 2, so `Payments-API` cannot merge into the real `payments-api` row for 2026-10-19. | none | 0 |
| 4. Dedupe | Key on date and service. Drop an identical repeat. For a different repeat, keep the first row and record a conflict. | `duplicate`, `conflict` | 1 duplicate (payments-api, 2026-10-12) |
| 5. Cost | A negative cost becomes `null`. It may be a refund, so the code does not guess its sign. | `negative_cost` | 1 (search, 2026-10-09) |
| 6. Latency | A null `p95_ms` stays null. It is never counted as 0. | `missing_p95` | 2 (media-resize 10-05, auth-api 10-15) |
| 7. Gaps | A service with no row for a day in the date range is recorded. | `missing_day` | 0 after step 2 |
| 8. Order | Sort by date, then service. Record one issue if the input was out of order. | `unsorted` | 1 |

Expected result: 240 rows, 8 services, and 30 days from 2026-10-01 to 2026-10-30, with no gaps.

```ts
const CORRECTIONS = [{
  match: { date: '2026-10-19', service: 'Payments-API', region: 'ap-south-1' },
  service: 'web-gateway',
  why: 'Requests, p95, and cost match web-gateway. web-gateway has no row that day.',
}]
```

## Data model

```ts
type UsageRow = {
  date: string           // YYYY-MM-DD
  service: string
  region: string
  requests: number
  errors: number
  p95Ms: number | null
  costUsd: number | null
}

type DataIssue = {
  kind: 'invalid_row' | 'relabeled' | 'duplicate' | 'conflict'
      | 'negative_cost' | 'missing_p95' | 'missing_day' | 'unsorted'
  date: string
  service: string
  detail: string
}

type Model = {
  firstDate: string
  lastDate: string
  days: number                                  // 30
  services: { service: string; region: string }[]
  rowsByService: Map<string, (UsageRow | null)[]> // indexed by day number
  totals: Map<string, RunningTotals>             // one entry per service and one for "all"
  issues: DataIssue[]
  alerts: Alert[]                                // computed once, see Alerts
}
```

## Running totals

Each service has a running total for every day:

```text
cum[i] = sum over days 0..i of:
  requests, errors, costUsd (nulls skipped), costRows,
  p95Weighted = p95Ms × requests (rows with a p95 only),
  p95Requests = requests (rows with a p95 only)
```

The totals for a range from day `a` to day `b` take one subtraction per field: `cum[b] − cum[a − 1]`. From those totals:

- `errorRate = errors / requests`
- `p95Ms = p95Weighted / p95Requests`. The UI labels this "avg daily p95". A true p95 cannot be rebuilt from daily p95 values.
- `costUsd` is the sum of known costs.

The day number is `(Date.UTC(date) − Date.UTC(firstDate)) / 86_400_000`.

## KPIs

The selected range `[from, to]` is compared with the range of the same length just before it. When the query has no dates, the range is the last 7 days of data. If the previous range starts before `firstDate`, `previous` is `null` and no change is shown.

```ts
type Kpis = { requests: number; errors: number; errorRate: number; p95Ms: number | null; costUsd: number }
```

## Alerts

The alert window is fixed. It compares the last 7 days of data with the 7 days before them, whatever range the user selects. A narrow date filter cannot hide a regression this way. Both windows hold the same weekdays, so the weekend dip cancels out.

A service is `degrading` when either rule holds:

| Rule | Ratio | Minimum change |
|---|---|---|
| Error rate | current ≥ 1.5 × previous | at least +0.5 percentage points |
| Avg daily p95 | current ≥ 1.5 × previous | at least +100 ms |

Measured on the dataset, search has an error rate ratio of 3.21 and a p95 ratio of 3.29. Every other service falls between 0.898 and 1.052.

```ts
type Alert = { service: string; region: string; reasons: string[]; current: Kpis; previous: Kpis }
```

## API

### `GET /api/dashboard`

| Parameter | Rule | Default |
|---|---|---|
| `service` | One of the 8 known services. | All services |
| `from` | `YYYY-MM-DD`, a real date between `firstDate` and `lastDate`. | `to` minus 6 days |
| `to` | Same rule as `from`, and `from ≤ to`. | `lastDate` |

A repeated parameter arrives as an array and fails validation. Unknown parameters are ignored.

Response `200`:

```json
{
  "range": { "from": "2026-10-24", "to": "2026-10-30" },
  "previousRange": { "from": "2026-10-17", "to": "2026-10-23" },
  "services": [{ "service": "auth-api", "region": "ap-south-1" }],
  "kpis": { "current": { "requests": 0, "errors": 0, "errorRate": 0, "p95Ms": 0, "costUsd": 0 }, "previous": null },
  "byService": [{ "service": "search", "region": "ap-southeast-1", "current": {}, "previous": {}, "status": "degrading" }],
  "rows": [{ "date": "2026-10-24", "service": "search", "requests": 153958 }],
  "alerts": [{ "service": "search", "reasons": ["error rate 0.84% to 2.70%", "avg p95 336 ms to 1105 ms"] }],
  "issues": [{ "kind": "duplicate", "date": "2026-10-12", "service": "payments-api", "detail": "identical row removed" }]
}
```

`byService` is sorted with the worst first. The type lives in `server/src/types.ts`, and `web/` imports it.

### `GET /api/health`

Returns `{ "status": "ok" }`.

### Errors

| Case | Status | Body |
|---|---|---|
| Failed validation | 400 | `{ "error": "Invalid query", "details": [{ "param": "to", "message": "must be on or after from" }] }` |
| Unknown `/api/*` path | 404 | `{ "error": "Not found" }` |
| Unhandled error | 500 | `{ "error": "Internal error" }`. The real error goes to the server log only. |

Error bodies never echo the raw input and never include a stack trace.

## Security

- Every query parameter goes through one zod schema, built from the dataset at startup.
- The cache key space is bounded by validation: 9 service choices × 465 date ranges = 4,185 keys. An attacker cannot grow memory with new keys.
- `helmet` sets security headers. `x-powered-by` is off.
- The API error handlers are registered before the static file handler.
- No secrets, environment files, or user input reach the file system.

## Performance

### Lower bounds

- KPI math cannot cost less than O(1) per service. Running totals reach that bound.
- Returning `m` rows cannot cost less than O(m). The response cache reaches O(1) for repeat keys by storing the finished bytes.

### Complexity

| | Startup | Per request (first time for a key) | Per request (cached key) | Memory |
|---|---|---|---|---|
| Cleaning | O(n log n) | none | none | O(n) |
| Running totals | O(S·D) | O(S) | none | O(S·D) |
| Rows for a range | O(n) | O(m) | none | O(n) |
| Response cache | none | O(m) to serialize and compress | O(1) lookup | at most 4,185 entries, about 20 MB estimated |

Here `n` is 241 input rows, `S` is 8 services, `D` is 30 days, and `m` is the rows in the response.

### Optimizations by phase

| Phase | Change | Expected gain (estimate) | Build it? |
|---|---|---|---|
| 1 | Running totals | KPI math from about 241 operations to 8 per request, about 30× | Yes |
| 1 | Rows indexed by day number | Range lookup in O(1) | Yes |
| 2 | Response cache keyed on `service`, `from`, `to`. It fills on the first request for a key. | Building a response from about 0.1 ms to about 0.002 ms, about 50× | Yes |
| 2 | Brotli, compressed once per cache entry | Unfiltered response from about 30 KB to about 4 KB | Yes |
| 2 | Strong ETag per cache entry, and `Cache-Control: public, max-age=60` | A repeat request returns `304` with no body, or never leaves the browser | Yes |
| 3 | Browser computes KPIs from running totals it downloads once | Filter click from about 1–5 ms to about 0.01 ms, about 100–500× | Only if measurement shows a visible gain. Needs a shared core module. |
| 3 | Faster HTTP server, such as Fastify or uWebSockets.js | Requests per second up about 3–10× | No. uWebSockets.js installs from GitHub, not npm, and replaces Express. It goes in the README as a scale-up note. |

The speedups in this table are estimates written before measuring. [benchmarks.md](benchmarks.md) has the measured results. Running totals came out 4.0 times faster, not 30. The cache halved server CPU per request, from 734 µs to 376 µs, and holds 24 MB. Every other service's alert ratio falls between 0.898 and 1.052, not 0.90 and 1.05.

### Measurement method

- **Load test:** `autocannon -c 50 -d 10` against `/api/dashboard` with no filter and with `?service=search&from=2026-10-01&to=2026-10-30`. Three runs per case, median reported, with requests per second and p99 latency.
- **Math:** a script that calls `summarize` 100,000 times with `performance.now()`, comparing a plain row scan with running totals.
- **Recorded with each result:** Node version, CPU, and the commit hash.
- Each phase is measured before and after. A phase that does not show a measured gain is removed.

## Tests

`dataset.test.ts`, run against the real file:

- The result has 240 rows, 8 services, and 30 days with no gaps.
- 2026-10-19 has exactly one `payments-api` row with 95,398 requests and one `web-gateway` row.
- The duplicate payments-api row for 2026-10-12 is removed.
- The negative search cost becomes `null`, and the cost total skips it.
- Both null p95 values stay null.
- The output is sorted, and an `unsorted` issue is recorded.
- A row with `errors > requests` is dropped as `invalid_row`. This one uses a small fixture.

`summary.test.ts`:

- The running total for any range equals a plain sum over the rows. Checked for every one of the 465 ranges.
- Search is `degrading`, and the other 7 services are `ok`.
- An alert stays the same when the user selects a narrow date range.
- `previous` is `null` when the range starts on `firstDate`.
- `p95Ms` skips null days rather than counting them as 0.

`app.test.ts`:

- The default request returns `200` with the last 7 days.
- An unknown service, a bad date, `from > to`, a date out of range, and `?service=a&service=b` each return `400` with the parameter name.
- An unknown `/api/x` path returns `404` JSON.
- A forced error returns `500` with `{ "error": "Internal error" }` and no stack trace.
- A second identical request with `If-None-Match` returns `304`.

## Build order

Each unit ends with `pnpm typecheck` and `pnpm test` passing, then one commit.

1. Add `zod` and `helmet`. Write `dataset.ts` and `dataset.test.ts`.
2. Write `summary.ts` with running totals and alerts, and `summary.test.ts`.
3. Write `types.ts` and `app.ts` with `/api/dashboard`, validation, and errors. Update `app.test.ts`.
4. Measure the baseline with a plain row scan and no cache.
5. Add the response cache, brotli, and ETag. Measure again.
6. Write the README: how to run, the API with an example, data fixes, measured numbers, and what we would change.
7. Run an adversarial review of the branch for security and correctness, then open the PR.

## Risks

- **The payload grows into one large object.** The type is defined once in `types.ts`, and every field has a UI use.
- **Running totals assume one row per service per day.** The `missing_day` check and the test against plain sums catch a break in that assumption.
- **The 20 MB cache estimate may be wrong.** Step 5 measures memory with `process.memoryUsage()`. If memory exceeds 50 MB, the cache holds summaries only and builds rows on each request.

## What we would change at scale

- Store the data in a database with an index on service and date, and refresh the running totals when data arrives.
- Replace the fixed 1.5× thresholds with a baseline that accounts for day of week.
- Validate data when it is ingested, so bad rows never reach the API.
- Move the KPI math to a shared module so the browser can answer filter changes without a request.
