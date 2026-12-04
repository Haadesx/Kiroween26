import process from 'node:process';
import { defineConfig, devices } from '@playwright/test';

// Dedicated e2e port: 4174 is the manual preview port and other agents may hold it.
const PORT = Number(process.env.E2E_WEB_PORT ?? 4274);
const BASE_URL = `http://localhost:${PORT}`;

// Accessibility suite for the TabQuest web UI (GOAL G-12). Chromium only: the
// product targets Chromium keyboard behaviour and the brief pins it.
export default defineConfig({
  testDir: './tests',
  // .pw.ts, not .spec.ts: vitest's default include also matches *.spec.ts, and
  // this branch must pass `pnpm verify` on its own (before wp6's --dir src lands).
  testMatch: '**/*.pw.ts',
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  // A zero-serious-or-critical gate must not paper over a regression with a retry.
  retries: 0,
  reporter: [['list']],
  outputDir: 'test-results',
  use: {
    baseURL: BASE_URL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    // The shell plays the cursed recording once on load unless prefers-reduced-motion says
    // otherwise, so the first ten seconds show the trap. Pinning reduce here keeps every step
    // assertion about a still page instead of racing a moving cursor; judge-first-10s.pw.ts
    // overrides it back to no-preference to test the autoplay itself.
    reducedMotion: 'reduce',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], browserName: 'chromium' },
    },
  ],
  webServer: {
    command: `pnpm --filter @tabquest/fixtures build && pnpm build && pnpm exec vite preview --port ${PORT} --strictPort --bypass-lock`,
    url: BASE_URL,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});
