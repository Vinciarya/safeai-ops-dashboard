import express from 'express'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const webDist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../web/dist')

export function createApp() {
  const app = express()

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' })
  })

  // After `pnpm build`, serve the React app from the same port as the API.
  if (fs.existsSync(webDist)) {
    app.use(express.static(webDist))
  }

  return app
}
