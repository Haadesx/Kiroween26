import { expect, test } from '@playwright/test';
import { gotoApp } from './helpers';

test.use({ viewport: { width: 320, height: 640 } });

// WCAG 1.4.10 reflow: at 320 CSS px no replay control may overlap another, in either theme.
for (const theme of ['default', 'high-contrast'] as const) {
  test(`replay controls never overlap at 320px (${theme})`, async ({ page }) => {
    await gotoApp(page);
    if (theme === 'high-contrast') await page.getByRole('button', { name: 'High contrast' }).click();
    const boxes = await page
      .locator('.control-row > *')
      .evaluateAll((nodes) => nodes.map((node) => node.getBoundingClientRect().toJSON() as DOMRect));
    expect(boxes.length).toBeGreaterThan(3);
    for (let a = 0; a < boxes.length; a += 1) {
      for (let b = a + 1; b < boxes.length; b += 1) {
        const [p, q] = [boxes[a]!, boxes[b]!];
        const overlap =
          p.left < q.right - 0.5 && q.left < p.right - 0.5 && p.top < q.bottom - 0.5 && q.top < p.bottom - 0.5;
        expect(overlap, `controls ${a} and ${b} overlap`).toBe(false);
      }
    }
  });
}
