import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// During `pnpm dev`, API calls go to the Express server.
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': 'http://localhost:3000',
    },
  },
})
