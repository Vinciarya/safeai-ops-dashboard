import express, { type ErrorRequestHandler } from 'express'
import helmet from 'helmet'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { brotliCompressSync, constants } from 'node:zlib'
import { z } from 'zod'
import { addDays } from './dataset.ts'
import { summarize, type Model } from './summary.ts'

type Encoded = { bytes: Buffer; etag: string }

type CachedBody = { identity: Encoded; brotli: Encoded }

const webDist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../web/dist')

const DEFAULT_RANGE_DAYS = 7

const CACHE_CONTROL = 'public, max-age=60'

const BROTLI_QUALITY = 4

function withEtag(bytes: Buffer): Encoded {
  return { bytes, etag: `"${createHash('sha256').update(bytes).digest('base64url')}"` }
}

function encodeBody(value: unknown): CachedBody {
  const identity = Buffer.from(JSON.stringify(value))
  return {
    identity: withEtag(identity),
    brotli: withEtag(brotliCompressSync(identity, { params: { [constants.BROTLI_PARAM_QUALITY]: BROTLI_QUALITY } })),
  }
}

function dashboardQuerySchema(model: Model) {
  const { firstDate, lastDate } = model
  const date = z.iso
    .date({ error: 'must be a YYYY-MM-DD date' })
    .refine((value) => value >= firstDate && value <= lastDate, {
      error: `must be between ${firstDate} and ${lastDate}`,
    })

  return z
    .object({
      service: z.enum(model.services.map((ref) => ref.service), { error: 'must be one known service' }).optional(),
      from: date.optional(),
      to: date.optional(),
    })
    .transform(({ service, from, to = lastDate }) => {
      const defaultFrom = addDays({ date: to, days: 1 - DEFAULT_RANGE_DAYS })
      return { service, from: from ?? (defaultFrom < firstDate ? firstDate : defaultFrom), to }
    })
    .refine(({ from, to }) => from <= to, { path: ['to'], error: 'must be on or after from' })
}

const handleError: ErrorRequestHandler = (error: unknown, _req, res, _next) => {
  const cause = error instanceof Error ? { name: error.name, message: error.message, stack: error.stack } : String(error)
  process.stderr.write(`${JSON.stringify({ level: 'error', message: 'Unhandled request error', cause })}\n`)
  res.status(500).json({ error: 'Internal error' })
}

export function createApp(model: Model) {
  const app = express()
  const querySchema = dashboardQuerySchema(model)
  const bodies = new Map<string, CachedBody>()

  app.disable('x-powered-by')
  app.use(helmet())

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' })
  })

  app.get('/api/dashboard', (req, res) => {
    const query = querySchema.safeParse(req.query)
    if (!query.success) {
      res.status(400).json({
        error: 'Invalid query',
        details: query.error.issues.map((issue) => ({ param: String(issue.path[0] ?? 'query'), message: issue.message })),
      })
      return
    }
    const { service, from, to } = query.data
    const key = `${service ?? ''}|${from}|${to}`
    let body = bodies.get(key)
    if (!body) {
      body = encodeBody(summarize({ model, service, from, to }))
      bodies.set(key, body)
    }

    const brotli = req.acceptsEncodings('br', 'identity') === 'br'
    const encoded = brotli ? body.brotli : body.identity
    res.set({ 'Cache-Control': CACHE_CONTROL, ETag: encoded.etag, Vary: 'Accept-Encoding' })
    res.type('json')
    if (brotli) res.set('Content-Encoding', 'br')
    res.send(encoded.bytes)
  })

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Not found' })
  })

  if (fs.existsSync(webDist)) {
    app.use(express.static(webDist))
  }

  app.use(handleError)

  return app
}
