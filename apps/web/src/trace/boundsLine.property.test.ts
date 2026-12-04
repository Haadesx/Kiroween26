import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { Trace } from '@tabquest/core';
import { boundsLine } from './provenance';
import { RUNS, traceArb } from './traceArbitrary';

// Feature: bounds-line, Requirements 1.1-1.4. The line prints the numbers the trace carries: what the
// run covered, the limits it ran under, and — when it was cut short — the limit its own numbers reached.

const count = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;
const time = (ms: number): string =>
  ms % 1000 === 0 ? count(ms / 1000, 'second', 'seconds') : count(ms, 'millisecond', 'milliseconds');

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

/** The limits a truncated run can prove it reached, in the words the line prints. */
function limitsReached(trace: Trace): string[] {
  const { maxMacroStates, maxTabRing, timeoutMs } = trace.task.bounds;
  const reached: string[] = [];
  if (trace.stats.macroStates >= maxMacroStates) reached.push(count(maxMacroStates, 'screen', 'screens'));
  if (trace.stats.nodes >= maxTabRing) reached.push(count(maxTabRing, 'place in one loop', 'places in one loop'));
  if (trace.stats.ms >= timeoutMs) reached.push(time(timeoutMs));
  return reached;
}

describe('boundsLine properties', () => {
  it('Property 1: a complete run quotes its own screens, places and limits', () => {
    fc.assert(
      fc.property(tracesWithBounds, (trace) => {
        if (trace.stats.truncated) return;
        const line = boundsLine(trace);
        const { maxMacroStates, timeoutMs } = trace.task.bounds;
        expect(line).toContain(count(trace.stats.macroStates, 'screen', 'screens'));
        expect(line).toContain(count(trace.stats.nodes, 'place', 'places'));
        expect(line).toContain(count(maxMacroStates, 'screen', 'screens'));
        expect(line).toContain(time(timeoutMs));
        expect(line).toContain('so this result is complete');
      }),
      RUNS,
    );
  });

  it('Property 2: a truncated run never reads as finished, and a finished run never reads as cut short', () => {
    fc.assert(
      fc.property(tracesWithBounds, (trace) => {
        const line = boundsLine(trace);
        if (trace.stats.truncated) {
          expect(line).not.toContain('complete');
          expect(line).toContain('may not have found every problem');
        } else {
          expect(line).toContain('complete');
          expect(line).not.toContain('may not have found every problem');
        }
      }),
      RUNS,
    );
  });

  it('Property 3: a cut-short run names only a limit its own numbers reached', () => {
    fc.assert(
      fc.property(tracesWithBounds, (trace) => {
        if (!trace.stats.truncated) return;
        const line = boundsLine(trace);
        const reached = limitsReached(trace);
        if (reached.length === 0) {
          expect(line).toContain('one of its limits');
          return;
        }
        for (const limit of reached) expect(line, `${limit} in ${line}`).toContain(limit);
      }),
      RUNS,
    );
  });

  it('reads the recorded defaults the way a judge sees them', () => {
    const [one] = fc.sample(traceArb(), { numRuns: 1, seed: 1 });
    if (!one) throw new Error('traceArb produced no sample');
    const trace: Trace = {
      ...one,
      task: { ...one.task, bounds: { maxMacroStates: 40, maxTabRing: 80, maxDepth: 25, timeoutMs: 90_000 } },
      stats: { ...one.stats, macroStates: 8, nodes: 36, truncated: false },
    };
    expect(boundsLine(trace)).toBe(
      'Checked 8 screens and 36 places, inside its limits of 40 screens and 90 seconds, so this result is complete.',
    );
    const stopped: Trace = {
      ...trace,
      stats: { ...trace.stats, macroStates: 40, nodes: 36, ms: 1000, truncated: true },
    };
    expect(boundsLine(stopped)).toBe('Stopped at its limit (40 screens), so it may not have found every problem.');
  });
});
