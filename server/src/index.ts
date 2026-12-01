import { readFileSync } from 'node:fs'
import { z } from 'zod'
import { createApp } from './app.ts'
import { loadDataset } from './dataset.ts'
import { buildModel } from './summary.ts'

const port = z.coerce.number().int().min(0).max(65535).default(3000).parse(process.env.PORT)
const json: unknown = JSON.parse(readFileSync(new URL('../../data/service-usage.json', import.meta.url), 'utf8'))
const model = buildModel(loadDataset(json))

createApp(model).listen(port, () => {
  const startup = {
    level: 'info',
    message: 'Server listening',
    url: `http://localhost:${port}`,
    services: model.services.length,
    days: model.days,
    issues: model.issues.length,
  }
  process.stdout.write(`${JSON.stringify(startup)}\n`)
})
