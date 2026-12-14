// Walks through the published build of the app at iPhone size in WebKit, the engine Safari
// and the installed iPhone app use. Run with `npm run test:phone`.

import { defineConfig, devices } from '@playwright/test'

const PORT = 4199
const BUILD_FOLDER = 'node_modules/.tmp/phone-test-build'

export default defineConfig({
  testDir: 'e2e',
  testMatch: '*.e2e.ts',
  outputDir: 'node_modules/.tmp/phone-test-results',
  reporter: 'list',
  use: {
    ...devices['iPhone 15'],
    baseURL: `http://localhost:${PORT}`,
    timezoneId: 'America/Chicago',
    // Every test starts from a fresh download, never a copy saved by an earlier one.
    serviceWorkers: 'block',
  },
  webServer: {
    // Built without the accounts service, so no test can reach real students' data.
    command: `npx vite build --outDir ${BUILD_FOLDER} --emptyOutDir && npx vite preview --outDir ${BUILD_FOLDER} --port ${PORT} --strictPort`,
    env: { VITE_SUPABASE_URL: '', VITE_SUPABASE_PUBLISHABLE_KEY: '' },
    url: `http://localhost:${PORT}`,
    timeout: 120_000,
  },
})
