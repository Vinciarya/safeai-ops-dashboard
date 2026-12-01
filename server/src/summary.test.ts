import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { loadDataset } from './dataset.ts'
import { buildModel, compareRange, summarize } from './summary.ts'
import type { Kpis } from './types.ts'

const json: unknown = JSON.parse(readFileSync(new URL('../../data/service-usage.json', import.meta.url), 'utf8'))
const dataset = loadDataset(json)
const model = buildModel(dataset)

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0)

function plainKpis({ service, from, to }: { service?: string; from: string; to: string }): Kpis {
  const rows = dataset.rows.filter(
    (row) => (service === undefined || row.service === service) && row.date >= from && row.date <= to,
  )
  const requests = sum(rows.map((row) => row.requests))
  const errors = sum(rows.map((row) => row.errors))
  const timed = rows.flatMap((row) => (row.p95Ms === null ? [] : [{ p95Ms: row.p95Ms, requests: row.requests }]))
  const timedRequests = sum(timed.map((row) => row.requests))
  return {
    requests,
    errors,
    errorRate: errors / requests,
    p95Ms: timedRequests === 0 ? null : sum(timed.map((row) => row.p95Ms * row.requests)) / timedRequests,
    costUsd: sum(rows.map((row) => row.costUsd ?? 0)),
  }
}

describe('compareRange', () => {
  it('matches a plain sum over the rows for every one of the 465 ranges', () => {
    const dates = [...new Set(dataset.rows.map((row) => row.date))]
    const ranges = dates.flatMap((from) => dates.filter((to) => to >= from).map((to) => ({ from, to })))
    expect(ranges).toHaveLength(465)
    for (const service of [undefined, ...model.services.map((ref) => ref.service)]) {
      for (const { from, to } of ranges) {
        const actual = compareRange({ model, service, from, to }).current
        const expected = plainKpis({ service, from, to })
        expect(actual.requests).toBe(expected.requests)
        expect(actual.errors).toBe(expected.errors)
        expect(actual.errorRate).toBeCloseTo(expected.errorRate, 12)
        expect(actual.costUsd).toBeCloseTo(expected.costUsd, 2)
        if (expected.p95Ms === null) expect(actual.p95Ms).toBeNull()
        else expect(actual.p95Ms).toBeCloseTo(expected.p95Ms, 6)
      }
    }
  })

  it('returns null previous when the range starts on the first date', () => {
    expect(compareRange({ model, from: '2026-10-01', to: '2026-10-07' }).previous).toBeNull()
    expect(compareRange({ model, from: '2026-10-08', to: '2026-10-14' }).previous).toMatchObject({
      requests: plainKpis({ from: '2026-10-01', to: '2026-10-07' }).requests,
    })
  })

  it('skips null p95 days rather than counting them as 0', () => {
    const p95 = (from: string, to: string) => compareRange({ model, service: 'auth-api', from, to }).current.p95Ms
    expect(p95('2026-10-15', '2026-10-15')).toBeNull()
    expect(p95('2026-10-14', '2026-10-16')).toBeCloseTo((92 * 192331 + 102 * 164220) / (192331 + 164220), 9)
  })

  it('leaves the nulled negative search cost out of the cost total', () => {
    const { current } = compareRange({ model, service: 'search', from: '2026-10-08', to: '2026-10-10' })
    expect(current.costUsd).toBe(204.81)
  })
})

describe('alerts', () => {
  it('flags search as the only degrading service', () => {
    expect(model.alerts.map(({ service, region, reasons }) => ({ service, region, reasons }))).toEqual([
      { service: 'search', region: 'ap-southeast-1', reasons: ['error rate 0.84% to 2.70%', 'avg p95 336 ms to 1105 ms'] },
    ])
  })

  it('stays the same when the user selects a narrow date range', () => {
    const narrow = summarize({ model, from: '2026-10-02', to: '2026-10-02' })
    expect(narrow.alerts).toEqual(model.alerts)
    expect(narrow.byService.find((summary) => summary.service === 'search')?.status).toBe('degrading')
    expect(narrow.byService.filter((summary) => summary.status === 'ok')).toHaveLength(7)
  })

  it('keeps every other service between 0.90 and 1.05 of its previous week', () => {
    for (const { service } of model.services.filter((ref) => ref.service !== 'search')) {
      const { current, previous } = compareRange({ model, service, from: '2026-10-24', to: '2026-10-30' })
      if (!previous || current.p95Ms === null || previous.p95Ms === null) expect.unreachable()
      for (const ratio of [current.errorRate / previous.errorRate, current.p95Ms / previous.p95Ms]) {
        expect(Number(ratio.toFixed(2))).toBeGreaterThanOrEqual(0.9)
        expect(Number(ratio.toFixed(2))).toBeLessThanOrEqual(1.05)
      }
    }
  })
})
