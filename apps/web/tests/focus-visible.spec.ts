import { expect, test } from '@playwright/test';
import { gotoApp } from './helpers';

interface FocusInfo {
  readonly tag: string;
  readonly role: string;
  readonly interactive: boolean;
  readonly focusVisible: boolean;
  readonly hasIndicator: boolean;
  readonly description: string;
}

test('visible focus: every interactive element reached by Tab shows a focus indicator', async ({
  page,
}) => {
  await gotoApp(page);

  const failures: string[] = [];
  let checked = 0;

  for (let i = 0; i < 60; i += 1) {
    const info = await page.evaluate((): FocusInfo | null => {
      const el = document.activeElement;
      if (!(el instanceof HTMLElement)) return null;

      const tag = el.tagName.toLowerCase();
      const role = el.getAttribute('role') ?? '';
      const interactive =
        ['a', 'button', 'select', 'input', 'textarea', 'summary'].includes(tag) ||
        ['button', 'link', 'checkbox', 'radio', 'switch', 'tab', 'combobox', 'menuitem'].includes(
          role,
        ) ||
        (el.hasAttribute('tabindex') && el.tabIndex >= 0);

      const style = getComputedStyle(el);
      const outlineWidth = Number.parseFloat(style.outlineWidth) || 0;
      const hasOutline = style.outlineStyle !== 'none' && outlineWidth > 0;
      const hasShadow = style.boxShadow.trim() !== '' && style.boxShadow !== 'none';
      const name = (el.getAttribute('aria-label') ?? el.textContent ?? '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 60);

      return {
        tag,
        role,
        interactive,
        focusVisible: el.matches(':focus-visible'),
        hasIndicator: hasOutline || hasShadow,
        description: `${tag}${role === '' ? '' : `[${role}]`} "${name}" outline=${style.outlineStyle} ${style.outlineWidth} boxShadow=${style.boxShadow}`,
      };
    });

    if (info === null || info.tag === 'body' || info.tag === 'html') break;

    if (info.interactive) {
      checked += 1;
      if (!info.focusVisible || !info.hasIndicator) failures.push(info.description);
    }

    await page.keyboard.press('Tab');
  }

  expect(checked, 'the walk should have checked several interactive elements').toBeGreaterThanOrEqual(
    8,
  );
  expect(
    failures,
    `Interactive elements without a visible focus indicator:\n${failures.join('\n')}`,
  ).toEqual([]);
});
