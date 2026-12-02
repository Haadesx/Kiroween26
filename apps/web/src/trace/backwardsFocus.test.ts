import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import type { Key } from '@tabquest/core';
import { backwardsFocusSteps, isBackwardsStep, ROW_TOLERANCE_PX } from './backwardsFocus';
import { syntheticTrace, type SyntheticFocus } from './syntheticTrace';

const box = (x: number, y: number) => ({ x, y, w: 80, h: 30 });

describe('backwardsFocusSteps', () => {
  it('returns [] for a forward-ordered three-element ring', () => {
    const trace = syntheticTrace([
      { name: 'A', rect: box(10, 10) },
      { name: 'B', rect: box(100, 10) },
      { name: 'C', rect: box(10, 100) },
    ]);

    expect(backwardsFocusSteps(trace)).toEqual([]);
  });

  it('flags a Tab that moves left on the same row, with the 1-based step number', () => {
    const trace = syntheticTrace(
      [
        { name: 'A', rect: box(10, 10) },
        { name: 'B', rect: box(100, 10) },
        { name: 'C', rect: box(10, 100) },
      ],
      [0, 1, 0],
    );

    const result = backwardsFocusSteps(trace);
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      stepIndex: 2,
      i: 3,
      key: 'Tab',
      fromNode: 'synthetic#1',
      toNode: 'synthetic#0',
    });
  });

  it('treats rects within the row tolerance as one row and compares x', () => {
    const trace = syntheticTrace(
      [
        { name: 'A', rect: box(10, 10) },
        { name: 'B', rect: box(100, 10 + ROW_TOLERANCE_PX - 1) },
        { name: 'C', rect: box(10, 100) },
      ],
      [0, 1, 0],
    );

    expect(backwardsFocusSteps(trace).map((entry) => entry.i)).toEqual([3]);
  });

  it('excludes a step whose endpoint has a null rect', () => {
    const trace = syntheticTrace(
      [
        { name: 'A', rect: box(100, 10) },
        { name: 'B', rect: null },
        { name: 'C', rect: box(10, 10) },
      ],
      [0, 1, 2],
    );

    expect(backwardsFocusSteps(trace)).toEqual([]);
  });

  it('excludes a step whose macro changes', () => {
    const trace = syntheticTrace(
      [
        { name: 'A', macro: 'one', rect: box(100, 10) },
        { name: 'B', macro: 'two', rect: box(10, 10) },
      ],
      [0, 1],
    );

    expect(backwardsFocusSteps(trace)).toEqual([]);
  });

  it('excludes a step whose inDialog changes', () => {
    const trace = syntheticTrace(
      [
        { name: 'A', inDialog: null, rect: box(100, 10) },
        { name: 'B', inDialog: 'Join the Coven', rect: box(10, 10) },
      ],
      [0, 1],
    );

    expect(backwardsFocusSteps(trace)).toEqual([]);
  });

  it('excludes a step keyed Enter even when it lands earlier on the page', () => {
    const trace = syntheticTrace(
      [
        { name: 'A', rect: box(100, 10) },
        { name: 'B', rect: box(10, 10) },
        { name: 'C', rect: box(10, 200) },
      ],
      [0, 1, 2],
      ['Tab', 'Enter', 'Tab'],
    );

    expect(backwardsFocusSteps(trace)).toEqual([]);
  });

  it('flags a Shift+Tab that moves forward in reading order', () => {
    const trace = syntheticTrace(
      [
        { name: 'A', rect: box(10, 10) },
        { name: 'B', rect: box(100, 10) },
        { name: 'C', rect: box(10, 100) },
      ],
      [0, 1],
      ['Tab', 'Shift+Tab'],
    );

    expect(backwardsFocusSteps(trace).map((entry) => [entry.i, entry.key])).toEqual([[2, 'Shift+Tab']]);
  });

  it('does not flag a Shift+Tab that moves backward in reading order', () => {
    const trace = syntheticTrace(
      [
        { name: 'A', rect: box(10, 10) },
        { name: 'B', rect: box(100, 10) },
        { name: 'C', rect: box(10, 100) },
      ],
      [2, 1, 0],
      ['Tab', 'Shift+Tab', 'Shift+Tab'],
    );

    expect(backwardsFocusSteps(trace)).toEqual([]);
  });

  it('flags nothing in the Email → Join → Email dialog ring (forward step and wrap-around)', () => {
    const dialog = 'Join the Coven';
    const trace = syntheticTrace(
      [
        { name: 'Email', inDialog: dialog, macro: 'dlg', rect: { x: 380, y: 260, w: 260, h: 36 } },
        { name: 'Join', inDialog: dialog, macro: 'dlg', rect: { x: 380, y: 310, w: 100, h: 40 } },
      ],
      [0, 1, 0],
    );

    expect(backwardsFocusSteps(trace)).toEqual([]);
  });

  it('returns [] for an empty trace', () => {
    expect(backwardsFocusSteps(syntheticTrace([]))).toEqual([]);
  });
});

