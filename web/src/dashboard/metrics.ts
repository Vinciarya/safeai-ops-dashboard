import type { Kpis, UsageRow } from '../../../server/src/types.ts'

export type MetricKey = 'errorRate' | 'p95Ms' | 'requests' | 'costUsd'

export type Verdict = 'worse' | 'better' | 'flat' | 'none'

type Metric = {
  label: string
  format: (value: number) => string
  formatDelta: (now: number, before: number) => string
  isFlat: (now: number, before: number) => boolean
  higherIsWorse: boolean
}

const relative = (now: number, before: number) => {
  if (before === 0) return 'new'
  const change = ((now - before) / before) * 100
  return `${change >= 0 ? '+' : '−'}${Math.abs(change).toFixed(Math.abs(change) < 10 ? 1 : 0)}%`
}

const relativeFlat = (now: number, before: number) => before !== 0 && Math.abs((now - before) / before) < 0.0005

export const formatPercent = (rate: number) => `${(rate * 100).toFixed(2)}%`
export const formatMs = (ms: number) => `${Math.round(ms).toLocaleString('en-US')} ms`
export const formatDollars = (usd: number) => `$${Math.round(usd).toLocaleString('en-US')}`
export const formatCount = (n: number) =>
  n >= 1_000_000 ? `${(n / 1_000_000).toFixed(2)}M` : n >= 1_000 ? `${(n / 1_000).toFixed(1)}K` : `${n}`

export const METRICS: Record<MetricKey, Metric> = {
  errorRate: {
    label: 'Error rate',
    format: formatPercent,
    formatDelta: (now, before) => {
      const points = (now - before) * 100
      return `${points >= 0 ? '+' : '−'}${Math.abs(points).toFixed(2)} pt`
    },
    isFlat: (now, before) => Math.abs((now - before) * 100) < 0.005,
    higherIsWorse: true,
  },
  p95Ms: { label: 'Avg daily p95', format: formatMs, formatDelta: relative, isFlat: relativeFlat, higherIsWorse: true },
  requests: { label: 'Requests', format: formatCount, formatDelta: relative, isFlat: relativeFlat, higherIsWorse: false },
  costUsd: { label: 'Cost', format: formatDollars, formatDelta: relative, isFlat: relativeFlat, higherIsWorse: true },
}

export const METRIC_KEYS: MetricKey[] = ['errorRate', 'p95Ms', 'requests', 'costUsd']

export type Direction = 'up' | 'down' | 'none'

export function compare({ key, now, before }: { key: MetricKey; now: number | null; before: number | null }): {
  verdict: Verdict
  direction: Direction
  text: string
} {
  if (now === null || before === null) return { verdict: 'none', direction: 'none', text: 'No earlier period' }
  const metric = METRICS[key]
  if (metric.isFlat(now, before)) return { verdict: 'flat', direction: 'none', text: 'No change' }
  const up = now > before
  const verdict: Verdict = metric.higherIsWorse ? (up ? 'worse' : 'better') : 'flat'
  return { verdict, direction: up ? 'up' : 'down', text: metric.formatDelta(now, before) }
}

export function rowValue(key: MetricKey, row: UsageRow): number | null {
  if (key === 'errorRate') return row.requests === 0 ? null : row.errors / row.requests
  if (key === 'p95Ms') return row.p95Ms
  if (key === 'requests') return row.requests
  return row.costUsd
}

export function dailyKpis(rows: UsageRow[]): { date: string; kpis: Kpis }[] {
  const byDate = new Map<string, { requests: number; errors: number; costUsd: number; p95Weighted: number; p95Requests: number }>()
  for (const row of rows) {
    const day = byDate.get(row.date) ?? { requests: 0, errors: 0, costUsd: 0, p95Weighted: 0, p95Requests: 0 }
    day.requests += row.requests
    day.errors += row.errors
    day.costUsd += row.costUsd ?? 0
    if (row.p95Ms !== null) {
      day.p95Weighted += row.p95Ms * row.requests
      day.p95Requests += row.requests
    }
    byDate.set(row.date, day)
  }
  return [...byDate].map(([date, day]) => ({
    date,
    kpis: {
      requests: day.requests,
      errors: day.errors,
      errorRate: day.requests === 0 ? 0 : day.errors / day.requests,
      p95Ms: day.p95Requests === 0 ? null : day.p95Weighted / day.p95Requests,
      costUsd: day.costUsd,
    },
  }))
}

export function shortDate(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
}

export function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10)
}
