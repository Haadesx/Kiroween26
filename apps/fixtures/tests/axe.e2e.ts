import { expect, test } from '@playwright/test';
import { CURSED, CURSED_FIXED, CONFIRMATION, CONFIRMATION_FIXED, SETTINGS, seriousAxeViolations } from './helpers';

// The whole point of the fixtures: they pass a static scan while failing a keyboard journey.
const PAGES = [
  { name: 'Cursed Checkout', path: CURSED },
  { name: 'Cursed Checkout (fixed)', path: CURSED_FIXED },
  { name: 'Cursed Checkout confirmation', path: CONFIRMATION },
  { name: 'Cursed Checkout confirmation (fixed)', path: CONFIRMATION_FIXED },
  { name: 'Haunted Settings', path: SETTINGS },
];

for (const target of PAGES) {
  test(`axe: ${target.name} has no serious or critical violations on load`, async ({ page }) => {
    await page.goto(target.path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    expect(await seriousAxeViolations(page)).toEqual([]);
  });
}
