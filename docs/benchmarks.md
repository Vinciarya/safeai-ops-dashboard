# Benchmarks

Measurements for `GET /api/dashboard`, taken on 2026-12-02.

## Verdict

- The response cache halves the server CPU each request costs: a median of 734 µs before and 376 µs after. The baseline load test put the endpoint at a median of 2,414 requests per second at 50 connections, bound by one CPU core.
- Running totals compute KPIs 4.0 times faster than a plain row scan. The spec estimated 30 times.
- Brotli cuts each default response from 12,212 to 2,797 bytes on the wire.
- The cache holds 24 MB with all 4,185 keys filled.
- Express on this machine tops out near 5,000 requests per second for an empty response. The data does not support a 100 times speedup with Express in front.

## Response cache, before and after

The old side is commit `36c42d8` with no cache. The new side is commit `492accd` with the cache. Both ran at the same time on ports 3001 and 3000 with `NODE_ENV=production`, and the runs alternate old, new, old, new.

### Server CPU per request

Server process CPU time divided by requests served, over 6-second runs with `autocannon -c 50`. Machine load was 70% from other apps, so this measure is steadier than requests per second.

| Side | Median, µs per request | Range | Runs |
|---|---|---|---|
| Old, no cache | 734 | 601 to 903 | 5 |
| New, cache | 376 | 333 to 476 | 4. One run lost its autocannon output. |

The ranges do not overlap. Errors and non-2xx responses were 0 on every run.

### Throughput by scenario

`server/bench/load.sh` runs 5 alternating runs per side and scenario. The absolute numbers are lower than the baseline below because the machine was busier, so compare sides, not runs.

| Scenario | Old requests per second, median | New requests per second, median | Bytes per response, old to new | Status codes |
|---|---|---|---|---|
| Plain JSON | 1,127 | 2,340 | 12,212 to 12,279 | all 200 |
| `Accept-Encoding: br` | 1,139 | 2,228 | 12,212 to 2,797 | all 200 |
| Reload with `If-None-Match` | 1,288 | 2,023 | 820 to 887 | all 304 |

### Why 2 times and not the 1.5 times predicted

The baseline profile counted native `JSON.stringify` work, string to UTF-8 conversion and garbage collection under "Node runtime". The cache removes those too, so the 35% share of CPU the prediction used was too low. The result is still under the ceiling: the health endpoint costs about 200 µs per request, and the cached dashboard costs 376 µs.

### Memory

| Measure | Value |
|---|---|
| Bytes held with all 4,185 keys filled | 19.4 MB JSON and 4.6 MB brotli, 24 MB in total |
| Process working set after filling every key | grew 98 MB, which includes garbage the runtime had not collected |

### Brotli quality

| Quality | Compress time per new key | Brotli bytes for all keys | Ratio |
|---|---|---|---|
| 11 | 13.98 ms | 3.8 MB | 5.1 |
| 5 | 2.40 ms | 4.3 MB | 4.5 |
| 4 | 0.42 ms | 4.6 MB | 4.2 |

The cache uses quality 4. The first request for a key costs 0.42 ms of compression instead of 14 ms, and the output is 21% larger.

### Independent rerun

A second run of the same comparison, on fresh servers started with `NODE_ENV=production`, gave the same answer. Machine load was 58%.

| Measure | Old | New | Runs per side |
|---|---|---|---|
| Server CPU per request, median | 734 µs, range 596 to 995 | 346 µs, range 268 to 586 | 5, alternating |
| Plain JSON requests per second, median | 1,261 | 2,227 | 5, alternating |
| Pairs where new beat old | | 15 of 15 across all three scenarios | |

The per-run ratio of requests per second ranged from 1.15 to 3.06 times. That spread is machine noise, so the CPU per request is the number to quote.

### Limiter after the cache

From `node --cpu-prof` during a separate, unreported 8-second run on each side, as a share of busy CPU time:

| Part | Old | New |
|---|---|---|
| Node HTTP and socket writes | 40% | 56% |
| Express, including `res.json` and `JSON.stringify` | 19% | 9% |
| Our code in `src/` | 10% | 5% |
| ETag hashing | 5% | 0.1% |
| zod query validation | 2.5% | 2.7% |

Node's socket writes now limit the endpoint. `writev` costs about 170 µs per request on the old side and about 93 µs on the new side for the same bytes. The old side passes a string to `res.send`, so Node encodes 11 KB to UTF-8 inside each write. The new side writes a stored Buffer. This explains part of the gain the earlier prediction missed. It is inferred from the profile, not measured on its own.

