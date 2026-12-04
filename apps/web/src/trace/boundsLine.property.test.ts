import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { Trace } from '@tabquest/core';
import { boundsLine } from './provenance';
import { RUNS, traceArb } from './traceArbitrary';

// Feature: bounds-line, Requirements 1.1-1.4. The line is read from the trace's own `truncated` flag: a
// run that stopped at a limit must say it may have missed something, and a complete run must say so.

const COMPLETE = 'The test finished inside its time and size limits, so this result is complete.';
const INCONCLUSIVE = 'The test hit its time or size limit, so it may not have found every problem.';

/** A generated trace with random bounds and stats; the shared traceArb fixes them at the defaults. */
const tracesWithBounds = fc
  .record({
    trace: traceArb(),
    maxMacroStates: fc.integer({ min: 1, max: 500 }),
    maxTabRing: fc.integer({ min: 1, max: 500 }),
    maxDepth: fc.integer({ min: 1, max: 500 }),
    // Whole seconds most of the time, and sometimes a value that is not a multiple of 1000.
    timeoutMs: fc.oneof(
      fc.integer({ min: 1, max: 600 }).map((s) => s * 1000),
      fc.integer({ min: 1, max: 600_000 }),
    ),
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
  it("Property 1: the line is the trace's own verdict, whatever the limits were", () => {
    fc.assert(
      fc.property(tracesWithBounds, (trace) => {
        const line = boundsLine(trace);
        expect(line).toBe(trace.stats.truncated ? INCONCLUSIVE : COMPLETE);
      }),
      RUNS,
    );
  });

  it('Property 2: a truncated run never reads as finished, and a finished run never reads as cut short', () => {
    fc.assert(
      fc.property(tracesWithBounds, (trace) => {
        const line = boundsLine(trace);
        if (trace.stats.truncated) {
          expect(line).not.toContain('complete.');
          expect(line).toContain('may not have found every problem');
        } else {
          expect(line).toContain('complete');
          expect(line).not.toContain('may not have found every problem');
        }
      }),
      RUNS,
    );
  });

  it('names no number, so a line can never quote a limit the trace does not have', () => {
    const [one] = fc.sample(traceArb(), { numRuns: 1, seed: 1 });
    if (!one) throw new Error('traceArb produced no sample');
    const trace: Trace = {
      ...one,
      task: { ...one.task, bounds: { maxMacroStates: 40, maxTabRing: 80, maxDepth: 25, timeoutMs: 90_000 } },
      stats: { ...one.stats, macroStates: 8, nodes: 36, truncated: false },
    };
    expect(boundsLine(trace)).toBe(COMPLETE);
    expect(boundsLine(trace)).not.toMatch(/\d/);
    expect(boundsLine({ ...trace, stats: { ...trace.stats, truncated: true } })).toBe(INCONCLUSIVE);
  });
});