describe('isBackwardsStep', () => {
  it('looks a 0-based step index up in the result', () => {
    const trace = syntheticTrace(
      [
        { name: 'A', rect: box(10, 10) },
        { name: 'B', rect: box(100, 10) },
        { name: 'C', rect: box(10, 100) },
      ],
      [0, 1, 0],
    );
    const backwards = backwardsFocusSteps(trace);

    expect(isBackwardsStep(backwards, 2)).toBe(true);
    expect(isBackwardsStep(backwards, 1)).toBe(false);
  });
});

// --- property tests -------------------------------------------------------------------------

const RUNS = { numRuns: 200 };

const rectArb = fc.record({
  x: fc.integer({ min: 0, max: 600 }),
  y: fc.integer({ min: 0, max: 600 }),
  w: fc.integer({ min: 1, max: 200 }),
  h: fc.integer({ min: 1, max: 100 }),
});

const keyArb: fc.Arbitrary<Key> = fc.constantFrom<Key>('Tab', 'Shift+Tab', 'Enter', 'Space', 'Escape');

const focusArb: fc.Arbitrary<SyntheticFocus> = fc.record({
  rect: fc.option(rectArb, { nil: null }),
  macro: fc.constantFrom('m1', 'm2'),
  inDialog: fc.constantFrom<string | null>(null, 'dlg'),
  isBody: fc.boolean(),
});

/** An arbitrary trace: 1–6 nodes, a visit sequence over them, and one key per step. */
const traceArb = fc
  .array(focusArb, { minLength: 1, maxLength: 6 })
  .chain((focuses) =>
    fc
      .array(fc.integer({ min: 0, max: focuses.length - 1 }), { minLength: 0, maxLength: 12 })
      .chain((visit) =>
        fc
          .array(keyArb, { minLength: visit.length, maxLength: visit.length })
          .map((keys) => ({ focuses, visit, keys })),
      ),
  );

function flagged(input: { focuses: SyntheticFocus[]; visit: number[]; keys: Key[] }): Set<number> {
  return new Set(
    backwardsFocusSteps(syntheticTrace(input.focuses, input.visit, input.keys)).map((entry) => entry.stepIndex),
  );
}

/** Steps k >= 1 where `matches(from, to)` holds for the focuses at visit[k-1] and visit[k]. */
function stepsWhere(
  input: { focuses: SyntheticFocus[]; visit: number[] },
  matches: (from: SyntheticFocus, to: SyntheticFocus) => boolean,
): number[] {
  const hits: number[] = [];
  for (let k = 1; k < input.visit.length; k += 1) {
    const from = input.focuses[input.visit[k - 1] ?? 0];
    const to = input.focuses[input.visit[k] ?? 0];
    if (from !== undefined && to !== undefined && matches(from, to)) hits.push(k);
  }
  return hits;
}

