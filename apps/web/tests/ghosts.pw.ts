import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import type { Trace } from '@tabquest/core';
import { seriousViolations } from './feature-helpers';
import { gotoApp } from './helpers';

/** `apps/web/tests/` -> repo root. */
const ROOT = fileURLToPath(new URL('../../../', import.meta.url));

/**
 * The gate is the DATA, not either renderer: the hand-written sample has no invisible-focus
 * nodes, and the golden Cursed Checkout recording (G-23) is expected to include the real
 * checkbox. If both ghost renderers regress on a golden build this must fail, never skip.
 */
function cursedGolden(): Trace | null {
  const dir = resolve(ROOT, 'traces/golden');
  if (!existsSync(dir)) return null;
  for (const file of readdirSync(dir).sort()) {
    if (!file.endsWith('.trace.json')) continue;
    const trace = JSON.parse(readFileSync(resolve(dir, file), 'utf8')) as Trace;
    if (trace.task.id === 'cursed-checkout') return trace;
  }
  return null;
}

/** Same rule as `hasInvisibleFocus` in src/trace/invisibleFocus.ts: no ring, and not the body. */
function invisibleNodeIds(trace: Trace): Set<string> {
  return new Set(
    Object.entries(trace.nodes)
      .filter(([, node]) => !node.focus.visibleFocus && !node.focus.isBody)
      .map(([id]) => id),
  );
}

test('ghosts: a golden trace with invisible-focus nodes renders the summary, tile and steps', async ({
  page,
}) => {
  await gotoApp(page);

  // Preconditions on the bundled data. If the golden recording disappears or stops containing a
  // control without a focus ring, this test has nothing to check: fail loudly so someone decides
  // whether the data or the test is wrong, instead of skipping silently.
  const golden = cursedGolden();
  if (golden === null) {
    throw new Error(
      'Precondition failed: traces/golden must hold a Cursed Checkout recording (task id cursed-checkout); the hand-written sample has no invisible-focus nodes.',
    );
  }
  const invisible = invisibleNodeIds(golden);
  expect(
    invisible.size,
    'the golden Cursed Checkout trace must record at least one control with no visible focus indicator (the gift-wrap checkbox)',
  ).toBeGreaterThan(0);
  const replayVisitsGhost = golden.steps.some((step) => invisible.has(step.node));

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
  // Which branch applies is read from the trace, not from the page, so a page that drops the
  // ghost step clause cannot pass by looking like the "unvisited" case.
  const ghostSteps = page
    .locator('[data-testid="trace-steps"] li')
    .filter({ hasText: /no visible focus indicator/i });
  const jump = summary.getByRole('link', { name: /jump to first/i });

  if (!replayVisitsGhost) {
    await expect(ghostSteps).toHaveCount(0);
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
