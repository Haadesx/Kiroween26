// Codegen contract (G-21): deterministic output, the desired-behaviour polarity, and a file a
// TypeScript project can compile. AT5 (red on cursed, green on fixed) runs the generated spec in
// Playwright; that needs the fixtures on disk, so it lives outside this suite.
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { promisify } from 'node:util';
import { afterAll, describe, expect, it } from 'vitest';
import type { Finding, Key, Predicate, TaskSpec, Trace } from '@tabquest/core';
import { generateSpec, specFileName } from './index.js';

const run = promisify(execFile);
const require = createRequire(import.meta.url);
const sampleUrl = new URL('../../../../traces/sample/cursed.sample.trace.json', import.meta.url);

async function readSample(): Promise<Trace> {
  return JSON.parse(await readFile(sampleUrl, 'utf8')) as Trace;
}

/** A copy of the sample with `findings` and/or a `goal` replaced, for the branches the sample lacks. */
function variant(mutate: (trace: Trace) => void): Promise<Trace> {
  return readSample().then((trace) => {
    mutate(trace);
    return trace;
  });
}

const completedFinding = (replay: Key[]): Finding => ({
  kind: 'completed',
  nodes: ['5544bfb9#1'],
  container: null,
  replay,
  explanation: 'The goal is reachable in 3 key presses.',
});

const trap = (trace: Trace): Finding => {
  const found = trace.findings.find((finding) => finding.kind === 'trap');
  if (found === undefined) throw new Error('sample trace has no trap');
  return found;
};

const goal = (predicate: Predicate): TaskSpec['goal'] => predicate;

const tempDirs: string[] = [];

afterAll(async () => {
  await Promise.all(tempDirs.map((dir) => rm(dir, { recursive: true, force: true })));
});

