import { addDays, dayIndex, type Dataset } from './dataset.ts'
import type {
  Alert,
  Comparison,
  DashboardResponse,
  DataIssue,
  Kpis,
  ServiceRef,
  ServiceStatus,
  ServiceSummary,
  UsageRow,
} from './types.ts'

type Totals = {
  requests: number
  errors: number
  costUsd: number
  p95Weighted: number
  p95Requests: number
}

export type Model = {
  firstDate: string
  lastDate: string
  days: number
  services: ServiceRef[]
  rowsByService: Map<string, (UsageRow | null)[]>
  totals: Map<string, Totals[]>
  issues: DataIssue[]
  alerts: Alert[]
}

type Threshold = {
  metric: keyof Pick<Kpis, 'errorRate' | 'p95Ms'>
  label: string
  ratio: number
  minIncrease: number
  format: (value: number) => string
}

const ALL_SERVICES = 'all'

const ALERT_WINDOW_DAYS = 7

const STATUS_RANK: Record<ServiceStatus, number> = { degrading: 0, ok: 1 }

const THRESHOLDS: readonly Threshold[] = [
  {
    metric: 'errorRate',
    label: 'error rate',
    ratio: 1.5,
    minIncrease: 0.005,
    format: (rate) => `${(rate * 100).toFixed(2)}%`,
  },
  {
    metric: 'p95Ms',
    label: 'avg p95',
    ratio: 1.5,
    minIncrease: 100,
    format: (ms) => `${Math.round(ms)} ms`,
  },
]

const ZERO: Totals = { requests: 0, errors: 0, costUsd: 0, p95Weighted: 0, p95Requests: 0 }

function plusRow(totals: Totals, row: UsageRow): Totals {
  const p95Requests = row.p95Ms === null ? 0 : row.requests
  return {
    requests: totals.requests + row.requests,
    errors: totals.errors + row.errors,
    costUsd: totals.costUsd + (row.costUsd ?? 0),
    p95Weighted: totals.p95Weighted + (row.p95Ms ?? 0) * p95Requests,
    p95Requests: totals.p95Requests + p95Requests,
  }
}

function accumulate(rowsByDay: UsageRow[][]): Totals[] {
  let running = ZERO
  return rowsByDay.map((rows) => {
    running = rows.reduce(plusRow, running)
    return running
  })
}

function cumulativeAt(cumulative: Totals[], day: number): Totals {
  if (day < 0) return ZERO
  const totals = cumulative[day]
  if (!totals) throw new RangeError(`Day ${day} is outside the dataset`)
  return totals
}

function windowKpis({ cumulative, from, to }: { cumulative: Totals[]; from: number; to: number }): Kpis {
  const end = cumulativeAt(cumulative, to)
  const start = cumulativeAt(cumulative, from - 1)
  const requests = end.requests - start.requests
  const errors = end.errors - start.errors
  const p95Requests = end.p95Requests - start.p95Requests
  return {
    requests,
    errors,
    errorRate: requests === 0 ? 0 : errors / requests,
    p95Ms: p95Requests === 0 ? null : (end.p95Weighted - start.p95Weighted) / p95Requests,
    costUsd: Math.round((end.costUsd - start.costUsd) * 100) / 100,
  }
}

function compareWindows({ cumulative, from, to }: { cumulative: Totals[]; from: number; to: number }): Comparison {
  const length = to - from + 1
  return {
    current: windowKpis({ cumulative, from, to }),
    previous: from - length < 0 ? null : windowKpis({ cumulative, from: from - length, to: from - 1 }),
  }
}

function degradationReasons({ current, previous }: { current: Kpis; previous: Kpis }): string[] {
  return THRESHOLDS.flatMap(({ metric, label, ratio, minIncrease, format }) => {
    const now = current[metric]
    const before = previous[metric]
    if (now === null || before === null) return []
    if (now < ratio * before || now - before < minIncrease) return []
    return [`${label} ${format(before)} to ${format(now)}`]
  })
}

function totalsFor({ totals, service }: { totals: Map<string, Totals[]>; service: string }): Totals[] {
  const cumulative = totals.get(service)
  if (!cumulative) throw new Error(`No running totals for ${service}`)
  return cumulative
}

export function buildModel(dataset: Dataset): Model {
  const { firstDate, lastDate, days, services, rows, issues } = dataset
  const rowsByService = new Map(
    services.map(({ service }): [string, (UsageRow | null)[]] => {
      const slots = Array.from({ length: days }, (): UsageRow | null => null)
      for (const row of rows) {
        if (row.service === service) slots[dayIndex({ date: row.date, firstDate })] = row
      }
      return [service, slots]
    }),
  )

  const totals = new Map<string, Totals[]>([
    [
      ALL_SERVICES,
      accumulate(Array.from({ length: days }, (_, day) => [...rowsByService.values()].flatMap((slots) => slots[day] ?? []))),
    ],
    ...[...rowsByService].map(([service, slots]): [string, Totals[]] => [
      service,
      accumulate(slots.map((row) => (row ? [row] : []))),
    ]),
  ])

  const alerts = services.flatMap(({ service, region }): Alert[] => {
    const { current, previous } = compareWindows({
      cumulative: totalsFor({ totals, service }),
      from: days - ALERT_WINDOW_DAYS,
      to: days - 1,
    })
    if (!previous) return []
    const reasons = degradationReasons({ current, previous })
    return reasons.length === 0 ? [] : [{ service, region, reasons, current, previous }]
  })

  return { firstDate, lastDate, days, services, rowsByService, totals, issues, alerts }
}

export function compareRange({
  model,
  service,
  from,
  to,
}: {
  model: Model
  service?: string
  from: string
  to: string
}): Comparison {
  return compareWindows({
    cumulative: totalsFor({ totals: model.totals, service: service ?? ALL_SERVICES }),
    from: dayIndex({ date: from, firstDate: model.firstDate }),
    to: dayIndex({ date: to, firstDate: model.firstDate }),
  })
}

export function summarize({
  model,
  service,
  from,
  to,
}: {
  model: Model
  service?: string
  from: string
  to: string
}): DashboardResponse {
  const fromDay = dayIndex({ date: from, firstDate: model.firstDate })
  const toDay = dayIndex({ date: to, firstDate: model.firstDate })
  const previousFrom = fromDay - (toDay - fromDay + 1)
  const selected = model.services.filter((ref) => service === undefined || ref.service === service)
  const degrading = new Set(model.alerts.map((alert) => alert.service))

  const byService = selected
    .map(
      (ref): ServiceSummary => ({
        ...ref,
        ...compareRange({ model, service: ref.service, from, to }),
        status: degrading.has(ref.service) ? 'degrading' : 'ok',
      }),
    )
    .toSorted((a, b) => STATUS_RANK[a.status] - STATUS_RANK[b.status] || b.current.errorRate - a.current.errorRate)

  const rows = Array.from({ length: toDay - fromDay + 1 }, (_, offset) =>
    selected.flatMap((ref) => model.rowsByService.get(ref.service)?.[fromDay + offset] ?? []),
  ).flat()

  return {
    dataRange: { from: model.firstDate, to: model.lastDate },
    range: { from, to },
    previousRange:
      previousFrom < 0
        ? null
        : { from: addDays({ date: model.firstDate, days: previousFrom }), to: addDays({ date: from, days: -1 }) },
    services: model.services,
    kpis: compareRange({ model, service, from, to }),
    byService,
    rows,
    alerts: model.alerts,
    issues: model.issues,
  }
}
