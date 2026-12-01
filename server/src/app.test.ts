import { readFileSync } from 'node:fs'
import request from 'supertest'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createApp } from './app.ts'
import { loadDataset } from './dataset.ts'
import { buildModel } from './summary.ts'

const json: unknown = JSON.parse(readFileSync(new URL('../../data/service-usage.json', import.meta.url), 'utf8'))
const model = buildModel(loadDataset(json))
const app = createApp(model)

afterEach(() => {
  vi.restoreAllMocks()
})

describe('GET /api/health', () => {
  it('returns ok', async () => {
    const res = await request(app).get('/api/health')
    expect(res.status).toBe(200)
    expect(res.body).toEqual({ status: 'ok' })
  })
})

describe('GET /api/dashboard', () => {
  it('returns the last 7 days of all services by default', async () => {
    const res = await request(app).get('/api/dashboard')
    expect(res.status).toBe(200)
    expect(res.body.dataRange).toEqual({ from: '2026-10-01', to: '2026-10-30' })
    expect(res.body.range).toEqual({ from: '2026-10-24', to: '2026-10-30' })
    expect(res.body.previousRange).toEqual({ from: '2026-10-17', to: '2026-10-23' })
    expect(res.body.services).toHaveLength(8)
    expect(res.body.rows).toHaveLength(56)
    expect(res.body.byService).toHaveLength(8)
    expect(res.body.byService[0]).toMatchObject({ service: 'search', region: 'ap-southeast-1', status: 'degrading' })
    expect(res.body.alerts).toMatchObject([
      { service: 'search', reasons: ['error rate 0.84% to 2.70%', 'avg p95 336 ms to 1105 ms'] },
    ])
    expect(res.body.issues).toContainEqual(expect.objectContaining({ kind: 'duplicate', date: '2026-10-12' }))
  })

  it('narrows rows, KPIs and services to one service and range', async () => {
    const res = await request(app).get('/api/dashboard?service=search&from=2026-10-01&to=2026-10-30')
    expect(res.status).toBe(200)
    expect(res.body.previousRange).toBeNull()
    expect(res.body.kpis.previous).toBeNull()
    expect(res.body.byService).toMatchObject([{ service: 'search', previous: null }])
    expect(res.body.rows).toHaveLength(30)
    expect(res.body.rows).toContainEqual(expect.objectContaining({ date: '2026-10-24', requests: 153958 }))
  })

  it('sets security headers and hides the framework', async () => {
    const res = await request(app).get('/api/dashboard')
    expect(res.headers['x-powered-by']).toBeUndefined()
    expect(res.headers['x-content-type-options']).toBe('nosniff')
  })

  it.each([
    { query: 'service=nope', param: 'service', raw: 'nope' },
    { query: 'from=2026-02-30', param: 'from', raw: '2026-02-30' },
    { query: 'from=2026-10-30&to=2026-10-01', param: 'to', raw: '2026-10-01' },
    { query: 'to=2026-11-15', param: 'to', raw: '2026-11-15' },
    { query: 'service=a&service=b', param: 'service', raw: '"a"' },
  ])('rejects $query with 400 naming $param', async ({ query, param, raw }) => {
    const res = await request(app).get(`/api/dashboard?${query}`)
    expect(res.status).toBe(400)
    expect(res.body.error).toBe('Invalid query')
    expect(res.body.details).toContainEqual(expect.objectContaining({ param }))
    expect(res.text).not.toContain(raw)
  })

  it('says to must be on or after from', async () => {
    const res = await request(app).get('/api/dashboard?from=2026-10-30&to=2026-10-01')
    expect(res.body).toEqual({ error: 'Invalid query', details: [{ param: 'to', message: 'must be on or after from' }] })
  })

  it('ignores unknown parameters', async () => {
    const res = await request(app).get('/api/dashboard?extra=1')
    expect(res.status).toBe(200)
  })
})

describe('GET /api/dashboard caching', () => {
  it('lets browsers reuse the response for 60 seconds', async () => {
    const res = await request(app).get('/api/dashboard')
    expect(res.headers['cache-control']).toBe('public, max-age=60')
    expect(res.headers['vary']).toBe('Accept-Encoding')
  })

  it('answers a matching If-None-Match with 304 and no body', async () => {
    const first = await request(app).get('/api/dashboard').set('Accept-Encoding', 'identity')
    const again = await request(app)
      .get('/api/dashboard')
      .set('Accept-Encoding', 'identity')
      .set('If-None-Match', first.headers['etag'] ?? '')
    expect(again.status).toBe(304)
    expect(again.text).toBe('')
  })

  it('sends brotli to clients that accept it, decoding to the same JSON', async () => {
    const plain = await request(app).get('/api/dashboard').set('Accept-Encoding', 'identity')
    const compressed = await request(app).get('/api/dashboard').set('Accept-Encoding', 'br')
    expect(compressed.headers['content-encoding']).toBe('br')
    expect(compressed.headers['etag']).not.toBe(plain.headers['etag'])
    expect(compressed.body).toEqual(plain.body)
    expect(Number(compressed.headers['content-length'])).toBeLessThan(plain.text.length / 3)
  })

  it('gives the default range and the same explicit range one ETag', async () => {
    const implicit = await request(app).get('/api/dashboard').set('Accept-Encoding', 'identity')
    const explicit = await request(app)
      .get('/api/dashboard?from=2026-10-24&to=2026-10-30')
      .set('Accept-Encoding', 'identity')
    expect(explicit.headers['etag']).toBe(implicit.headers['etag'])
  })

  it('gives different queries different ETags', async () => {
    const all = await request(app).get('/api/dashboard').set('Accept-Encoding', 'identity')
    const search = await request(app).get('/api/dashboard?service=search').set('Accept-Encoding', 'identity')
    expect(search.headers['etag']).not.toBe(all.headers['etag'])
  })
})

describe('errors', () => {
  it('returns 404 JSON for an unknown /api path', async () => {
    const res = await request(app).get('/api/x')
    expect(res.status).toBe(404)
    expect(res.body).toEqual({ error: 'Not found' })
  })

  it('returns 500 without a stack trace and logs the real error', async () => {
    const log = vi.spyOn(process.stderr, 'write').mockImplementation(() => true)
    const res = await request(createApp({ ...model, totals: new Map() })).get('/api/dashboard')
    expect(res.status).toBe(500)
    expect(res.body).toEqual({ error: 'Internal error' })
    expect(log).toHaveBeenCalledWith(expect.stringContaining('No running totals'))
  })
})
