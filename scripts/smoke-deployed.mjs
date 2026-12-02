#!/usr/bin/env node
// Deployed smoke test (G-33): checks the live GitHub Pages site, not a local build.
//
//   node scripts/smoke-deployed.mjs            # against https://haadesx.github.io/Kiroween26/
//   DEPLOY_URL=http://localhost:4300/ node scripts/smoke-deployed.mjs
//
// It is a plain script, not a Playwright test, so CI can run it without a config file or a
// webServer. Every check reports PASS/FAIL and the process exits 1 if any check failed.

import { readFile } from 'node:fs/promises';

import { chromium } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const DEPLOY_URL = process.env.DEPLOY_URL ?? 'https://haadesx.github.io/Kiroween26/';
const BASE = DEPLOY_URL.endsWith('/') ? DEPLOY_URL : `${DEPLOY_URL}/`;
const NAV_TIMEOUT_MS = 45_000;

const FIXTURES = [
  { path: 'fixtures/cursed-checkout/', label: 'Cursed Checkout', heading: 'Your cart' },
  { path: 'fixtures/cursed-checkout/?fixed=1', label: 'Cursed Checkout (fixed)', heading: 'Your cart' },
  { path: 'fixtures/haunted-settings/', label: 'Haunted Settings', heading: 'Account settings' },
];

const results = [];

function check(name, ok, detail = '') {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail === '' ? '' : ` — ${detail}`}`);
}

async function axeViolations(page) {
  const report = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  return report.violations.filter(
    (violation) => violation.impact === 'serious' || violation.impact === 'critical',
  );
}

async function main() {
  console.log(`smoke: ${BASE}\n`);
  const browser = await chromium.launch();
  const context = await browser.newContext({ acceptDownloads: true });
  const page = await context.newPage();
  page.setDefaultTimeout(NAV_TIMEOUT_MS);

  const consoleErrors = [];
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  page.on('pageerror', (error) => consoleErrors.push(error.message));

  // 1 — the app loads, renders, and logs no console errors.
  const appResponse = await page.goto(BASE, { waitUntil: 'load' });
  check('app responds 200', appResponse !== null && appResponse.status() === 200, String(appResponse?.status()));
  await page.getByRole('heading', { level: 1 }).first().waitFor();
  check('app renders its heading', (await page.getByRole('heading', { level: 1 }).count()) > 0);

  // 2 — the picker lists three tasks and each one has a recording or says so.
  const picker = page.locator('#task-select');
  await picker.waitFor();
  const taskIds = await picker
    .locator('option')
    .evaluateAll((options) => options.map((option) => option.value));
  check('task picker lists 3 tasks', taskIds.length === 3, taskIds.join(','));

  for (const taskId of taskIds) {
    await picker.selectOption(taskId);
    // Either a trace renders, or the page explains that this task has no recording yet.
    await page.waitForFunction(() => {
      const steps = document.querySelectorAll('[data-testid="trace-steps"] li').length;
      return steps > 0 || document.body.innerText.includes('Not recorded yet');
    });
    const steps = await page.locator('[data-testid="trace-steps"] li').count();
    const notRecorded = (await page.getByText('Not recorded yet').count()) > 0;
    check(
      `task "${taskId}" shows a trace (${steps} steps) or "Not recorded yet"`,
      steps > 0 || notRecorded,
    );
  }

  const appSerious = await axeViolations(page);
  check('axe serious/critical = 0 on the app', appSerious.length === 0, appSerious.map((v) => v.id).join(','));

  // 3 + 4 — every fixture answers 200, renders its heading, and is axe clean.
  for (const fixture of FIXTURES) {
    const response = await page.goto(`${BASE}${fixture.path}`, { waitUntil: 'load' });
    check(`${fixture.label} responds 200`, response !== null && response.status() === 200, String(response?.status()));
    const heading = page.getByRole('heading', { level: 1 }).first();
    await heading.waitFor();
    const text = (await heading.textContent())?.trim() ?? '';
    check(`${fixture.label} renders "${fixture.heading}"`, text === fixture.heading, text);
    const serious = await axeViolations(page);
    check(`axe serious/critical = 0 on ${fixture.label}`, serious.length === 0, serious.map((v) => v.id).join(','));
  }

  // 5 — the Export test button downloads a real spec.
  await page.goto(BASE, { waitUntil: 'load' });
  const exportButton = page.getByRole('button', { name: 'Export test' });
  await exportButton.waitFor();
  const disabled = await exportButton.isDisabled();
  check('Export test is enabled', !disabled);
  if (!disabled) {
    const [download] = await Promise.all([page.waitForEvent('download'), exportButton.click()]);
    const fileName = download.suggestedFilename();
    check('Export test downloads a .spec.ts', fileName.endsWith('.spec.ts'), fileName);
    const path = await download.path();
    const body = path === null ? '' : await readFile(path, 'utf8');
    check(
      'the downloaded file is a Playwright spec',
      body.includes("from '@playwright/test'") && body.includes('test('),
      `${body.length} bytes`,
    );
  }

  // 1 (cont.) — collected across every page the run touched.
  check('no console errors across the run', consoleErrors.length === 0, consoleErrors.slice(0, 3).join(' | '));

  await browser.close();

  const failed = results.filter((result) => !result.ok);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  if (failed.length > 0) {
    console.log('failed checks:');
    for (const failure of failed) console.log(` - ${failure.name}${failure.detail === '' ? '' : ` (${failure.detail})`}`);
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(`smoke: crashed — ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 2;
});
