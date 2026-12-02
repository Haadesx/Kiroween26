import type { FocusSnapshot } from '@tabquest/core';
import { chromium, type Browser, type Page } from 'playwright';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { domSignature, focusLog, installRecorder, pressKey, snapshotFocus, stabilize, visibleText } from './index.js';

const LAUNCH_TIMEOUT = 120_000;
const TEST_TIMEOUT = 30_000;

let browser: Browser;

beforeAll(async () => {
  browser = await chromium.launch();
}, LAUNCH_TIMEOUT);

afterAll(async () => {
  await browser.close();
});

/**
 * Builds a page with `setContent` — no server — and installs the recorder *after* the content:
 * `setContent` keeps the window but drops document listeners, so a listener installed earlier would
 * never see a `focusin`.
 */
async function pageWith(html: string): Promise<Page> {
  const page = await browser.newPage();
  await page.setContent(html);
  await installRecorder(page);
  await stabilize(page);
  return page;
}

async function tabs(page: Page, count: number): Promise<FocusSnapshot[]> {
  const snapshots: FocusSnapshot[] = [];
  for (let i = 0; i < count; i++) snapshots.push(await pressKey(page, 'Tab'));
  return snapshots;
}

const TEN_FOCUSABLES = `<!doctype html><html lang="en"><body>
  <h1>Ten focusables</h1>
  <button id="one">One</button>
  <a id="two" href="#two">Two</a>
  <input id="three" aria-label="Three">
  <select id="four" aria-label="Four"><option>a</option></select>
  <textarea id="five" aria-label="Five"></textarea>
  <button id="six">Six</button>
  <button id="seven">Seven</button>
  <button id="eight">Eight</button>
  <button id="nine">Nine</button>
  <button id="ten">Ten</button>
</body></html>`;

const EXPECTED_TEN = ['#one', '#two', '#three', '#four', '#five', '#six', '#seven', '#eight', '#nine', '#ten'];

describe('pressKey', () => {
  it(
    'snapshots the ten focus positions reached by ten Tab presses',
    async () => {
      const page = await pageWith(TEN_FOCUSABLES);
      const snapshots = await tabs(page, 10);

      expect(snapshots.map((s) => s.selector)).toEqual(EXPECTED_TEN);
      expect(snapshots.map((s) => s.isBody)).toEqual(EXPECTED_TEN.map(() => false));
      expect(snapshots.map((s) => `${s.role}:${s.name}`)).toEqual([
        'button:One',
        'link:Two',
        'textbox:Three',
        'combobox:Four',
        'textbox:Five',
        'button:Six',
        'button:Seven',
        'button:Eight',
        'button:Nine',
        'button:Ten',
      ]);
      expect(snapshots[0]!.rect).not.toBeNull();
      expect(snapshots[0]!.rect!.w).toBeGreaterThan(0);
      await page.close();
    },
    TEST_TIMEOUT,
  );

  it(
    'gives identical snapshots, signatures and logs when the same page is recorded twice',
    async () => {
      const first = await pageWith(TEN_FOCUSABLES);
      const firstSnapshots = await tabs(first, 10);
      const firstSignature = await domSignature(first);
      const firstLog = await focusLog(first);
      await first.close();

      const second = await pageWith(TEN_FOCUSABLES);
      const secondSnapshots = await tabs(second, 10);
      const secondSignature = await domSignature(second);
      const secondLog = await focusLog(second);
      await second.close();

      expect(secondSnapshots).toEqual(firstSnapshots);
      expect(secondSignature).toEqual(firstSignature);
      expect(secondLog).toEqual(firstLog);
      expect(firstLog).toEqual(EXPECTED_TEN);
    },
    TEST_TIMEOUT,
  );

  it(
    'treats Space as a real space key',
    async () => {
      const page = await pageWith(TEN_FOCUSABLES);
      await pressKey(page, 'Tab');
      // Space on a button activates it; the button's own focus position is unchanged.
      const afterSpace = await pressKey(page, 'Space');
      expect(afterSpace.selector).toBe('#one');
      await page.close();
    },
    TEST_TIMEOUT,
  );
});

