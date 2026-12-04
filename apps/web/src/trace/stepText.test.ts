import { describe, expect, it } from 'vitest';
import type { Trace } from '@tabquest/core';
import { backwardsFocusSteps } from './backwardsFocus';
import { describeStep, stepAnnouncement } from './stepText';
import { syntheticTrace } from './syntheticTrace';

/**
 * A trace whose finding spans two non-adjacent steps (2 and 4) so "entering" and "continuing"
 * can be told apart: step 3 leaves the span, step 4 re-enters it.
 */
const trace = {
  schema: 'tabquest.trace/v1',
  task: {
    id: 'cursed-checkout',
    title: 'Cursed Checkout',
    startUrl: '/cursed-checkout/',
    goal: { type: 'textVisible', text: 'Order placed' },
    keys: ['Tab'],
    bounds: { maxMacroStates: 40, maxTabRing: 80, maxDepth: 25, timeoutMs: 90000 },
  },
  recordedAt: '2026-12-02T00:00:00.000Z',
  engine: 'playwright',
  browser: 'hand-written',
  nodes: Object.fromEntries(
    [0, 1, 2, 3].map((n) => [
      `abc#${n}`,
      {
        macro: 'abc',
        focus: {
          selector: `#n${n}`,
          role: 'button',
          name: `Button ${n}`,
          tag: 'button',
          inDialog: null,
          rect: null,
          visibleFocus: true,
          isBody: false,
        },
      },
    ]),
  ),
  macros: { abc: { url: '/cursed-checkout/', openDialogs: [], expanded: [], focusableHash: 'deadbeef' } },
  edges: [],
  steps: [0, 1, 2, 3].map((n) => ({ i: n + 1, key: 'Tab' as const, node: `abc#${n}`, t: n * 120 })),
  findings: [
    {
      kind: 'trap' as const,
      nodes: ['abc#1', 'abc#3'],
      container: null,
      replay: [],
      explanation: 'span finding',
    },
  ],
  stats: { macroStates: 1, nodes: 4, presses: 4, ms: 480, truncated: false },
} satisfies Trace;

describe('stepAnnouncement', () => {
  it('announces the finding on the step that first enters it', () => {
    expect(stepAnnouncement(trace, 2)).toContain(
      'Finding (Keyboard trap): The keyboard goes round “Button 1” and “Button 3”, and no key gets it out.',
    );
  });

  it('stays quiet while the replay continues inside the span, and on steps outside it', () => {
    expect(stepAnnouncement(trace, 3)).not.toContain('Finding (');
  });

  it('announces again when a later step re-enters the span from outside', () => {
    expect(stepAnnouncement(trace, 4)).toContain(
      'Finding (Keyboard trap): The keyboard goes round “Button 1” and “Button 3”, and no key gets it out.',
    );
  });

  it('returns nothing for a cursor past the end of the trace', () => {
    expect(stepAnnouncement(trace, 9)).toBe('');
  });
});

describe('backwards focus in the step sentence', () => {
  const rect = (x: number, y: number) => ({ x, y, w: 80, h: 30 });
  const spatial = syntheticTrace(
    [
      { name: 'A', rect: rect(10, 10) },
      { name: 'B', rect: rect(100, 10) },
      { name: 'C', rect: rect(10, 100) },
    ],
    [0, 1, 0],
  );
  const backwards = backwardsFocusSteps(spatial);

  it('appends the hint to a backwards step', () => {
    const description = describeStep(spatial, spatial.steps[2]!, backwards);

    expect(description.backwardsFocus).toBe(true);
    expect(description.text).toBe("Step 3: Tab → focus on 'A' button — the keyboard jumped backwards");
  });

  it('leaves a step outside the backwards set unchanged', () => {
    const description = describeStep(spatial, spatial.steps[1]!, backwards);

    expect(description.backwardsFocus).toBe(false);
    expect(description.text).toBe("Step 2: Tab → focus on 'B' button");
  });

  it('behaves identically with no third argument and with an empty list', () => {
    const step = spatial.steps[2]!;

    expect(describeStep(spatial, step)).toEqual(describeStep(spatial, step, []));
    expect(describeStep(spatial, step).text).not.toContain('the keyboard jumped backwards');
  });
});

describe('invisible focus in the step sentence', () => {
  it('appends the clause to a step whose control had no visible indicator', () => {
    const invisible = syntheticTrace([
      { name: 'Remove Ghost Lantern', role: 'button', visibleFocus: false },
      { name: 'Checkout', role: 'button', visibleFocus: true },
    ]);

    expect(describeStep(invisible, invisible.steps[0]!).text).toBe(
      "Step 1: Tab → focus on 'Remove Ghost Lantern' button — no outline",
    );
    expect(describeStep(invisible, invisible.steps[0]!).invisibleFocus).toBe(true);
  });

  it('leaves a visible control and the page body alone', () => {
    const visible = syntheticTrace([
      { name: '', tag: 'body', role: null, isBody: true, visibleFocus: false },
      { name: 'Checkout', role: 'button', visibleFocus: true },
    ]);

    expect(describeStep(visible, visible.steps[1]!).text).toBe("Step 2: Tab → focus on 'Checkout' button");
    expect(describeStep(visible, visible.steps[1]!).invisibleFocus).toBe(false);
    expect(describeStep(visible, visible.steps[0]!).invisibleFocus).toBe(false);
  });

  it('says so in the live-region sentence too', () => {
    const invisible = syntheticTrace([{ name: 'Remove Ghost Lantern', role: 'button', visibleFocus: false }]);

    expect(stepAnnouncement(invisible, 1)).toContain('No outline shows where the keyboard is.');
  });
});

describe('steps that end on the page body', () => {
  const bodyTrace = () =>
    syntheticTrace([
      { name: 'Place order', role: 'button' },
      { name: '', tag: 'body', role: null, isBody: true, macro: 'confirmation', url: '/cursed-checkout/confirmation/' },
    ]);

  it('says the page changed instead of naming an empty control', () => {
    const trace = bodyTrace();

    expect(describeStep(trace, trace.steps[1]!, [], trace.steps[0]).text).toBe(
      'Step 2: Tab → focus is on the page itself (no control focused) — now on /cursed-checkout/confirmation/',
    );
  });

  it('drops the URL clause when the macro did not move', () => {
    const trace = syntheticTrace([
      { name: 'Place order', role: 'button' },
      { name: '', tag: 'body', role: null, isBody: true },
    ]);

    expect(describeStep(trace, trace.steps[1]!, [], trace.steps[0]).text).toBe(
      'Step 2: Tab → focus is on the page itself (no control focused)',
    );
  });

  it('reads as a sentence in the live region too', () => {
    const trace = bodyTrace();

    expect(stepAnnouncement(trace, 2)).toBe(
      'Step 2 of 2: Tab. Focus is on the page itself (no control focused), now on /cursed-checkout/confirmation/.',
    );
  });

  it('never marks a body step as a missing focus indicator', () => {
    const trace = bodyTrace();

    expect(describeStep(trace, trace.steps[1]!, [], trace.steps[0]).invisibleFocus).toBe(false);
    expect(describeStep(trace, trace.steps[1]!, [], trace.steps[0]).isBody).toBe(true);
  });
});
