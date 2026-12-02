import { expect, type Locator, type Page } from '@playwright/test';

/** Everything the suite knows about the shell's accessible contract (KICKOFF §5.4). */

export async function gotoApp(page: Page): Promise<void> {
  await page.goto('/');
  await expect(page.getByRole('main')).toBeVisible();
}

/**
 * The bundled sample trace has no backwards focus step (its Email → Join dialog ring only wraps),
 * so the backwards-wisp UI would never render. This rewrites the sample's third Tab target
 * ("Remove Ghost Lantern", node 5061ba0a#3) in the served bundle so it sits above the logo: the
 * Tab from the logo (step 3) then moves against reading order. Call before `gotoApp`; a test that
 * relies on it fails on its own assertions if the sample ever changes and the rect is not found.
 */
export async function withBackwardsStep(page: Page): Promise<void> {
  // Root cause of the old helper's failure: loadTraces.ts lets a recorded golden trace win over
  // the sample for the same task id, so the page stopped showing the sample the tests assert on
  // (node 5061ba0a#3, #step-3). Fix: rename the golden's task id so the loader falls back to the
  // sample, then move the sample's one `y:180` rect above the logo (Tab from the logo, step 3,
  // now goes against reading order). Computed up front so a missing target throws here.
  const html = await (await page.request.get('/')).text();
  const src = /<script[^>]+src="([^"]+\.js)"/.exec(html)?.[1];
  if (src === undefined) throw new Error('withBackwardsStep: no <script src=...js> in the served index.html.');
  const scriptPath = new URL(src, 'http://localhost/').pathname;
  const original = await (await page.request.get(scriptPath)).text();

  const sampleMarker = '5061ba0a#3';
  const starts = [...original.matchAll(/task:\{id:`cursed-checkout`/g)].map((m) => m.index);
  const bounds = [...starts, original.length];
  const isSample = starts.map((start, k) => original.slice(start, bounds[k + 1]).includes(sampleMarker));
  const sampleCount = isSample.filter(Boolean).length;
  if (starts.length < 2 || sampleCount !== 1) {
    throw new Error(
      `withBackwardsStep: expected a golden and one sample trace for 'cursed-checkout' (the sample holds ${sampleMarker}); ` +
        `found ${starts.length} trace(s), ${sampleCount} with the marker. ` +
        'The bundled traces changed; update withBackwardsStep in apps/web/tests/helpers.ts.',
    );
  }

  let patched = original.slice(0, starts[0]);
  let yPatches = 0;
  starts.forEach((start, k) => {
    let chunk = original.slice(start, bounds[k + 1]);
    if (isSample[k]) {
      chunk = chunk.replace(/y:180(?![\d.])/g, () => {
        yPatches += 1;
        return 'y:10';
      });
    } else {
      chunk = chunk.replace('task:{id:`cursed-checkout`', 'task:{id:`cursed-checkout-golden-hidden`');
    }
    patched += chunk;
  });
  if (yPatches !== 1) {
    throw new Error(
      `withBackwardsStep: expected exactly one \`y:180\` rect in the sample trace, found ${yPatches}. ` +
        'The sample changed; update withBackwardsStep in apps/web/tests/helpers.ts.',
    );
  }

  await page.route(`**${scriptPath}`, (route) =>
    route.fulfill({ status: 200, contentType: 'text/javascript', body: patched }),
  );
}

export function skipLink(page: Page): Locator {
  return page.getByRole('link', { name: /skip/i }).first();
}

export async function stepItems(page: Page): Promise<Locator> {
  return page.locator('[data-testid="trace-steps"] li');
}

export async function liveRegion(page: Page): Promise<Locator> {
  return page.locator('[data-testid="live-region"]');
}

export async function taskPicker(page: Page): Promise<Locator> {
  return page.getByRole('combobox', { name: 'Task', exact: true });
}

export function summonPause(page: Page): Locator {
  return page.getByRole('button', { name: /^(summon|pause)\b/i }).first();
}

export function stepForward(page: Page): Locator {
  return page.getByRole('button', { name: /^step forward\b/i }).first();
}

export function stepBack(page: Page): Locator {
  return page.getByRole('button', { name: /^step back\b/i }).first();
}

export function showFix(page: Page): Locator {
  return page.getByRole('button', { name: /^show fix\b/i }).first();
}

export function tryItYourself(page: Page): Locator {
  return page.getByRole('link', { name: /^try it yourself\b/i }).first();
}

export function highContrast(page: Page): Locator {
  return page.getByRole('button', { name: /^high.?\s?contrast\b/i }).first();
}

export async function speedControl(page: Page): Promise<Locator> {
  const select = page.getByRole('combobox', { name: /speed/i });
  if ((await select.count()) > 0) return select.first();
  return page.getByRole('group', { name: /speed/i }).first();
}

