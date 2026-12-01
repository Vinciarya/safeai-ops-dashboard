import { readFileSync } from 'node:fs'
import { addDays, loadDataset } from '../src/dataset.ts'
import { buildModel, compareRange, summarize } from '../src/summary.ts'
import type { Kpis, UsageRow } from '../src/types.ts'

type Query = { service: string | undefined; from: string; to: string }

const RUNS = 5
const PASSES = 20

const json: unknown = JSON.parse(readFileSync(new URL('../../data/service-usage.json', import.meta.url), 'utf8'))
const dataset = loadDataset(json)
const model = buildModel(dataset)

function scanKpis(rows: UsageRow[], { service, from, to }: Query): Kpis {
  let requests = 0
  let errors = 0
  let costUsd = 0
  let p95Weighted = 0
  let p95Requests = 0
  for (const row of rows) {
    if (row.date < from || row.date > to) continue
    if (service !== undefined && row.service !== service) continue
    requests += row.requests
    errors += row.errors
    costUsd += row.costUsd ?? 0
    if (row.p95Ms !== null) {
      p95Weighted += row.p95Ms * row.requests
      p95Requests += row.requests
    }
  }
  return {
    requests,
    errors,
    errorRate: requests === 0 ? 0 : errors / requests,
    p95Ms: p95Requests === 0 ? null : p95Weighted / p95Requests,
    costUsd: Math.round(costUsd * 100) / 100,
  }
}

function prefixKpis(query: Query): Kpis {
  return compareRange({ model, ...query }).current
}

const queries: Query[] = [undefined, ...model.services.map((ref) => ref.service)].flatMap((service) =>
  Array.from({ length: model.days }, (_, start) =>
    Array.from({ length: model.days - start }, (_, length) => ({
      service,
      from: addDays({ date: model.firstDate, days: start }),
      to: addDays({ date: model.firstDate, days: start + length }),
    })),
  ).flat(),
)

function close(a: number | null, b: number | null, tolerance: number): boolean {
  if (a === null || b === null) return a === b
  return Math.abs(a - b) <= tolerance
}

const mismatches = queries.filter((query) => {
  const fast = prefixKpis(query)
  const slow = scanKpis(dataset.rows, query)
  return !(
    fast.requests === slow.requests &&
    fast.errors === slow.errors &&
    close(fast.errorRate, slow.errorRate, 1e-12) &&
    close(fast.p95Ms, slow.p95Ms, 1e-6) &&
    close(fast.costUsd, slow.costUsd, 0.011)
  )
}).length

function time(work: (query: Query) => number): { nsPerCall: number; sink: number } {
  let sink = 0
  const start = process.hrtime.bigint()
  for (let pass = 0; pass < PASSES; pass++) {
    for (const query of queries) sink += work(query)
  }
  const elapsed = Number(process.hrtime.bigint() - start)
  return { nsPerCall: elapsed / (PASSES * queries.length), sink }
}

const sides = {
  scan: (query: Query) => scanKpis(dataset.rows, query).requests,
  prefix: (query: Query) => prefixKpis(query).requests,
  summarize: (query: Query) => summarize({ model, ...query }).rows.length,
  summarizeAndStringify: (query: Query) => JSON.stringify(summarize({ model, ...query })).length,
}

time(sides.scan)
time(sides.prefix)

const results: Record<keyof typeof sides, number[]> = { scan: [], prefix: [], summarize: [], summarizeAndStringify: [] }
const sinks: Record<keyof typeof sides, Set<number>> = {
  scan: new Set(),
  prefix: new Set(),
  summarize: new Set(),
  summarizeAndStringify: new Set(),
}

const order: (keyof typeof sides)[] = ['scan', 'prefix', 'summarize', 'summarizeAndStringify']

for (let run = 0; run < RUNS; run++) {
  for (const name of order) {
    const { nsPerCall, sink } = time(sides[name])
    results[name].push(nsPerCall)
    sinks[name].add(sink)
  }
}

function stats(values: number[]) {
  const sorted = values.toSorted((a, b) => a - b)
  return {
    medianNs: Math.round(sorted[Math.floor(sorted.length / 2)] ?? 0),
    minNs: Math.round(sorted[0] ?? 0),
    maxNs: Math.round(sorted.at(-1) ?? 0),
  }
}

process.stdout.write(
  `${JSON.stringify(
    {
      node: process.version,
      queries: queries.length,
      callsPerRun: queries.length * PASSES,
      runs: RUNS,
      mismatches,
      scanAndPrefixAgree: [...sinks.scan].join() === [...sinks.prefix].join(),
      results: Object.fromEntries(Object.entries(results).map(([name, values]) => [name, stats(values)])),
    },
    null,
    2,
  )}\n`,
)
