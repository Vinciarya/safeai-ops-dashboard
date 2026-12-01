import type { DashboardResponse } from '../../../server/src/types.ts'
import type { Day } from './charts'

export type View = 'dashboard' | 'services' | 'fixes'

export type Period = '7' | '14' | '30'

export const PERIODS: { id: Period; label: string; days: number }[] = [
  { id: '7', label: '7 days', days: 7 },
  { id: '14', label: '14 days', days: 14 },
  { id: '30', label: '30 days', days: 30 },
]

export function dailySeries(data: DashboardResponse, service?: string): Day[] {
  const byDate = new Map<string, Day & { p95Weighted: number; p95Requests: number }>()
  for (const row of data.rows) {
    if (service && row.service !== service) continue
    const day = byDate.get(row.date) ?? { date: row.date, requests: 0, errors: 0, errorRate: 0, p95: null, costUsd: 0, p95Weighted: 0, p95Requests: 0 }
    day.requests += row.requests
    day.errors += row.errors
    day.costUsd += row.costUsd ?? 0
    if (row.p95Ms !== null) {
      day.p95Weighted += row.p95Ms * row.requests
      day.p95Requests += row.requests
    }
    byDate.set(row.date, day)
  }
  return [...byDate.values()].map(({ p95Weighted, p95Requests, ...day }) => ({
    ...day,
    errorRate: day.requests ? day.errors / day.requests : 0,
    p95: p95Requests ? p95Weighted / p95Requests : null,
  }))
}