### Checklist for the cache result

| Question | Answer |
|---|---|
| Why not double? | Socket writes in Node limit the new side at 56% of CPU. Each server held about one full core during the runs. |
| Was it tuned? | Both sides ran with `NODE_ENV=production`, warmed for 2 to 3 seconds, from their own commits with their own installs. |
| Did it break limits? | No. 2,227 requests per second at 12.3 KB is 27 MB per second over loopback. The cached dashboard still costs more CPU than the empty health endpoint. |
| Did it error? | 0 errors and 0 timeouts in every run. Every response was 200, or 304 in the reload scenario. |
| Does it reproduce? | Two independent sets of alternating runs gave 376 µs and 346 µs per request against 734 µs. The ranges did not overlap in either set. |
| Does it matter? | For one person opening the page each morning, no. A request already took under 1 ms. The gain matters only under concurrent load, and brotli cuts the bytes a slow network carries by 77%. |
| Did it even happen? | Old and new returned the same 11,332-byte body. Bytes per response matched the body plus headers. 4,185 distinct queries all returned 200, and the unit tests and the Postman collection pass against the cached server. |

## Baseline before the cache

## Machine

| | |
|---|---|
| CPU | AMD Ryzen 7 3700U, 4 cores, 8 threads |
| Memory | 13.9 GB, 5.9 GB free |
| Node | v24.15.0, `NODE_ENV=production`, run through tsx |
| Background load | 33% before the runs, from Chrome, OneDrive and other apps. Runs alternate between sides so both see the same noise. |

## Load test

Command: `autocannon -c 50 -d 8` against a server started with `NODE_ENV=production pnpm --filter server start`. A 3-second warmup ran first. Runs alternate between `/api/health` and `/api/dashboard`.

| Endpoint | Requests per second, median of 5 | Range | p50 latency, median | p99 latency, median | Errors, non-2xx, timeouts |
|---|---|---|---|---|---|
| `/api/health` | 5,071 | 4,374 to 5,683 | 9 ms | 16 ms | 0 |
| `/api/dashboard` | 2,414 | 2,206 to 2,886 | 19 ms | 32 ms | 0 |

The p50 latency comes from queueing. Fifty connections against 2,414 requests per second leave each request about 20 ms in line. One request alone takes about 0.4 ms of server CPU.

### Checks

- **Work happened.** Each dashboard response carried 12,212 bytes: an 11,332-byte body plus headers. The Postman collection passed all 49 assertions on the same server right after the load runs.
- **Limits.** 2,414 requests per second times 12.2 KB is 29 MB per second over loopback, far below its bandwidth.
- **Load generator.** The server process used 9.2 seconds of CPU during an 8-second run, so it held one full core. Node runs JavaScript on one thread, so the server is the limiter and autocannon is not.

### Where the CPU goes

From `node --cpu-prof` during a separate, unreported run, as a share of busy CPU time:

| Share | Part |
|---|---|
| 48% | Node HTTP and socket writes. `writev` alone is 16%. |
| 21% | Express, mostly `res.json` and `JSON.stringify` at 16% |
| 12% | Our code in `src/` |
| 6% | ETag hashing with `crypto` |
| 2% | zod query validation |

## Micro benchmark

Command: `pnpm --filter server bench`. Each run times all 4,185 possible queries (9 service choices and 465 date ranges) 20 times. The four sides alternate inside each run.

| Side | Median per call, 5 runs | Range |
|---|---|---|
| Plain row scan for KPIs | 3,140 ns | 2,964 to 3,704 ns |
| Running totals for KPIs | 794 ns | 781 to 940 ns |
| Full `summarize` | 12,959 ns | 11,950 to 13,242 ns |
| `summarize` and `JSON.stringify` | 33,345 ns | 32,295 to 36,213 ns |

- **Correctness.** Running totals matched the plain scan on all 4,185 queries, and both sides produced the same checksum.
- **Why 4 times and not 30 times.** This is inferred, not profiled. Running totals still parse two dates and build result objects on each call. Those fixed costs outweigh the eight subtractions.

## Rerun

```text
pnpm --filter server bench
NODE_ENV=production pnpm --filter server start
pnpm dlx autocannon@8 -c 50 -d 8 http://localhost:3000/api/dashboard
OLD_URL=http://localhost:3001 NEW_URL=http://localhost:3000 bash server/bench/load.sh
pnpm test:api
```

For `load.sh`, start a second server from the commit you want to compare against with `PORT=3001`.