describe('inDialog', () => {
  it(
    'names the enclosing native modal dialog',
    async () => {
      const page = await pageWith(`<!doctype html><html lang="en"><body>
      <button id="open">Open</button>
      <dialog id="dlg" aria-label="Confirm delete"><button id="ok">OK</button><button id="cancel">Cancel</button></dialog>
      <script>document.getElementById('dlg').showModal();</script>
    </body></html>`);

      const snapshot = await snapshotFocus(page);
      expect(snapshot.selector).toBe('#ok'); // showModal() focuses the first control in the dialog
      expect(snapshot.inDialog).toBe('Confirm delete');
      expect((await domSignature(page)).openDialogs).toEqual(['Confirm delete']);
      await page.close();
    },
    TEST_TIMEOUT,
  );

  it(
    'names the enclosing role=dialog/aria-modal container',
    async () => {
      const page = await pageWith(`<!doctype html><html lang="en"><body>
      <button id="outside">Outside</button>
      <div id="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
        <h2 id="modal-title">Settings</h2>
        <button id="save">Save</button>
      </div>
    </body></html>`);

      const snapshots = await tabs(page, 2);
      expect(snapshots[0]!.selector).toBe('#outside');
      expect(snapshots[0]!.inDialog).toBeNull();
      expect(snapshots[1]!.selector).toBe('#save');
      expect(snapshots[1]!.inDialog).toBe('Settings');
      expect((await domSignature(page)).openDialogs).toEqual(['Settings']);
      await page.close();
    },
    TEST_TIMEOUT,
  );

  it(
    'matches the dialog itself when showModal() focuses it',
    async () => {
      // A dialog with no controls receives focus on itself; inDialog must still name it.
      const page = await pageWith(`<!doctype html><html lang="en"><body>
      <button id="open">Open</button>
      <dialog id="dlg" aria-label="Empty confirm"></dialog>
      <script>document.getElementById('dlg').showModal();</script>
    </body></html>`);

      const snapshot = await snapshotFocus(page);
      expect(snapshot.selector).toBe('#dlg');
      expect(snapshot.role).toBe('dialog');
      expect(snapshot.isBody).toBe(false);
      expect(snapshot.inDialog).toBe('Empty confirm');
      await page.close();
    },
    TEST_TIMEOUT,
  );
});

describe('isBody', () => {
  it(
    'reports the body once focus leaves the last control',
    async () => {
      const page = await pageWith('<button id="only">Only</button>');
      const onButton = await pressKey(page, 'Tab');
      expect(onButton.isBody).toBe(false);
      expect(onButton.selector).toBe('#only');

      const onBody = await pressKey(page, 'Tab');
      expect(onBody.isBody).toBe(true);
      expect(onBody.selector).toBe('body');
      expect(onBody.tag).toBe('body');
      expect(onBody.name).toBe('');
      expect(onBody.role).toBeNull();
      expect(onBody.rect).toBeNull();
      await page.close();
    },
    TEST_TIMEOUT,
  );
});

describe('visibleFocus', () => {
  it(
    'is true for an outlined control and false for outline:none',
    async () => {
      const page = await pageWith(`<!doctype html><html lang="en"><body>
      <button id="ring" style="outline: 3px solid rgb(255, 0, 0)">Ring</button>
      <button id="noring" style="outline: none">No ring</button>
    </body></html>`);

      const snapshots = await tabs(page, 2);
      expect(snapshots[0]!.selector).toBe('#ring');
      expect(snapshots[0]!.visibleFocus).toBe(true);
      expect(snapshots[1]!.selector).toBe('#noring');
      expect(snapshots[1]!.visibleFocus).toBe(false);
      await page.close();
    },
    TEST_TIMEOUT,
  );

  it(
    'ignores rings that paint no pixels and accepts a real box-shadow',
    async () => {
      const page = await pageWith(`<!doctype html><html lang="en"><body>
      <button id="invisible" style="outline: 2px solid transparent; box-shadow: 0 0 0 0 rgb(255, 0, 0)">Invisible</button>
      <button id="shadowed" style="outline: none; box-shadow: 0 0 0 3px rgb(255, 0, 0)">Shadowed</button>
    </body></html>`);

      const snapshots = await tabs(page, 2);
      expect(snapshots[0]!.selector).toBe('#invisible');
      expect(snapshots[0]!.visibleFocus).toBe(false);
      expect(snapshots[1]!.selector).toBe('#shadowed');
      expect(snapshots[1]!.visibleFocus).toBe(true);
      await page.close();
    },
    TEST_TIMEOUT,
  );
});