export async function currentStep(page: Page): Promise<Locator> {
  return page.locator('[aria-current="step"]');
}

/** 1-based number of the highlighted step, or 0 when no step is current yet. */
export async function currentStepNumber(page: Page): Promise<number> {
  const marker = page.locator('[aria-current="step"]');
  if ((await marker.count()) === 0) return 0;
  const text = await marker.first().innerText();
  const match = /^Step\s+(\d+):/.exec(text.replace(/\s+/g, ' ').trim());
  return match?.[1] === undefined ? 0 : Number.parseInt(match[1], 10);
}

export async function findings(page: Page): Promise<Locator> {
  return page.locator('[data-testid="findings"]');
}

/** Focus a control and operate it with the keyboard, as a keyboard user would. */
export async function keyboardActivate(page: Page, locator: Locator, key = 'Enter'): Promise<void> {
  await locator.focus();
  await page.keyboard.press(key);
}

export interface FocusStop {
  readonly tag: string;
  readonly role: string;
  readonly name: string;
  readonly testId: string | null;
}

/** Press Tab once and describe the newly focused element. */
export async function tabStop(page: Page): Promise<FocusStop> {
  await page.keyboard.press('Tab');
  return describeActive(page);
}

export async function describeActive(page: Page): Promise<FocusStop> {
  return page.evaluate(() => {
    const el = document.activeElement;
    if (!(el instanceof HTMLElement)) {
      return { tag: 'none', role: '', name: '', testId: null };
    }
    const name = (() => {
      const labelledBy = el.getAttribute('aria-labelledby');
      if (labelledBy) {
        const text = labelledBy
          .split(/\s+/)
          .map((id) => document.getElementById(id)?.textContent ?? '')
          .join(' ')
          .replace(/\s+/g, ' ')
          .trim();
        if (text) return text;
      }
      const aria = el.getAttribute('aria-label');
      if (aria?.trim()) return aria.trim();
      if (el.id) {
        const forLabel = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
        if (forLabel?.textContent?.trim()) return forLabel.textContent.trim();
      }
      const wrapping = el.closest('label');
      if (wrapping?.textContent?.trim()) return wrapping.textContent.trim();
      if (el.tagName === 'SELECT') return 'select';
      return (el.textContent ?? '').replace(/\s+/g, ' ').trim();
    })();
    return {
      tag: el.tagName.toLowerCase(),
      role: el.getAttribute('role') ?? '',
      name: name.slice(0, 100),
      testId: el.getAttribute('data-testid'),
    };
  });
}

/** Tab up to `limit` times, returning every focus stop in order. */
export async function collectTabOrder(page: Page, limit: number): Promise<FocusStop[]> {
  const stops: FocusStop[] = [];
  for (let i = 0; i < limit; i += 1) {
    const stop = await tabStop(page);
    if (stop.tag === 'none' || stop.tag === 'body' || stop.tag === 'html') break;
    stops.push(stop);
  }
  return stops;
}

export async function selectedLabel(picker: Locator): Promise<string> {
  return picker.evaluate((el) => {
    if (el instanceof HTMLSelectElement) {
      return (el.options[el.selectedIndex]?.text ?? '').trim();
    }
    return '';
  });
}

/**
 * Switch the task picker using only the keyboard. Native selects are driven by
 * type-ahead (Chromium's headless select ignores arrow keys on a closed list);
 * radio groups use arrow keys; anything else is reached by Tab and activated.
 */
export async function selectTaskByKeyboard(page: Page, label: string): Promise<void> {
  const picker = await taskPicker(page);
  const tag = await picker.evaluate((el) => el.tagName.toLowerCase());

  if (tag === 'select') {
    await picker.focus();
    await picker.pressSequentially(label);
    await expect.poll(() => selectedLabel(picker)).toBe(label);
    return;
  }

  const radios = picker.getByRole('radio');
  if ((await radios.count()) > 0) {
    await radios.first().focus();
    for (let i = 0; i < 10; i += 1) {
      if (await picker.getByRole('radio', { name: label, exact: true }).isChecked()) break;
      await page.keyboard.press('ArrowDown');
    }
    await expect(picker.getByRole('radio', { name: label, exact: true })).toBeChecked();
    return;
  }

  // Last resort: buttons/links inside the picker, reached by Tab and activated by Enter.
  await page.evaluate(() => {
    const active = document.activeElement;
    if (active instanceof HTMLElement) active.blur();
  });
  for (let i = 0; i < 80; i += 1) {
    const stop = await tabStop(page);
    if (stop.name.toLowerCase().startsWith(label.toLowerCase())) {
      await page.keyboard.press('Enter');
      return;
    }
  }
  throw new Error(`task "${label}" was not reachable with Tab inside the task picker`);
}
