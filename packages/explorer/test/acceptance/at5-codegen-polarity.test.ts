// AT5 - the exported @playwright/test file must be red on Cursed Checkout and green on `?fixed=1`.
// The trace is recorded here against the fixture server run.mjs serves, the spec is generated from
// that in-memory trace, and the spec is run twice by the real Playwright Test runner in a child
// process. The verdict is read from Playwright's JSON report, not from its exit code alone, so a
// spec that fails for the wrong reason (a broken replay, a missing dialog, the opener assertion, a
// navigation or browser error, a timeout) does not count as red: only a failure of the generated
// keyboard-exit postcondition (`toBeHidden` right after Escape) does.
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

interface ReportLocation {
  file: string;
  line: number;
  column: number;
}
interface ReportError {
  message?: string;
  location?: ReportLocation;
}
interface ReportStep {
  title: string;
  error?: { message?: string };
  steps?: ReportStep[];
}
interface ReportResult {
  status: 'passed' | 'failed' | 'timedOut' | 'skipped' | 'interrupted';
  errors: ReportError[];
  errorLocation?: ReportLocation;
  steps?: ReportStep[];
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
  errors: ReportError[];
}

interface Outcome {
  title: string;
  status: ReportTest['status'];
  results: ReportResult[];
}

function flatten(suites: readonly ReportSuite[]): Outcome[] {
  return suites.flatMap((suite) => [
    ...(suite.specs ?? []).flatMap((spec) =>
      spec.tests.map((test) => ({ title: spec.title, status: test.status, results: test.results })),
    ),
    ...flatten(suite.suites ?? []),
  ]);
}

/** Every step in a result that carries an error, depth first. */
function failedSteps(steps: readonly ReportStep[]): ReportStep[] {
  return steps.flatMap((step) => [...(step.error === undefined ? [] : [step]), ...failedSteps(step.steps ?? [])]);
}

/** A generated Escape test and the 1-based line of its keyboard-exit postcondition. */
interface ExitPostcondition {
  title: string;
  line: number;
}

const ESCAPE_TITLE = /^trap: dialog .+ can be left with Escape( (d+))?$/;

/**
 * Locate the keyboard-exit postcondition of every generated Escape test. codegen's trapTests emits
 * `await page.keyboard.press('Escape');` immediately followed by `await expect(dialog).toBeHidden();`:
 * that assertion, and only that one, is what "the dialog would not close" fails on. The opener
 * `toBeFocused`, the premise `toBeVisible`, and the focus-restoration check come before or after it.
 */
function exitPostconditions(spec: string): ExitPostcondition[] {
  const lines = spec.split('\n');
  const found: ExitPostcondition[] = [];
  let title: string | null = null;
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index]!;
    const opened = /^test\((".*?"), async/.exec(line);
    if (opened !== null) {
      const parsed: unknown = JSON.parse(opened[1]!);
      title = typeof parsed === 'string' && ESCAPE_TITLE.test(parsed) ? parsed : null;
      continue;
    }
    if (line === '});') title = null;
    if (title !== null && line.trim() === "await page.keyboard.press('Escape');") {
      expect(lines[index + 1]?.trim(), `${title}: Escape is not followed by the exit postcondition`).toBe(
        'await expect(dialog).toBeHidden();',
      );
      found.push({ title, line: index + 2 });
      title = null;
    }
  }
  return found;
}

/**
 * Red for the right reason: the run failed (not timed out or interrupted), with exactly one error,
 * raised by the toBeHidden assertion on the postcondition line of the generated spec file.
 */
function expectFailedAtPostcondition(outcome: Outcome, postcondition: ExitPostcondition, specFile: string): void {
  expect(outcome.status, `${outcome.title}: expected a failure`).toBe('unexpected');
  expect(outcome.results.length).toBeGreaterThanOrEqual(1);
  for (const result of outcome.results) {
    expect(result.status, `${outcome.title}: a timeout or interruption is not a red verdict`).toBe('failed');
    expect(result.errors, `${outcome.title}: exactly one error, the postcondition`).toHaveLength(1);
    const error = result.errors[0]!;
    const location = error.location ?? result.errorLocation;
    expect(location, `${outcome.title}: the error has no source location`).toBeDefined();
    expect(location!.file.replace(/\\/g, '/').endsWith(`/${specFile}`), `${outcome.title}: failed in ${location!.file}`).toBe(true);
    expect(location!.line, `${outcome.title}: failed on the wrong line\n${error.message ?? ''}`).toBe(postcondition.line);
    expect(error.message ?? '').toContain('toBeHidden');
    for (const step of failedSteps(result.steps ?? [])) {
      expect(step.title, `${outcome.title}: an unrelated step failed`).toMatch(/toBeHidden/);
    }
  }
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

      const specFile = specFileName(trace.task.id);
      const spec = generateSpec(trace);
      await writeFile(join(dir, specFile), spec, 'utf8');
      const postconditions = exitPostconditions(spec);
      expect(postconditions.length, 'the cursed trace must export an Escape trap test').toBeGreaterThanOrEqual(1);
      const fixedUrl = navigable(await readTask('cursed-checkout-fixed')).startUrl;

      const cursed = await runSpec(dir, task.startUrl, 'cursed');
      expect(cursed.code).not.toBe(0);
      // Every Escape test is red at its exit postcondition, and nothing else is red.
      for (const postcondition of postconditions) {
        const matches = cursed.outcomes.filter((outcome) => outcome.title === postcondition.title);
        expect(matches, `no report entry for ${postcondition.title}`).toHaveLength(1);
        expectFailedAtPostcondition(matches[0]!, postcondition, specFile);
      }
      const escapeTitles = new Set(postconditions.map((postcondition) => postcondition.title));
      const otherFailures = cursed.outcomes.filter(
        (outcome) => outcome.status !== 'expected' && !escapeTitles.has(outcome.title),
      );
      expect(otherFailures.map((outcome) => outcome.title)).toEqual([]);

      const fixed = await runSpec(dir, fixedUrl, 'fixed');
      expect(fixed.outcomes.filter((outcome) => outcome.status !== 'expected')).toEqual([]);
      expect(fixed.outcomes.length).toBeGreaterThanOrEqual(1);
      expect(fixed.code).toBe(0);
    },
    TEST_TIMEOUT,
  );
});
