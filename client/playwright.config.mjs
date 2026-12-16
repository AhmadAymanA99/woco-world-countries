// Browser tests (Playwright) for the built app. They run against the real
// production build, served by `vite preview`, which passes /api to the API
// started by e2e/api-server.js on a throwaway in-memory database.
//
//   npm run build && npm run test:e2e
//
// Specs live in e2e/. A spec tagged @phone also runs on a phone-sized screen.
import { defineConfig, devices } from '@playwright/test';

const CI = Boolean(process.env.CI);

export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.spec.mjs',
  timeout: 45_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  workers: CI ? 2 : undefined,
  reporter: CI ? [['github'], ['html', { open: 'never' }]] : [['list']],
  use: {
    baseURL: 'http://localhost:3000',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'phone', use: { ...devices['Pixel 7'] }, grep: /@phone/ },
  ],
  webServer: [
    {
      command: 'node e2e/api-server.js',
      url: 'http://localhost:5000/api/health',
      // Never reuse a server already on the port: it might be using a real database.
      reuseExistingServer: false,
      timeout: 120_000,
      stdout: 'pipe',
    },
    {
      command: 'npx vite preview --port 3000 --strictPort',
      url: 'http://localhost:3000',
      reuseExistingServer: false,
      timeout: 60_000,
    },
  ],
});