describe('selector fallbacks', () => {
  it(
    'uses the id when it is unique',
    async () => {
      const page = await pageWith('<button id="by-id">By id</button>');
      expect((await pressKey(page, 'Tab')).selector).toBe('#by-id');
      await page.close();
    },
    TEST_TIMEOUT,
  );

  it(
    'uses data-testid when there is no usable id',
    async () => {
      const page = await pageWith('<button data-testid="by-testid">By test id</button>');
      expect((await pressKey(page, 'Tab')).selector).toBe('[data-testid="by-testid"]');
      await page.close();
    },
    TEST_TIMEOUT,
  );

  it(
    'uses a Playwright role selector when the role and name are unique',
    async () => {
      const page = await pageWith('<button aria-label="By role">Visible label</button>');
      expect((await pressKey(page, 'Tab')).selector).toBe('role=button[name="By role"]');
      await page.close();
    },
    TEST_TIMEOUT,
  );

  it(
    'falls back to an nth-of-type path when role and name are ambiguous',
    async () => {
      const page = await pageWith('<button>Dup</button><button>Dup</button>');
      const snapshots = await tabs(page, 2);
      expect(snapshots.map((s) => s.selector)).toEqual([
        'body > button:nth-of-type(1)',
        'body > button:nth-of-type(2)',
      ]);
      expect(snapshots.map((s) => s.name)).toEqual(['Dup', 'Dup']);
      await page.close();
    },
    TEST_TIMEOUT,
  );
});

describe('role', () => {
  it(
    'maps a named section to region and leaves an anonymous one without a role',
    async () => {
      const page = await pageWith(`<!doctype html><html lang="en"><body>
      <section id="products" tabindex="0" aria-label="Products"><button id="buy">Buy</button></section>
      <section id="unnamed" tabindex="0">Loose text</section>
    </body></html>`);

      const snapshots = await tabs(page, 3);
      expect(snapshots.map((s) => `${s.selector}:${String(s.role)}`)).toEqual([
        '#products:region',
        '#buy:button',
        '#unnamed:null',
      ]);
      await page.close();
    },
    TEST_TIMEOUT,
  );
});

