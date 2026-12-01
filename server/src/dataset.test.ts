import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { loadDataset } from './dataset.ts'
import type { IssueKind } from './types.ts'

const json: unknown = JSON.parse(readFileSync(new URL('../../data/service-usage.json', import.meta.url), 'utf8'))
const dataset = loadDataset(json)

const rowsOn = ({ date, service }: { date: string; service: string }) =>
  dataset.rows.filter((row) => row.date === date && row.service === service)
const issuesOf = (kind: IssueKind) => dataset.issues.filter((issue) => issue.kind === kind)

const rawRow = (overrides: Record<string, unknown>) => ({
  date: '2026-10-01',
  service: 'a',
  region: 'r',
  requests: 10,
  errors: 1,
  p95_ms: 50,
  cost_usd: 1,
  ...overrides,
})

describe('loadDataset on the real file', () => {
  it('has 240 rows, 8 services and 30 days with no gaps', () => {
    expect(dataset.rows).toHaveLength(240)
    expect(dataset.services.map((s) => s.service)).toEqual([
      'auth-api',
      'ledger',
      'media-resize',
      'notifications',
      'payments-api',
      'reports',
      'search',
      'web-gateway',
    ])
    expect(dataset.firstDate).toBe('2026-10-01')
    expect(dataset.lastDate).toBe('2026-10-30')
    expect(dataset.days).toBe(30)
    expect(issuesOf('missing_day')).toEqual([])
    expect(issuesOf('invalid_row')).toEqual([])
    for (const { service } of dataset.services) {
      expect(dataset.rows.filter((row) => row.service === service)).toHaveLength(30)
    }
  })

  it('relabels the 2026-10-19 Payments-API row as web-gateway', () => {
    expect(rowsOn({ date: '2026-10-19', service: 'payments-api' }).map((row) => row.requests)).toEqual([95398])
    expect(rowsOn({ date: '2026-10-19', service: 'web-gateway' }).map((row) => row.requests)).toEqual([588035])
    expect(issuesOf('relabeled')).toMatchObject([{ date: '2026-10-19', service: 'web-gateway' }])
  })

  it('removes the identical payments-api repeat on 2026-10-12', () => {
    expect(rowsOn({ date: '2026-10-12', service: 'payments-api' })).toHaveLength(1)
    expect(issuesOf('duplicate')).toMatchObject([{ date: '2026-10-12', service: 'payments-api' }])
    expect(issuesOf('conflict')).toEqual([])
  })

  it('sets the negative search cost on 2026-10-09 to null', () => {
    expect(rowsOn({ date: '2026-10-09', service: 'search' })).toMatchObject([{ requests: 273809, costUsd: null }])
    expect(issuesOf('negative_cost')).toMatchObject([{ date: '2026-10-09', service: 'search' }])
  })

  it('keeps both missing p95 values null', () => {
    expect(rowsOn({ date: '2026-10-05', service: 'media-resize' })).toMatchObject([{ p95Ms: null }])
    expect(rowsOn({ date: '2026-10-15', service: 'auth-api' })).toMatchObject([{ p95Ms: null }])
    expect(issuesOf('missing_p95')).toMatchObject([
      { date: '2026-10-05', service: 'media-resize' },
      { date: '2026-10-15', service: 'auth-api' },
    ])
  })

  it('sorts rows by date then service and records one unsorted issue', () => {
    const keys = dataset.rows.map((row) => `${row.date} ${row.service}`)
    expect(keys).toEqual(keys.toSorted())
    expect(issuesOf('unsorted')).toHaveLength(1)
  })
})

describe('loadDataset on fixtures', () => {
  it('drops a row with errors above requests as invalid_row', () => {
    const result = loadDataset([
      rawRow({}),
      rawRow({ date: '2026-10-02' }),
      rawRow({ date: '2026-10-02', service: 'b', requests: 10, errors: 11 }),
    ])
    expect(result.rows.map((row) => row.date)).toEqual(['2026-10-01', '2026-10-02'])
    expect(result.issues).toMatchObject([{ kind: 'invalid_row', date: '2026-10-02', service: 'b' }])
  })

  it('keeps the first of two different rows for a day and records the gap it leaves', () => {
    const result = loadDataset([
      rawRow({ requests: 10 }),
      rawRow({ requests: 20 }),
      rawRow({ date: '2026-10-03' }),
    ])
    expect(result.rows.map((row) => [row.date, row.requests])).toEqual([
      ['2026-10-01', 10],
      ['2026-10-03', 10],
    ])
    expect(result.issues).toMatchObject([
      { kind: 'conflict', date: '2026-10-01', service: 'a' },
      { kind: 'missing_day', date: '2026-10-02', service: 'a' },
    ])
  })
})
