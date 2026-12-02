import { expect, test } from '@playwright/test';
import { gotoApp, keyboardActivate, stepForward, summonPause, withBackwardsStep } from './helpers';

test('reduced motion: replay runs no CSS animations or transitions', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await gotoApp(page);

  expect(
    await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches),
    'the page must see prefers-reduced-motion: reduce',
  ).toBe(true);

  const animationCount = () => page.evaluate(() => document.getAnimations().length);

  await expect.poll(animationCount).toBe(0);

  await keyboardActivate(page, summonPause(page));
  await expect.poll(animationCount).toBe(0);

  await keyboardActivate(page, stepForward(page));
  await expect.poll(animationCount).toBe(0);

  await keyboardActivate(page, stepForward(page));
  await expect.poll(animationCount).toBe(0);
});

test('reduced motion: the backwards arrow has no transition or animation', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await withBackwardsStep(page);
  await gotoApp(page);

  const arrows = page.locator('[data-testid="maze-tile"] g[aria-hidden="true"]:has(> title:text-is("Focus jumped backwards"))');
  await expect(arrows).not.toHaveCount(0);

  const motion = await arrows.evaluateAll((elements) =>
    elements.map((element) => {
      const style = getComputedStyle(element);
      return {
        animationName: style.animationName,
        animationDuration: style.animationDuration,
        transitionProperty: style.transitionProperty,
        transitionDuration: style.transitionDuration,
      };
    }),
  );
  // The shell's global reduced-motion reset leaves a ~0 duration on every element; what matters
  // here is that the arrow names no animation, and nothing on it is animating or transitioning.
  for (const style of motion) {
    expect(style.animationName).toBe('none');
    expect(parseFloat(style.animationDuration)).toBeLessThan(0.001);
    expect(parseFloat(style.transitionDuration)).toBeLessThan(0.001);
  }
  const running = await arrows.evaluateAll((elements) =>
    elements.reduce((total, element) => total + element.getAnimations({ subtree: true }).length, 0),
  );
  expect(running).toBe(0);
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
});