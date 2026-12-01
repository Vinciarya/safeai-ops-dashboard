import { z } from 'zod'
import type { DataIssue, ServiceRef, UsageRow } from './types.ts'

export type Dataset = {
  firstDate: string
  lastDate: string
  days: number
  services: ServiceRef[]
  rows: UsageRow[]
  issues: DataIssue[]
}

type RowKey = Pick<UsageRow, 'date' | 'service'>

type Correction = {
  match: Pick<UsageRow, 'date' | 'service' | 'region'>
  service: string
  why: string
}

const CORRECTIONS: readonly Correction[] = [
  {
    match: { date: '2026-10-19', service: 'Payments-API', region: 'ap-south-1' },
    service: 'web-gateway',
    why: 'Requests, p95, and cost match web-gateway. web-gateway has no row that day.',
  },
]

const DAY_MS = 86_400_000

const nonBlank = z.string().regex(/\S/, 'must not be blank')

const rowSchema = z
  .object({
    date: z.iso.date(),
    service: nonBlank,
    region: nonBlank,
    requests: z.int().nonnegative(),
    errors: z.int().nonnegative(),
    p95_ms: z.number().nullable(),
    cost_usd: z.number(),
  })
  .refine((row) => row.errors <= row.requests, { path: ['errors'], message: 'must not exceed requests' })
  .transform(
    (row): UsageRow => ({
      date: row.date,
      service: row.service,
      region: row.region,
      requests: row.requests,
      errors: row.errors,
      p95Ms: row.p95_ms,
      costUsd: row.cost_usd,
    }),
  )

const rowLabelSchema = z
  .object({ date: z.string().catch('unknown'), service: z.string().catch('unknown') })
  .catch({ date: 'unknown', service: 'unknown' })

export function dayIndex({ date, firstDate }: { date: string; firstDate: string }): number {
  return (Date.parse(date) - Date.parse(firstDate)) / DAY_MS
}

export function addDays({ date, days }: { date: string; days: number }): string {
  return new Date(Date.parse(date) + days * DAY_MS).toISOString().slice(0, 10)
}

function keyOf(row: RowKey): string {
  return `${row.date}|${row.service}`
}

function compareText(a: string, b: string): number {
  if (a === b) return 0
  return a < b ? -1 : 1
}

function compareRows(a: RowKey, b: RowKey): number {
  return compareText(a.date, b.date) || compareText(a.service, b.service)
}

function findCorrection(row: UsageRow): Correction | undefined {
  return CORRECTIONS.find(
    ({ match }) => match.date === row.date && match.service === row.service && match.region === row.region,
  )
}

export function loadDataset(json: unknown): Dataset {
  const issues: DataIssue[] = []

  const valid = z
    .array(z.unknown())
    .parse(json)
    .flatMap((raw) => {
      const parsed = rowSchema.safeParse(raw)
      if (parsed.success) return [parsed.data]
      const { date, service } = rowLabelSchema.parse(raw)
      const detail = parsed.error.issues.map((issue) => `${issue.path.join('.')} ${issue.message}`).join('; ')
      issues.push({ kind: 'invalid_row', date, service, detail })
      return []
    })

  const corrected = valid.map((row) => {
    const correction = findCorrection(row)
    if (!correction) return row
    issues.push({
      kind: 'relabeled',
      date: row.date,
      service: correction.service,
      detail: `${row.service} relabeled to ${correction.service}. ${correction.why}`,
    })
    return { ...row, service: correction.service }
  })

  const normalized = corrected.map((row) => ({ ...row, service: row.service.trim().toLowerCase() }))

  const firstByKey = new Map<string, UsageRow>()
  for (const row of normalized) {
    const kept = firstByKey.get(keyOf(row))
    if (!kept) {
      firstByKey.set(keyOf(row), row)
      continue
    }
    const identical = JSON.stringify(kept) === JSON.stringify(row)
    issues.push({
      kind: identical ? 'duplicate' : 'conflict',
      date: row.date,
      service: row.service,
      detail: identical ? 'identical row removed' : 'different row for the same day ignored, first row kept',
    })
  }

  const costed = [...firstByKey.values()].map((row) => {
    if (row.costUsd === null || row.costUsd >= 0) return row
    issues.push({
      kind: 'negative_cost',
      date: row.date,
      service: row.service,
      detail: `cost ${row.costUsd} set to null, it may be a refund`,
    })
    return { ...row, costUsd: null }
  })

  for (const row of costed) {
    if (row.p95Ms === null) {
      issues.push({ kind: 'missing_p95', date: row.date, service: row.service, detail: 'p95 missing, left null' })
    }
  }

  const dates = costed.map((row) => row.date).toSorted(compareText)
  const firstDate = dates[0]
  const lastDate = dates.at(-1)
  if (firstDate === undefined || lastDate === undefined) throw new Error('Dataset has no valid rows')
  const days = dayIndex({ date: lastDate, firstDate }) + 1

  const regionByService = new Map<string, string>()
  for (const row of costed) {
    if (!regionByService.has(row.service)) regionByService.set(row.service, row.region)
  }
  const services = [...regionByService]
    .map(([service, region]) => ({ service, region }))
    .toSorted((a, b) => compareText(a.service, b.service))

  const present = new Set(costed.map(keyOf))
  for (const { service } of services) {
    for (let day = 0; day < days; day++) {
      const date = addDays({ date: firstDate, days: day })
      if (!present.has(keyOf({ date, service }))) {
        issues.push({ kind: 'missing_day', date, service, detail: 'no row for this day' })
      }
    }
  }

  const firstOutOfOrder = costed.find((row, i) => {
    const previous = costed[i - 1]
    return previous !== undefined && compareRows(previous, row) > 0
  })
  if (firstOutOfOrder) {
    issues.push({
      kind: 'unsorted',
      date: firstOutOfOrder.date,
      service: firstOutOfOrder.service,
      detail: 'input was not sorted by date and service, rows sorted',
    })
  }

  return { firstDate, lastDate, days, services, rows: costed.toSorted(compareRows), issues }
}
