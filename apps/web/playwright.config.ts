import { defineConfig } from '@playwright/test'
import { fileURLToPath } from 'node:url'

const baseURL = 'http://127.0.0.1:4351/'
export default defineConfig({
  testDir: './tests',
  workers: 1,
  use: { baseURL, launchOptions: { executablePath: process.env.CHROMIUM_BIN } },
  webServer: {
    command:
      'vite build apps/web && vite preview apps/web --host 127.0.0.1 --port 4351 --strictPort',
    cwd: fileURLToPath(new URL('../../', import.meta.url)),
    url: baseURL,
  },
})