describe('backwardsFocusSteps properties', () => {
  it('Property 1: determinism', () => {
    // Feature: backwards-wisp, Property 1: Determinism
    fc.assert(
      fc.property(traceArb, (input) => {
        const trace = syntheticTrace(input.focuses, input.visit, input.keys);
        expect(backwardsFocusSteps(trace)).toEqual(backwardsFocusSteps(trace));
      }),
      RUNS,
    );
  });

  it('Property 2: empty on forward-ordered input', () => {
    // Feature: backwards-wisp, Property 2: Empty on forward-ordered input
    fc.assert(
      fc.property(
        fc.array(fc.integer({ min: 0, max: 600 }), { minLength: 2, maxLength: 8 }),
        fc.boolean(),
        (xs, withWrap) => {
          // One row per node, rows 40px apart (well beyond the tolerance), so y strictly increases.
          const focuses = xs.map((x, index) => ({ rect: box(x, index * 40) }));
          const visit = focuses.map((_, index) => index);
          if (withWrap) visit.push(0);
          expect(backwardsFocusSteps(syntheticTrace(focuses, visit))).toEqual([]);
        },
      ),
      RUNS,
    );
  });

  it('Property 3: skip null rects', () => {
    // Feature: backwards-wisp, Property 3: Skip null rects
    fc.assert(
      fc.property(traceArb, (input) => {
        const result = flagged(input);
        for (const k of stepsWhere(input, (from, to) => !from.rect || !to.rect)) {
          expect(result.has(k)).toBe(false);
        }
      }),
      RUNS,
    );
  });

  it('Property 4: skip body nodes', () => {
    // Feature: backwards-wisp, Property 4: Skip body nodes
    fc.assert(
      fc.property(traceArb, (input) => {
        const result = flagged(input);
        for (const k of stepsWhere(input, (from, to) => from.isBody === true || to.isBody === true)) {
          expect(result.has(k)).toBe(false);
        }
      }),
      RUNS,
    );
  });

  it('Property 5: skip macro-state changes', () => {
    // Feature: backwards-wisp, Property 5: Skip macro-state changes
    fc.assert(
      fc.property(traceArb, (input) => {
        const result = flagged(input);
        for (const k of stepsWhere(input, (from, to) => from.macro !== to.macro)) {
          expect(result.has(k)).toBe(false);
        }
      }),
      RUNS,
    );
  });

  it('Property 6: skip dialog changes', () => {
    // Feature: backwards-wisp, Property 6: Skip dialog changes
    fc.assert(
      fc.property(traceArb, (input) => {
        const result = flagged(input);
        for (const k of stepsWhere(input, (from, to) => (from.inDialog ?? null) !== (to.inDialog ?? null))) {
          expect(result.has(k)).toBe(false);
        }
      }),
      RUNS,
    );
  });

  it('Property 7: reversal flags all non-wrap steps; wrap-around is never flagged', () => {
    // Feature: backwards-wisp, Property 7: Reversal flags all non-wrap steps; wrap-around is never flagged
    fc.assert(
      fc.property(fc.array(fc.integer({ min: 0, max: 600 }), { minLength: 3, maxLength: 8 }), (xs) => {
        const n = xs.length;
        // Strictly forward reading order: one row per node, 40px apart.
        const focuses = xs.map((x, index) => ({ rect: box(x, index * 40) }));
        const reverse = focuses.map((_, index) => n - 1 - index);

        const reversed = backwardsFocusSteps(syntheticTrace(focuses, reverse));
        expect(reversed.map((entry) => entry.stepIndex)).toEqual(Array.from({ length: n - 1 }, (_, k) => k + 1));

        // Append the wrap-around p_1 → p_N: first node in reading order to last.
        const wrapped = backwardsFocusSteps(syntheticTrace(focuses, [...reverse, n - 1]));
        expect(wrapped).toHaveLength(n - 1);
        expect(wrapped.some((entry) => entry.stepIndex === n)).toBe(false);
      }),
      RUNS,
    );
  });

  it('Property 8: translation invariance', () => {
    // Feature: backwards-wisp, Property 8: Translation invariance
    fc.assert(
      fc.property(
        traceArb,
        fc.integer({ min: -300, max: 300 }),
        fc.integer({ min: -300, max: 300 }),
        (input, dx, dy) => {
          const shifted = input.focuses.map((focus) => ({
            ...focus,
            rect: focus.rect ? { ...focus.rect, x: focus.rect.x + dx, y: focus.rect.y + dy } : focus.rect,
          }));
          expect(flagged({ ...input, focuses: shifted })).toEqual(flagged(input));
        },
      ),
      RUNS,
    );
  });
});
