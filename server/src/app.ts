import express, { type ErrorRequestHandler } from 'express'
import helmet from 'helmet'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { z } from 'zod'
import { addDays } from './dataset.ts'
import { summarize, type Model } from './summary.ts'

const webDist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../web/dist')

const DEFAULT_RANGE_DAYS = 7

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
    res.json(summarize({ model, ...query.data }))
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
