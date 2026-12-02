import { expect, test } from '@playwright/test';
import { gotoApp, keyboardActivate, stepForward, summonPause } from './helpers';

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
