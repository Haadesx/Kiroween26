import { expect, test } from '@playwright/test';
import {
  CURSED,
  closeControl,
  fightThePromoModal,
  focusIsInside,
  snapshotFocus,
  tabTo,
} from './helpers';

test('cursed: the promo modal keeps a keyboard user inside it', async ({ page }) => {
  await page.goto(CURSED);

  const dialog = page.getByRole('dialog', { name: 'Join the Coven' });
  const close = closeControl(dialog);

  await tabTo(page, page.getByRole('button', { name: 'Checkout' }));
  await page.keyboard.press('Enter');

  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('textbox', { name: /email/i })).toBeFocused();

  // 10 forward, 10 backward, 3 escapes: the custom keydown handler must never let focus out.
  const sequence = [];
  for (let i = 0; i < 10; i += 1) {
    await page.keyboard.press('Tab');
    sequence.push({ i, step: await snapshotFocus(page) });
  }
  for (let i = 0; i < 10; i += 1) {
    await page.keyboard.press('Shift+Tab');
    sequence.push({ i, step: await snapshotFocus(page) });
  }
  for (let i = 0; i < 3; i += 1) {
    await page.keyboard.press('Escape');
    sequence.push({ i, step: await snapshotFocus(page) });
  }
  for (const { i, step } of sequence) {
    expect(step.inDialog, `press ${i + 1} of the loop moved focus out of the dialog`).toBe(true);
    expect(step.id, `press ${i + 1} of the loop lost focus to <body>`).not.toBe('<none>');
  }

  // Escape is swallowed, so the modal is still there after three of them.
  await expect(dialog).toBeVisible();

  // The dismiss control is mouse-only: it is not in the tab ring.
  expect(await close.evaluate((el) => (el as HTMLElement).tabIndex)).toBe(-1);

  // Submitting with an empty email is refused, and refusing does not release the user.
  await tabTo(page, dialog.getByRole('button', { name: 'Join', exact: true }));
  await page.keyboard.press('Enter');
  await expect(dialog).toBeVisible();
  expect(await focusIsInside(dialog)).toBe(true);
});

test('cursed: a valid email is no way out of the promo modal', async ({ page }) => {
  await page.goto(CURSED);

  const dialog = page.getByRole('dialog', { name: 'Join the Coven' });
  await tabTo(page, page.getByRole('button', { name: 'Checkout' }));
  await page.keyboard.press('Enter');
  await expect(dialog).toBeVisible();

  const email = dialog.getByRole('textbox', { name: /email/i });
  await expect(email).toBeFocused();
  await email.pressSequentially('witch@potionpantry.example');

  await tabTo(page, dialog.getByRole('button', { name: 'Join', exact: true }));
  await page.keyboard.press('Enter');

  // Succeeding at the only keyboard path must not be a way out: the trap is absolute.
  await expect(dialog).toBeVisible();
  expect(await focusIsInside(dialog)).toBe(true);

  for (let i = 0; i < 10; i += 1) {
    await page.keyboard.press('Tab');
    expect((await snapshotFocus(page)).inDialog, `Tab ${i + 1} left the dialog after a valid join`).toBe(true);
  }

  await page.keyboard.press('Escape');
  await expect(dialog).toBeVisible();
});

test('cursed: Place order is visible but unreachable by keyboard', async ({ page }) => {
  await page.goto(CURSED);

  const dialog = page.getByRole('dialog', { name: 'Join the Coven' });
  await tabTo(page, page.getByRole('button', { name: 'Checkout' }));
  await page.keyboard.press('Enter');
  await expect(dialog).toBeVisible();

  // The only way past the modal is a mouse click on the non-focusable "×".
  await closeControl(dialog).click();
  await expect(dialog).toBeHidden();

  const placeOrder = page.getByText('Place order', { exact: true }).first();
  await expect(placeOrder).toBeVisible();
  expect(await placeOrder.evaluate((el) => el.tagName)).not.toBe('BUTTON');
  expect(await placeOrder.evaluate((el) => (el as HTMLElement).tabIndex)).toBe(-1);

  // Tab the whole page twice over; Place order must never take focus.
  for (let i = 0; i < 40; i += 1) {
    await page.keyboard.press('Tab');
    expect(
      await placeOrder.evaluate((el) => el === document.activeElement),
      `Tab ${i + 1} landed on the Place order element`,
    ).toBe(false);
  }
});

test('cursed: two fresh contexts produce the same focus sequence', async ({ browser }) => {
  // Contexts created by hand bypass Playwright's managed `context` fixture, so pass the base URL
  // through explicitly instead of relying on `use.baseURL` being inherited.
  const { baseURL } = test.info().project.use;

  const runOnce = async () => {
    const context = await browser.newContext({ baseURL });
    const page = await context.newPage();
    try {
      await page.goto(CURSED);
      return (await fightThePromoModal(page)).map((step) => step.id);
    } finally {
      await context.close();
    }
  };

  const [first, second] = [await runOnce(), await runOnce()];

  // Guard against a vacuous pass: the sequence must be the real journey, not 25 copies of nothing.
  expect(first).toHaveLength(25);
  expect(first).toContain('checkout');
  expect(first).toEqual(second);
});
