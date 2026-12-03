import { expect, test } from '@playwright/test';
import { CURSED, CURSED_FIXED, CONFIRMATION, SETTINGS, tabTo } from './helpers';

// G-74: two judge-review nits on the fixtures themselves.

for (const path of ['/', CURSED, CURSED_FIXED, CONFIRMATION, SETTINGS]) {
  test(`favicon: ${path} declares an icon and never asks for /favicon.ico`, async ({ page }) => {
    const icoRequests: string[] = [];
    const errors: string[] = [];
    page.on('request', (request) => {
      if (new URL(request.url()).pathname.endsWith('/favicon.ico')) icoRequests.push(request.url());
    });
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });

    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.locator('link[rel="icon"]')).toHaveAttribute('href', /^data:image\/svg\+xml,/);
    // The icon request is made after load; wait for the network to settle before counting.
    await page.waitForLoadState('networkidle');

    expect(icoRequests).toEqual([]);
    expect(errors).toEqual([]);
  });
}

for (const path of [CURSED, CURSED_FIXED]) {
  test(`spacing: on ${path}, Join sits clear of the focused email field's focus ring`, async ({ page }) => {
    await page.goto(path);
    await tabTo(page, page.getByRole('button', { name: 'Checkout' }));
    await page.keyboard.press('Enter');

    const dialog = page.getByRole('dialog', { name: 'Join the Coven' });
    const email = dialog.getByRole('textbox', { name: /email/i });
    await expect(email).toBeFocused();

    // The ring is painted outline-width + outline-offset outside the field's border box.
    const ringBottom = await email.evaluate((element) => {
      const style = getComputedStyle(element);
      const ring = Number.parseFloat(style.outlineWidth) + Number.parseFloat(style.outlineOffset);
      return element.getBoundingClientRect().bottom + ring;
    });
    const joinTop = await dialog
      .getByRole('button', { name: 'Join', exact: true })
      .evaluate((element) => element.getBoundingClientRect().top);

    expect(joinTop - ringBottom, 'at least 6px between the focus ring and Join').toBeGreaterThanOrEqual(6);
  });
}