describe('domSignature', () => {
  it(
    'changes when a dialog opens',
    async () => {
      const page = await pageWith(`<!doctype html><html lang="en"><body>
      <button id="open" onclick="document.getElementById('dlg').showModal()">Open</button>
      <dialog id="dlg" aria-label="Confirm"><button id="ok">OK</button></dialog>
    </body></html>`);

      const before = await domSignature(page);
      expect(before.openDialogs).toEqual([]);

      await pressKey(page, 'Tab'); // focus Open
      await page.keyboard.press('Enter'); // Enter activates the button, which opens the dialog
      await stabilize(page);
      const after = await domSignature(page);

      expect(after.openDialogs).toEqual(['Confirm']);
      expect(after.focusableHash).not.toBe(before.focusableHash);
      expect((await snapshotFocus(page)).inDialog).toBe('Confirm');
      await page.close();
    },
    TEST_TIMEOUT,
  );

  it(
    'lists aria-expanded controls by name',
    async () => {
      const page = await pageWith(`<!doctype html><html lang="en"><body>
      <button aria-expanded="true" aria-controls="panel">Menu</button>
      <div id="panel">Links</div>
      <button aria-expanded="false">Closed</button>
    </body></html>`);

      expect((await domSignature(page)).expanded).toEqual(['Menu']);
      await page.close();
    },
    TEST_TIMEOUT,
  );

  it(
    'reports pathname + search only, dropping the origin and the hash',
    async () => {
      const page = await pageWith('<p>Haunted</p><script>location.hash = "frag";</script>');
      const signature = await domSignature(page);
      const url = new URL(page.url());

      expect(signature.url).toBe(url.pathname + url.search);
      expect(signature.url).not.toContain('#');
      expect(signature.url).not.toContain('://');
      await page.close();
    },
    TEST_TIMEOUT,
  );

  it(
    'hashes the visible tabbable controls as eight lowercase hex digits',
    async () => {
      const page = await pageWith(TEN_FOCUSABLES);
      const signature = await domSignature(page);
      expect(signature.focusableHash).toMatch(/^[0-9a-f]{8}$/);
      await page.close();
    },
    TEST_TIMEOUT,
  );

  it(
    'hashes in tab order, so swapping positive tabindex changes the hash',
    async () => {
      // Same source order and same selectors in both pages; only the positive tabindex values move.
      const swapped = await pageWith(`<!doctype html><html lang="en"><body>
      <button id="b" tabindex="2">Same</button>
      <button id="b" tabindex="1">Same</button>
    </body></html>`);
      const swappedFirst = await pressKey(swapped, 'Tab');
      const swappedSignature = await domSignature(swapped);
      await swapped.close();

      const declared = await pageWith(`<!doctype html><html lang="en"><body>
      <button id="b" tabindex="1">Same</button>
      <button id="b" tabindex="2">Same</button>
    </body></html>`);
      const declaredFirst = await pressKey(declared, 'Tab');
      const declaredSignature = await domSignature(declared);
      await declared.close();

      expect(swappedFirst.selector).toBe('body > button:nth-of-type(2)');
      expect(declaredFirst.selector).toBe('body > button:nth-of-type(1)');
      expect(swappedSignature.focusableHash).not.toBe(declaredSignature.focusableHash);
    },
    TEST_TIMEOUT,
  );

  it(
    'puts a positive tabindex before a native control, in both hash and real Tab order',
    async () => {
      // Browsers visit positive tabindex controls first, so `#pos` is the first tab stop even
      // though `#native` comes first in the source.
      const withPositive = await pageWith(`<!doctype html><html lang="en"><body>
      <button id="native">Native</button>
      <button id="pos" tabindex="1">Positive</button>
    </body></html>`);
      const positiveFirst = await pressKey(withPositive, 'Tab');
      const positiveSignature = await domSignature(withPositive);
      await withPositive.close();

      const plain = await pageWith(`<!doctype html><html lang="en"><body>
      <button id="native">Native</button>
      <button id="pos">Positive</button>
    </body></html>`);
      const plainFirst = await pressKey(plain, 'Tab');
      const plainSignature = await domSignature(plain);
      await plain.close();

      expect(positiveFirst.selector).toBe('#pos');
      expect(plainFirst.selector).toBe('#native');
      // Removing the tabindex changes keyboard navigation, so it must change the hash too.
      expect(positiveSignature.focusableHash).not.toBe(plainSignature.focusableHash);
    },
    TEST_TIMEOUT,
  );

  it(
    'counts only the checked radio of a group as a tab stop',
    async () => {
      const secondChecked = await pageWith(`<!doctype html><html lang="en"><body>
      <input type="radio" name="size" id="small">
      <input type="radio" name="size" id="large" checked>
    </body></html>`);
      const secondFocus = await pressKey(secondChecked, 'Tab');
      const secondSignature = await domSignature(secondChecked);
      await secondChecked.close();

      const firstChecked = await pageWith(`<!doctype html><html lang="en"><body>
      <input type="radio" name="size" id="small" checked>
      <input type="radio" name="size" id="large">
    </body></html>`);
      const firstFocus = await pressKey(firstChecked, 'Tab');
      const firstSignature = await domSignature(firstChecked);
      await firstChecked.close();

      // Tab lands on the checked radio, and which one is checked is part of the keyboard state.
      expect(secondFocus.selector).toBe('#large');
      expect(firstFocus.selector).toBe('#small');
      expect(secondSignature.focusableHash).not.toBe(firstSignature.focusableHash);
    },
    TEST_TIMEOUT,
  );

  it(
    'does not report a modal that is still hidden as an open dialog',
    async () => {
      const page = await pageWith(`<!doctype html><html lang="en"><body>
      <button id="open" onclick="document.getElementById('modal').hidden = false">Open</button>
      <div id="modal" role="dialog" aria-modal="true" aria-label="Hidden until opened" hidden>
        <button id="confirm">Confirm</button>
      </div>
    </body></html>`);

      expect((await domSignature(page)).openDialogs).toEqual([]);

      await pressKey(page, 'Tab'); // focus Open
      await page.keyboard.press('Enter'); // reveals the modal
      await stabilize(page);
      expect((await domSignature(page)).openDialogs).toEqual(['Hidden until opened']);
      await page.close();
    },
    TEST_TIMEOUT,
  );
});

