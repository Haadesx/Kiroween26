import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { seriousViolations } from './feature-helpers';
import { gotoApp } from './helpers';

/** `apps/web/tests/` -> repo root. */
const ROOT = fileURLToPath(new URL('../../../', import.meta.url));

/**
 * The gate is the DATA, not either renderer: the hand-written sample has no invisible-focus
 * nodes, and the golden Cursed Checkout recording (G-23) is expected to include the real
 * checkbox. If both ghost renderers regress on a golden build this must fail, never skip.
 */
function cursedGolden(): string | null {
  const dir = resolve(ROOT, 'traces/golden');
  if (!existsSync(dir)) return null;
  for (const file of readdirSync(dir).sort()) {
    if (!file.endsWith('.trace.json')) continue;
    const trace = JSON.parse(readFileSync(resolve(dir, file), 'utf8')) as { task?: { id?: string } };
    if (trace.task?.id === 'cursed-checkout') return resolve(dir, file);
  }
  return null;
}

test('ghosts: a golden trace with invisible-focus nodes renders the summary, tile and steps', async ({
  page,
}) => {
  await gotoApp(page);

  const golden = cursedGolden();
  if (golden === null) {
    test.skip(
      true,
      'RELEASE GATE: no golden Cursed Checkout trace is bundled yet; the hand-written sample has no invisible-focus nodes',
    );
  }

  // On a golden build the summary and the maze tile are required; a regression must fail.
  const summary = page.getByTestId('invisible-focus-summary');
  await expect(summary).toBeVisible();
  await expect(summary).toContainText(/no visible focus indicator/i);
  await expect(summary).toContainText(/WCAG 2\.4\.7/);

  const ghostTiles = page.locator('[data-ghost="true"]');
  await expect(ghostTiles.first()).toBeAttached();
  expect(await ghostTiles.count(), 'the golden trace draws at least one ghost tile').toBeGreaterThan(
    0,
  );

  // Jump and the step clause exist only when the replay actually visits a ghost node; the
  // shortest trap replay may skip an invisible-focus graph node (the unvisited-checkbox case).
  const ghostSteps = page
    .locator('[data-testid="trace-steps"] li')
    .filter({ hasText: /no visible focus indicator/i });
  const jump = summary.getByRole('link', { name: /jump to first/i });

  if ((await ghostSteps.count()) === 0) {
    await expect(jump).toHaveCount(0);
  } else {
    await expect(ghostSteps.first().locator('[data-testid="ghost-icon"]')).toHaveAttribute(
      'aria-hidden',
      'true',
    );
    await expect(jump).toBeVisible();
    await jump.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('[aria-current="step"]')).toContainText(/no visible focus indicator/i);
  }

  const violations = await seriousViolations(page);
  expect(
    violations,
    `Serious/critical axe violations with ghost steps:\n${violations.join('\n')}`,
  ).toEqual([]);
});
