import { existsSync, readFileSync } from 'node:fs';
import { extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import AxeBuilder from '@axe-core/playwright';
import { test, type Locator, type Page } from '@playwright/test';

/** The possess panel embeds the built fixture, so the suite needs `apps/fixtures/dist` on disk. */
const FIXTURES_DIST = fileURLToPath(new URL('../../fixtures/dist', import.meta.url));

const CONTENT_TYPES: Readonly<Record<string, string>> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
};

/**
 * Serve `/fixtures/**` from the fixture build so the iframe is same-origin locally, exactly as
 * `scripts/build-site.mjs` copies it under `dist/fixtures/` for the deploy.
 */
export async function serveFixtures(page: Page): Promise<void> {
  if (!existsSync(FIXTURES_DIST)) {
    throw new Error(
      `no fixture build at ${FIXTURES_DIST}; the Playwright webServer builds it, or run \`pnpm --filter @tabquest/fixtures build\``,
    );
  }

  await page.route('**/fixtures/**', async (route) => {
    const { pathname } = new URL(route.request().url());
    const marker = '/fixtures/';
    const at = pathname.indexOf(marker);
    const rest = decodeURIComponent(at === -1 ? '' : pathname.slice(at + marker.length));
    const relative = rest === '' || rest.endsWith('/') ? `${rest}index.html` : rest;
    const file = resolve(FIXTURES_DIST, relative);

    if (!file.startsWith(FIXTURES_DIST) || !existsSync(file)) {
      await route.fulfill({ status: 404, body: `not found: ${relative}` });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: CONTENT_TYPES[extname(file)] ?? 'application/octet-stream',
      body: readFileSync(file),
    });
  });
}

/**
 * Serious/critical axe violations as one line each, with rule id and DOM target.
 * `legacyMode` runs `axe.run` in the page itself instead of finishing in a blank page; a test on
 * Playwright's fake clock needs it, since the clock is per context and would drive that page too.
 */
export async function seriousViolations(page: Page, { legacyMode = false } = {}): Promise<string[]> {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .setLegacyMode(legacyMode)
    .analyze();
  return results.violations
    .filter((violation) => violation.impact === 'serious' || violation.impact === 'critical')
    .map(
      (violation) =>
        `${violation.id} [${violation.impact}] ${violation.help} :: ` +
        violation.nodes.map((node) => node.target.join(' ')).join(' | '),
    );
}

/** Skip the current test with a readable reason when a feature is absent from this base. */
export async function skipUnlessPresent(locator: Locator, reason: string): Promise<void> {
  if ((await locator.count()) === 0) test.skip(true, reason);
}

/** Skip the current test when the control exists but is still disabled on this base. */
export async function skipIfDisabled(locator: Locator, reason: string): Promise<void> {
  if (await locator.isDisabled()) test.skip(true, reason);
}
