# Benchmarks

Baseline for `GET /api/dashboard` before any response cache, measured on 2026-12-02.

## Verdict

- The endpoint serves a median of 2,414 requests per second at 50 connections. One CPU core limits it.
- Running totals compute KPIs 4.0 times faster than a plain row scan. The spec estimated 30 times. Our own code uses 12% of the server's CPU, so this speedup moves the end-to-end number by at most about 12%.
- Express on this machine tops out near 5,000 requests per second for an empty response. A cache can make the dashboard at most about 2 times faster, not 100 times.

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

## What this means for the cache step

The cache would skip our code, `JSON.stringify`, ETag hashing and zod for repeat queries. Those are about 35% of the CPU. Removing 35% allows at most 1 / 0.65, about 1.5 times more requests per second. The health endpoint, at about 2 times the dashboard, is the practical ceiling while Express handles the sockets.

## Rerun

```text
pnpm --filter server bench
NODE_ENV=production pnpm --filter server start
pnpm dlx autocannon@8 -c 50 -d 8 http://localhost:3000/api/dashboard
pnpm test:api
```
