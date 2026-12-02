import { expect, test } from '@playwright/test';
import { seriousViolations } from './feature-helpers';
import { gotoApp } from './helpers';

test('ghosts: invisible-focus graph nodes are summarised, and visited ones are named in steps', async ({
  page,
}) => {
  await gotoApp(page);

  // Ghosts are a property of the trace GRAPH (nodes[].focus.visibleFocus), not of the replay
  // path. The shortest trap replay may never visit the ghost node (e.g. an unvisited checkbox),
  // so gating on step text would skip forever even after a golden trace with ghosts lands.
  const summary = page.getByTestId('invisible-focus-summary');
  const ghostTiles = page.locator('[data-ghost="true"]');
  const hasSummary = (await summary.count()) > 0;
  const hasTiles = (await ghostTiles.count()) > 0;

  if (!hasSummary && !hasTiles) {
    // Explicit release-state gate, not a silent feature skip: #64 ships the renderer, but the
    // bundled trace has no invisible-focus node yet, so there is nothing to assert. The test
    // turns on automatically when a golden/demo trace with a ghost is recorded (G-23).
    test.skip(
      true,
      'RELEASE GATE: no bundled trace contains an invisible-focus node yet (G-23 golden/demo trace); renderer covered by #64 unit tests',
    );
  }

  await expect(summary).toBeVisible();
  await expect(summary).toContainText(/no visible focus indicator/i);
  await expect(summary).toContainText(/WCAG 2\.4\.7/);

  // If the maze is mounted, the graph ghost is drawn as a ghost tile.
  if (hasTiles) {
    await expect(ghostTiles.first()).toBeVisible();
  }

  // Jump and the step clause only exist when the replay actually visits a ghost node.
  const ghostSteps = page
    .locator('[data-testid="trace-steps"] li')
    .filter({ hasText: /no visible focus indicator/i });
  const jump = summary.getByRole('link', { name: /jump to first/i });

  if ((await ghostSteps.count()) === 0) {
    // Graph ghost(s) exist but the replay never reaches one: the summary still names the count,
    // and there is deliberately no "Jump to first" target.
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