describe('focusLog', () => {
  it(
    'keeps the selectors in focus order for a page built with setContent',
    async () => {
      const page = await pageWith(TEN_FOCUSABLES);
      await tabs(page, 3);
      expect(await focusLog(page)).toEqual(['#one', '#two', '#three']);
      await page.close();
    },
    TEST_TIMEOUT,
  );

  it(
    'restarts on a second install instead of logging every focus twice',
    async () => {
      const page = await browser.newPage();
      await page.setContent('<button id="a">A</button><button id="b">B</button>');
      await installRecorder(page);
      await pressKey(page, 'Tab');
      expect(await focusLog(page)).toEqual(['#a']);

      await installRecorder(page); // idempotent: one listener, a fresh log
      await pressKey(page, 'Tab');
      expect(await focusLog(page)).toEqual(['#b']);
      await page.close();
    },
    TEST_TIMEOUT,
  );

  it(
    'works when installed before setContent and again afterwards',
    async () => {
      const page = await browser.newPage();
      await installRecorder(page); // for the about:blank document
      await page.setContent('<button id="a">A</button>'); // drops the listener, keeps window
      await installRecorder(page); // restores it on the new content

      await pressKey(page, 'Tab');
      expect(await focusLog(page)).toEqual(['#a']);
      await page.close();
    },
    TEST_TIMEOUT,
  );

  it(
    'survives a real navigation when installed before goto',
    async () => {
      const page = await browser.newPage();
      await installRecorder(page);
      const html = '<button id="a">A</button><button data-testid="b">B</button>';
      await page.goto(`data:text/html,${encodeURIComponent(html)}`);

      await pressKey(page, 'Tab');
      await pressKey(page, 'Tab');
      expect(await focusLog(page)).toEqual(['#a', '[data-testid="b"]']);
      await page.close();
    },
    TEST_TIMEOUT,
  );
});

describe('navigation', () => {
  it(
    'recovers when the pressed key navigates and the new document swaps again',
    async () => {
      const page = await browser.newPage();
      await installRecorder(page);
      // Served by Playwright's own routing: real HTTP navigations, no listening server.
      await page.route('**/*', async (route) => {
        const { pathname } = new URL(route.request().url());
        if (pathname === '/start') {
          await route.fulfill({ status: 200, contentType: 'text/html', body: '<a id="go" href="/next">Next</a>' });
        } else if (pathname === '/next') {
          // The second document replaces itself, so the recorder settles through two swaps.
          await route.fulfill({
            status: 200,
            contentType: 'text/html',
            body: '<meta http-equiv="refresh" content="0;url=/final"><p>One moment</p>',
          });
        } else {
          await route.fulfill({
            status: 200,
            contentType: 'text/html',
            body: '<h1>Arrived</h1><a id="again" href="/again">Again</a>',
          });
        }
      });
      await page.goto('http://tabquest.test/start');

      expect((await pressKey(page, 'Tab')).selector).toBe('#go');

      // Must not throw while the document under it is replaced; then the redirect completes.
      await pressKey(page, 'Enter');
      await page.waitForURL('**/final');

      expect(page.url()).toBe('http://tabquest.test/final');
      expect(await visibleText(page)).toContain('Arrived');
      expect((await snapshotFocus(page)).isBody).toBe(true);
      await page.close();
    },
    TEST_TIMEOUT,
  );

  it(
    'still propagates failures that are not document swaps',
    async () => {
      const page = await browser.newPage();
      await installRecorder(page);
      await page.setContent('<button id="x">X</button>');
      await page.close();
      await expect(pressKey(page, 'Tab')).rejects.toThrow(/closed/i);
    },
    TEST_TIMEOUT,
  );
});

describe('visibleText', () => {
  it(
    'returns document.body.innerText',
    async () => {
      const page = await pageWith('<h1>Haunted checkout</h1><p>Total: $13.00</p>');
      const text = await visibleText(page);
      expect(text).toContain('Haunted checkout');
      expect(text).toContain('Total: $13.00');
      await page.close();
    },
    TEST_TIMEOUT,
  );
});
