import type { Trace } from '@tabquest/core';
import type { TraceEntry } from './loadTraces';

/**
 * One honest line about where the recording came from. Golden traces are produced by the CI
 * recorder in a real browser; a hand-written sample is not, and saying so keeps the provenance
 * claim true while traces/golden is still filling up.
 */
export function provenanceLine(entry: TraceEntry): string {
  const { trace, source } = entry;
  const recorded = trace.recordedAt.slice(0, 10);
  if (source === 'golden') {
    return `Recorded ${recorded} by real Playwright in CI (${trace.browser}); ${trace.stats.presses} key presses mapped.`;
  }
  if (source === 'real-world') {
    return `Recorded ${recorded} by real Playwright on a local copy of the published library (${trace.browser}), not in CI; ${trace.stats.presses} key presses mapped.`;
  }
  return `Recorded ${recorded} from a hand-written sample, not yet a CI recording.`;
}

const count = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

/**
 * The budget the audit ran under, read from the trace itself (How it works promises it is printed with each trace).
 * A truncated run stopped at one of these bounds, so it is inconclusive: it says so and never claims to have finished.
 */
export function boundsLine(trace: Trace): string {
  const { maxMacroStates, maxTabRing, maxDepth, timeoutMs } = trace.task.bounds;
  const time = timeoutMs % 1000 === 0 ? `${timeoutMs / 1000} s` : `${timeoutMs} ms`;
  const bounds = `Bounds: ${count(maxMacroStates, 'DOM state', 'DOM states')}, ${count(
    maxTabRing,
    'focus position',
    'focus positions',
  )} per Tab ring, depth ${maxDepth}, ${time}.`;
  if (trace.stats.truncated) return `${bounds} This run stopped at a bound, so it gives no verdict past it.`;
  return `${bounds} This run finished inside them (${count(trace.stats.macroStates, 'DOM state', 'DOM states')}, ${count(
    trace.stats.nodes,
    'focus position',
    'focus positions',
  )}).`;
}
