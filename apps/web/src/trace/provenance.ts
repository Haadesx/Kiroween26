import type { Trace } from '@tabquest/core';
import type { TraceEntry } from './loadTraces';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

/** "2026-12-03" -> "3 Dec 2026". Read from the trace, formatted by hand so no locale can change it. */
function plainDate(iso: string): string {
  const [year, month, day] = iso.slice(0, 10).split('-');
  const name = MONTHS[Number(month) - 1];
  if (year === undefined || name === undefined || day === undefined) return iso.slice(0, 10);
  return `${Number(day)} ${name} ${year}`;
}

/**
 * One honest line about where the recording came from. Golden traces are produced by the CI
 * recorder in a real browser; a hand-written sample is not, and saying so keeps the provenance
 * claim true while traces/golden is still filling up.
 */
export function provenanceLine(entry: TraceEntry): string {
  const { trace, source } = entry;
  const recorded = plainDate(trace.recordedAt);
  if (source === 'golden') {
    return `Recorded on ${recorded} in a real browser; ${trace.stats.presses} key presses tried.`;
  }
  if (source === 'real-world') {
    return `Recorded on ${recorded} in a real browser, on a local copy of the published library; ${trace.stats.presses} key presses tried.`;
  }
  return `Recorded on ${recorded} from a hand-written sample, not from our automated test yet.`;
}

/**
 * Whether the run finished inside the time and size limits it was given, read from the trace itself
 * (How it works promises the limits are printed with each run). A truncated run stopped at one of
 * them, so it is inconclusive: it says so and never claims to have finished.
 */
export function boundsLine(trace: Trace): string {
  return trace.stats.truncated
    ? 'The test hit its time or size limit, so it may not have found every problem.'
    : 'The test finished inside its time and size limits, so this result is complete.';
}
