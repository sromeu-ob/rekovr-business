// Same suite pointed at the local dev stack (vite on :3002, backend on :8001).
import { defineConfig, devices } from '@playwright/test';

// Local runs use the local backend and its sandbox database, never the test
// environment's data. Start the backend with DB_NAME=rekovr_e2e on :8001 and
// the app on :3002. Set before workers start, so they inherit it; explicit
// environment variables still win.
process.env.API_URL ??= 'http://localhost:8001';
process.env.BIZ_FRONTEND_URL ??= 'http://localhost:3002';
process.env.MONGODB_DB ??= 'rekovr_e2e';

export default defineConfig({
  testDir: './tests',
  fullyParallel: false,
  forbidOnly: false,
  retries: 0,
  workers: 1,
  reporter: [['list']],
  timeout: 45_000,
  expect: { timeout: 10_000 },

  use: {
    baseURL: 'http://localhost:3002',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },

  projects: [
    { name: 'setup', testMatch: /global\.setup\.ts/, teardown: 'teardown' },
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        storageState: 'tests/.auth/business-admin.json',
        launchOptions: {
          // Headless Chromium has no WebGL without SwiftShader, and mapbox then
          // throws on the new-item page, leaving it blank.
          args: ['--enable-webgl', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'],
        },
      },
      dependencies: ['setup'],
    },
    {
      name: 'teardown',
      testMatch: /global\.teardown\.ts/,
      use: { storageState: undefined },
    },
  ],
});
