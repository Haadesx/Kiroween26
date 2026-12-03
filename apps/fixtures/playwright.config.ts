import { defineConfig, devices } from '@playwright/test';

// Dedicated e2e port: 4173 is the manual/explorer preview port and other agents may hold it.
const PORT = Number(process.env.E2E_FIXTURES_PORT ?? 4273);
const BASE_URL = `http://localhost:${PORT}`;

// The suite pins one port because the fixture app is built with a relative base (`./`), so the
// same static output is served at `/` here and under a sub-path on Pages.
export default defineConfig({
  testDir: './tests',
  // `.e2e.ts`, not `.spec.ts`: `apps/fixtures` runs vitest, whose default glob also collects
  // `*.spec.ts` and would execute these files as unit tests (`pnpm verify` fails on that).
  testMatch: '**/*.e2e.ts',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : [['list']],
  use: {
    baseURL: BASE_URL,
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    // `--filter` keeps this correct whether playwright is launched from the repo root or from
    // `apps/fixtures`, and every script still runs with the package as its working directory.
    command: `pnpm --filter @tabquest/fixtures build && pnpm --filter @tabquest/fixtures exec vite preview --port ${PORT} --strictPort --bypass-lock`,
    url: BASE_URL,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
