import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { Trace } from '@tabquest/core';
import { boundsLine } from './provenance';
import { RUNS, traceArb } from './traceArbitrary';

// Feature: bounds-line, Requirements 1.1-1.4. The reference parses the numbers back out of the sentence and compares
// them with the trace, so a line that hard-codes the defaults or drops a unit fails.

const LINE =
  /^Bounds: (\d+) DOM states?, (\d+) focus positions? per Tab ring, depth (\d+), (\d+) (s|ms)\. (.*)$/;
const FINISHED = /^This run finished inside them \((\d+) DOM states?, (\d+) focus positions?\)\.$/;

/** A generated trace with random bounds and stats; the shared traceArb fixes them at the defaults. */
const tracesWithBounds = fc
  .record({
    trace: traceArb(),
    maxMacroStates: fc.integer({ min: 1, max: 500 }),
    maxTabRing: fc.integer({ min: 1, max: 500 }),
    maxDepth: fc.integer({ min: 1, max: 500 }),
    // Whole seconds most of the time, and sometimes a value that is not a multiple of 1000.
    timeoutMs: fc.oneof(fc.integer({ min: 1, max: 600 }).map((s) => s * 1000), fc.integer({ min: 1, max: 600_000 })),
    macroStates: fc.integer({ min: 0, max: 500 }),
    nodes: fc.integer({ min: 0, max: 5000 }),
    truncated: fc.boolean(),
  })
  .map(({ trace, maxMacroStates, maxTabRing, maxDepth, timeoutMs, macroStates, nodes, truncated }): Trace => ({
    ...trace,
    task: { ...trace.task, bounds: { maxMacroStates, maxTabRing, maxDepth, timeoutMs } },
    stats: { ...trace.stats, macroStates, nodes, truncated },
  }));

describe('boundsLine properties', () => {
  it('Property 1: every bound in the line is the trace\'s own, with its unit', () => {
    fc.assert(
      fc.property(tracesWithBounds, (trace) => {
        const m = LINE.exec(boundsLine(trace));
        expect(m, boundsLine(trace)).not.toBeNull();
        if (!m) return;
        const [, states, ring, depth, time, unit] = m;
        const { maxMacroStates, maxTabRing, maxDepth, timeoutMs } = trace.task.bounds;
        expect(Number(states)).toBe(maxMacroStates);
        expect(Number(ring)).toBe(maxTabRing);
        expect(Number(depth)).toBe(maxDepth);
        if (timeoutMs % 1000 === 0) {
          expect([Number(time), unit]).toEqual([timeoutMs / 1000, 's']);
        } else {
          expect([Number(time), unit]).toEqual([timeoutMs, 'ms']);
        }
      }),
      RUNS,
    );
  });

  it('Property 2: a truncated run never reads as finished, and a finished run gives its own stats', () => {
    fc.assert(
      fc.property(tracesWithBounds, (trace) => {
        const line = boundsLine(trace);
        const tail = LINE.exec(line)?.[6] ?? '';
        if (trace.stats.truncated) {
          expect(tail).toBe('This run stopped at a bound, so it gives no verdict past it.');
          expect(line).not.toContain('finished inside');
        } else {
          const done = FINISHED.exec(tail);
          expect(done, tail).not.toBeNull();
          if (!done) return;
          expect(Number(done[1])).toBe(trace.stats.macroStates);
          expect(Number(done[2])).toBe(trace.stats.nodes);
          expect(line).not.toContain('stopped at a bound');
        }
      }),
      RUNS,
    );
  });

  it('uses the singular for a count of one', () => {
    const [one] = fc.sample(traceArb(), { numRuns: 1, seed: 1 });
    if (!one) throw new Error('traceArb produced no sample');
    const trace: Trace = {
      ...one,
      task: { ...one.task, bounds: { maxMacroStates: 1, maxTabRing: 1, maxDepth: 1, timeoutMs: 1000 } },
      stats: { ...one.stats, macroStates: 1, nodes: 1, truncated: false },
    };
    expect(boundsLine(trace)).toBe(
      'Bounds: 1 DOM state, 1 focus position per Tab ring, depth 1, 1 s. This run finished inside them (1 DOM state, 1 focus position).',
    );
  });
});