describe('generateSpec', () => {
  it('is byte-stable across runs and across a fresh parse of the trace', async () => {
    const first = generateSpec(await readSample());
    const second = generateSpec(await readSample());
    expect(second).toBe(first);
    expect(first.length).toBeGreaterThan(0);
  });

  it('asserts the desired behaviour for a trap: replay, Escape, dialog gone', async () => {
    const spec = generateSpec(await readSample());
    expect(spec).toContain(`test("trap: dialog 'Join the Coven' can be left with Escape"`);
    // The replay is split at the key that opens the dialog, so the opener can be asserted first.
    expect(spec).toContain(`await replayKeys(page, ['Tab', 'Shift+Tab']);`);
    expect(spec).toContain(`await replayKeys(page, ['Enter']);`);
    expect(spec).toContain(`await page.keyboard.press('Escape');`);
    // The assertions must be "the dialog is gone and focus left it", never "focus is still inside".
    expect(spec).toContain(`await page.keyboard.press('Escape');`);
    expect(spec).toContain('await expect(dialog).toBeHidden();');
    // Premise before postcondition: toBeHidden() also passes when the dialog never appeared,
    // so the generated test has to prove the replay opened it before it proves it closes.
    const visibleAt = spec.indexOf('await expect(dialog).toBeVisible();');
    const escapeAt = spec.indexOf("await page.keyboard.press('Escape');");
    expect(visibleAt).toBeGreaterThan(-1);
    expect(visibleAt).toBeLessThan(escapeAt);
    expect(spec).toContain('await expect.poll(() => focusInside(dialog)).toBe(false);');
  });

  it('reports a trap with no dialog container as a comment instead of a broken test', async () => {
    const trace = await variant((it) => {
      it.findings = [
        ...it.findings,
        {
          kind: 'trap',
          nodes: ['5061ba0a#5'],
          container: null,
          replay: ['Tab'],
          explanation: 'Keyboard trap: focus cycles through 4 control(s) and no key leaves.',
        },
      ];
    });
    const spec = generateSpec(trace);
    expect(spec).toContain('// trap with no dialog container, not exported: Keyboard trap: focus cycles');
    // Only the dialog trap becomes a test: Escape plus the close control are not seen in the sample.
    expect(spec.match(/^test\("trap/gm)?.length).toBe(1);
  });

  it('emits no close-control test when the traced container has no focusable close control', async () => {
    const spec = generateSpec(await readSample());
    expect(spec).not.toContain('tabToControl');
  });

  it('emits a Tab + Enter close-control test when the trace recorded one', async () => {
    const trace = await variant((it) => {
      it.nodes['5544bfb9#2'] = {
        macro: '5544bfb9',
        focus: {
          selector: '#promo-close',
          role: 'button',
          name: 'Close',
          tag: 'button',
          inDialog: 'Join the Coven',
          rect: { x: 620, y: 120, w: 32, h: 32 },
          visibleFocus: true,
          isBody: false,
        },
      };
      const found = trap(it);
      found.nodes = [...found.nodes, '5544bfb9#2'];
    });
    const spec = generateSpec(trace);
    expect(spec).toContain(`"trap: dialog 'Join the Coven' can be left with its close control"`);
    expect(spec).toContain(`await tabToControl(page, 'button', 'Close', 12);`);
    expect(spec).toContain(`await page.keyboard.press('Enter');`);
  });

  it('emits no goal test when the trace never completed, only a comment', async () => {
    const spec = generateSpec(await readSample());
    // claude-orch, 2026-12-02: no goal test without a completed finding. test.fail would report a
    // broken page as passing (Codex review, P1); a plain failing test would be permanent noise.
    expect(spec).not.toContain('test.fail');
    expect(spec).not.toContain(`test("goal:`);
    expect(spec).toContain("// goal: text 'Order placed' is visible — not exported");
    expect(spec).toContain('// no keyboard path to the goal was recorded; regenerate from the fixed trace');
  });

  it('emits a skipped placeholder — never a passing no-op — when a blocked-only trace has nothing to assert', async () => {
    const trace = await variant((it) => {
      it.findings = [
        {
          kind: 'blocked',
          nodes: ['5061ba0a#0'],
          container: null,
          replay: [],
          explanation: 'The goal was never reached.',
        },
      ];
    });
    const spec = generateSpec(trace);
    // A passing no-op would report a page as checked that was never exercised (Codex review, P1).
    expect(spec).toContain('// skipped: no trap or completed goal in the trace');
    expect(spec).toContain('test.skip("no testable finding in this trace"');
    expect(spec.match(/^test\(/gm)).toBeNull();
  });

  it('replays every key after the opener, so a trap reached later inside the dialog still reproduces', async () => {
    const trace = await variant((it) => {
      it.findings = it.findings.filter((finding) => finding.kind === 'trap').slice(0, 1);
      const found = trap(it);
      // The trapped ring is only reached after one more key inside the dialog.
      found.nodes = ['5544bfb9#1'];
      found.replay = ['Tab', 'Shift+Tab', 'Enter', 'Tab'];
    });
    const spec = generateSpec(trace);
    expect(spec).toContain(`await replayKeys(page, ['Tab', 'Shift+Tab']);`);
    // The activating key keeps its tail: Enter *and* the Tab that reaches the trap.
    expect(spec).toContain(`await replayKeys(page, ['Enter', 'Tab']);`);
    expect(spec).toContain(`await expect(page.locator('#checkout')).toBeFocused();`);
  });

  it("takes a nested dialog's opener from the dialog that contains it, not from the page", async () => {
    const trace = await variant((it) => {
      // A second dialog opens from inside "Join the Coven", and the trap lives in that inner dialog.
      it.macros['1nner01'] = {
        url: '/cursed-checkout/',
        openDialogs: ['Join the Coven', 'Inner dialog'],
        expanded: [],
        focusableHash: 'c0ffee01',
      };
      it.nodes['1nner01#0'] = {
        macro: '1nner01',
        focus: {
          selector: '#inner-ok',
          role: 'button',
          name: 'Continue',
          tag: 'button',
          inDialog: 'Inner dialog',
          rect: { x: 400, y: 300, w: 100, h: 40 },
          visibleFocus: true,
          isBody: false,
        },
      };
      // #coven-join (the Join button, inside "Join the Coven") opens the inner dialog. The sample's
      // self-loop on that key is replaced, because a real trace has one observation per (node, key).
      it.edges = it.edges.filter((edge) => !(edge.from === '5544bfb9#1' && edge.key === 'Enter'));
      it.edges.push({ from: '5544bfb9#1', key: 'Enter', to: '1nner01#0' });
      it.findings = [
        {
          kind: 'trap',
          nodes: ['1nner01#0'],
          container: 'Inner dialog',
          // body -> Tab -> Shift+Tab (#checkout) -> Enter (Join dialog) -> Tab (Join) -> Enter (inner)
          replay: ['Tab', 'Shift+Tab', 'Enter', 'Tab', 'Enter'],
          explanation: "Keyboard trap in dialog 'Inner dialog': no key leaves.",
        },
      ];
    });
    const spec = generateSpec(trace);
    // The opener is the Join button inside the outer dialog, not #checkout and not #inner-ok.
    expect(spec).toContain(`await expect(page.locator('#coven-join')).toBeFocused();`);
    expect(spec).not.toContain(`page.locator('#checkout')`);
    expect(spec).not.toContain(`page.locator('#inner-ok')`);
    // The whole replay is still replayed, split at the transition into the inner dialog.
    expect(spec).toContain(`await replayKeys(page, ['Tab', 'Shift+Tab', 'Enter', 'Tab']);`);
    expect(spec).toContain(`await replayKeys(page, ['Enter']);`);

    // Scoped to the trapped dialog: closing it returns focus to the parent dialog, which must not
    // be reported as "focus is still inside a dialog" (Codex review on #66).
    expect(spec).toContain('const trapped = await focusInside(dialog);');
    expect(spec).toContain('await expect.poll(() => focusInside(dialog)).toBe(false);');
    expect(spec).not.toContain('focusInsideDialog(page)');
  });

  it('picks the opener the finding replay actually used, not the lowest-id inbound edge', async () => {
    const trace = await variant((it) => {
      // A second control also opens the same dialog, and its NodeId sorts before #checkout's.
      it.nodes['5061ba0a#1'] = {
        macro: '5061ba0a',
        focus: {
          selector: '#skip-to-cart',
          role: 'button',
          name: 'Open promo',
          tag: 'button',
          inDialog: null,
          rect: { x: 8, y: 8, w: 120, h: 32 },
          visibleFocus: true,
          isBody: false,
        },
      };
      it.edges.push({ from: '5061ba0a#1', key: 'Enter', to: '5544bfb9#0' });
    });
    const spec = generateSpec(trace);
    // The finding replays Tab → Shift+Tab → Enter, i.e. through #checkout, so #checkout is the opener.
    expect(spec).toContain(`await expect(page.locator('#checkout')).toBeFocused();`);
    expect(spec).not.toContain(`page.locator('#skip-to-cart')`);
  });

  it('asserts that the close control restores focus to the opener', async () => {
    const spec = generateSpec(await readSample());
    // #checkout opens the promo dialog in the sample trace, so Escape must hand focus back to it.
    expect(spec).toContain(`await expect(page.locator('#checkout')).toBeFocused();`);
  });

  it('asserts the recorded keyboard path for a completed finding', async () => {
    const trace = await variant((it) => {
      it.findings = [completedFinding(['Tab', 'Shift+Tab', 'Enter', 'Tab'])];
    });
    const spec = generateSpec(trace);
    expect(spec).not.toContain('No trace found a keyboard route');
    expect(spec).toContain(`test("goal: text 'Order placed' is visible"`);
    expect(spec).toContain(`await replayKeys(page, ['Tab', 'Shift+Tab', 'Enter', 'Tab']);`);
    expect(spec).toContain(`await expect(page.getByText('Order placed')).toBeVisible();`);
  });

  it('renders every predicate type, including composed goals', async () => {
    const trace = await variant((it) => {
      it.findings = [completedFinding(['Tab'])];
      it.task.goal = goal({
        type: 'any',
        of: [
          {
            type: 'all',
            of: [
              { type: 'textVisible', text: 'Order placed' },
              { type: 'focused', role: 'link', name: 'Home' },
            ],
          },
          { type: 'urlMatches', pattern: '/confirmation' },
        ],
      });
    });
    const spec = generateSpec(trace);
    expect(spec).toContain('await expect');
    expect(spec).toContain(`await page.getByText('Order placed').isVisible()`);
    expect(spec).toContain(`await isFocused(page, 'link', 'Home')`);
    expect(spec).toContain(`new RegExp('/confirmation').test(page.url())`);
    expect(spec).toContain('.toBe(true);');
  });

  it('asserts urlMatches and focused goals with native matchers', async () => {
    const urlGoal = await variant((it) => {
      it.findings = [completedFinding(['Tab'])];
      it.task.goal = goal({ type: 'urlMatches', pattern: '/cursed-checkout/confirmation' });
    });
    expect(generateSpec(urlGoal)).toContain(
      `await expect(page).toHaveURL(new RegExp('/cursed-checkout/confirmation'));`,
    );

    const focusGoal = await variant((it) => {
      it.findings = [completedFinding(['Tab'])];
      it.task.goal = goal({ type: 'focused', role: 'button', name: 'Place order' });
    });
    expect(generateSpec(focusGoal)).toContain(`await expect(byRole(page, 'button', 'Place order')).toBeFocused();`);
  });

  it('escapes a container name that would break the generated string literal', async () => {
    const trace = await variant((it) => {
      trap(it).container = "The Coven's Portal";
    });
    const spec = generateSpec(trace);
    expect(spec).toContain(`"The Coven's Portal"`);
    expect(spec).toContain(`const dialog = page.getByRole('dialog', { name: "The Coven's Portal" });`);
  });

  it('keeps a repo-relative startUrl and reads the base from the environment', async () => {
    const spec = generateSpec(await readSample());
    expect(spec).toContain(`'cursed-checkout/'`);
    expect(spec).toContain(`process.env.TABQUEST_BASE_URL ?? 'http://localhost:4173/'`);
    expect(spec).toContain(`replace(/\\/?$/, '/')`);
  });

  it('lets TABQUEST_TASK_URL point the same spec at the fixed fixture', async () => {
    const spec = generateSpec(await readSample());
    // AT5: one generated file, run against /cursed-checkout/ and then ?fixed=1.
    expect(spec).toContain(['const TASK_URL =', '  process.env.TABQUEST_TASK_URL ??', '  new URL('].join('\n'));
  });

  it('names the file after the task id', async () => {
    expect(specFileName('cursed-checkout')).toBe('cursed-checkout.spec.ts');
    expect(specFileName('../escape')).toBe('..-escape.spec.ts');
  });

  it('compiles with tsc --strict for the sample and for a completed goal', async () => {
    // Inside the package on purpose: '@playwright/test' and @types/node must resolve from here.
    const dir = await mkdtemp(join(import.meta.dirname, '..', '..', '.tmp-codegen-'));
    tempDirs.push(dir);
    const tsc = require.resolve('typescript/bin/tsc');

    const sample = join(dir, specFileName('cursed-checkout'));
    await writeFile(sample, generateSpec(await readSample()), 'utf8');

    const completed = await variant((it) => {
      it.findings = [completedFinding(['Tab', 'Enter'])];
      it.task.goal = goal({
        type: 'all',
        of: [
          { type: 'textVisible', text: 'Order placed' },
          { type: 'urlMatches', pattern: '/confirmation' },
        ],
      });
    });
    const completedFile = join(dir, specFileName('cursed-checkout-fixed'));
    await writeFile(completedFile, generateSpec(completed), 'utf8');

    const result = await run(process.execPath, [
      tsc,
      // TS 6 refuses to mix a tsconfig.json with explicit files; this check is deliberately standalone.
      '--ignoreConfig',
      '--noEmit',
      '--strict',
      '--target',
      'ES2022',
      '--module',
      'NodeNext',
      '--moduleResolution',
      'NodeNext',
      '--skipLibCheck',
      '--types',
      'node',
      sample,
      completedFile,
    ]).catch((error: { stdout?: string; stderr?: string }) => ({
      stdout: error.stdout ?? '',
      stderr: error.stderr ?? '',
    }));
    expect(result.stderr).toBe('');
    expect(result.stdout).toBe('');
  }, 60_000);
});
