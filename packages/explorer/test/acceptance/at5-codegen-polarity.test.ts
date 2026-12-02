// AT5 - the exported @playwright/test file must be red on Cursed Checkout and green on `?fixed=1`.
// The trace is recorded here against the fixture server run.mjs serves, the spec is generated from
// that in-memory trace, and the spec is run twice by the real Playwright Test runner in a child
// process. The verdict is read from Playwright's JSON report, not from its exit code alone, so a
// spec that fails for the wrong reason (a broken replay, a missing dialog) does not count as red.
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { chromium, type Browser } from 'playwright';
import { generateSpec, specFileName } from '../../src/codegen/index.js';
import { explore } from '../../src/explore.js';
import { navigable, readTask } from './harness.js';

const TEST_TIMEOUT = 180_000;
const require = createRequire(import.meta.url);
const playwrightCli = require.resolve('@playwright/test/cli');
// Inside the package, not os.tmpdir(): the generated spec imports '@playwright/test', which only
// resolves from inside the workspace.
const here = fileURLToPath(new URL('.', import.meta.url));

interface ReportResult {
  status: 'passed' | 'failed' | 'timedOut' | 'skipped' | 'interrupted';
  errors: Array<{ message?: string }>;
}
interface ReportTest {
  status: 'expected' | 'unexpected' | 'flaky' | 'skipped';
  results: ReportResult[];
}
interface ReportSpec {
  title: string;
  tests: ReportTest[];
}
interface ReportSuite {
  specs?: ReportSpec[];
  suites?: ReportSuite[];
}
interface Report {
  suites: ReportSuite[];
  errors: Array<{ message?: string }>;
}

interface Outcome {
  title: string;
  status: ReportTest['status'];
  message: string;
}

function flatten(suites: readonly ReportSuite[]): Outcome[] {
  return suites.flatMap((suite) => [
    ...(suite.specs ?? []).flatMap((spec) =>
      spec.tests.map((test) => ({
        title: spec.title,
        status: test.status,
        message: test.results
          .flatMap((result) => result.errors)
          .map((error) => error.message ?? '')
          .join('\n'),
      })),
    ),
    ...flatten(suite.suites ?? []),
  ]);
}

/** Run the Playwright Test CLI to completion; resolves once the child exits (no sleeps). */
function runPlaywright(dir: string, taskUrl: string): Promise<number> {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(process.execPath, [playwrightCli, 'test', '--config', join(dir, 'playwright.config.mjs')], {
      cwd: dir,
      env: { ...process.env, TABQUEST_TASK_URL: taskUrl },
      stdio: ['ignore', 'ignore', 'pipe'],
    });
    let stderr = '';
    child.stderr.on('data', (chunk: Buffer) => {
      stderr += chunk.toString();
    });
    child.on('error', reject);
    child.on('exit', (code, signal) => {
      if (signal !== null) reject(new Error(`playwright test stopped by ${signal}\n${stderr}`));
      else resolvePromise(code ?? 1);
    });
  });
}

async function runSpec(dir: string, taskUrl: string, name: string): Promise<{ code: number; outcomes: Outcome[] }> {
  const reportFile = join(dir, `${name}.report.json`);
  const config = [
    'export default {',
    "  testDir: '.',",
    "  testMatch: '*.spec.ts',",
    `  outputDir: ${JSON.stringify(join(dir, `${name}-results`))},`,
    '  retries: 0,',
    '  workers: 1,',
    `  reporter: [['json', { outputFile: ${JSON.stringify(reportFile)} }]],`,
    "  use: { browserName: 'chromium' },",
    '};',
    '',
  ].join('\n');
  await writeFile(join(dir, 'playwright.config.mjs'), config, 'utf8');
  const code = await runPlaywright(dir, taskUrl);
  const report = JSON.parse(await readFile(reportFile, 'utf8')) as Report;
  expect(report.errors.map((error) => error.message), `${name}: Playwright reported a load error`).toEqual([]);
  return { code, outcomes: flatten(report.suites) };
}

describe('AT5 - exported test is red on the trap, green on the fix', () => {
  let browser: Browser;
  let dir: string;

  beforeAll(async () => {
    browser = await chromium.launch();
    dir = await mkdtemp(join(here, '.at5-'));
  }, TEST_TIMEOUT);

  afterAll(async () => {
    await browser.close();
    await rm(dir, { recursive: true, force: true });
  });

  it(
    'fails against /cursed-checkout/ and passes against /cursed-checkout/?fixed=1',
    async () => {
      const task = navigable(await readTask('cursed-checkout'));
      const trace = await explore(browser, task);
      expect(trace.stats.truncated).toBe(false);
      expect(trace.findings.some((finding) => finding.kind === 'trap')).toBe(true);

      await writeFile(join(dir, specFileName(trace.task.id)), generateSpec(trace), 'utf8');
      const fixedUrl = navigable(await readTask('cursed-checkout-fixed')).startUrl;

      const cursed = await runSpec(dir, task.startUrl, 'cursed');
      const failed = cursed.outcomes.filter((outcome) => outcome.status === 'unexpected');
      expect(cursed.code).not.toBe(0);
      expect(failed.length).toBeGreaterThanOrEqual(1);
      for (const outcome of failed) {
        expect(outcome.title).toMatch(/^trap: /);
        // Red must come from "the dialog would not close", not from a replay that never opened it.
        expect(outcome.message).not.toContain('toBeVisible');
      }

      const fixed = await runSpec(dir, fixedUrl, 'fixed');
      expect(fixed.outcomes.filter((outcome) => outcome.status !== 'expected')).toEqual([]);
      expect(fixed.outcomes.length).toBeGreaterThanOrEqual(1);
      expect(fixed.code).toBe(0);
    },
    TEST_TIMEOUT,
  );
});
