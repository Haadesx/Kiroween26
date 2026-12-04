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

const count = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

/** Whole seconds where the trace used whole seconds, milliseconds otherwise: never rounds a limit down. */
function plainTime(ms: number): string {
  if (ms % 1000 === 0) return `${count(ms / 1000, 'second', 'seconds')}`;
  return `${count(ms, 'millisecond', 'milliseconds')}`;
}

/**
 * The limits the run actually reached, read from its own stats against its own bounds. A truncated
 * run stopped at one of these; naming the ones the numbers prove reached is more useful than
 * "a limit", and it never names one it cannot show.
 */
function limitsReached(trace: Trace): string[] {
  const { maxMacroStates, maxTabRing, timeoutMs } = trace.task.bounds;
  const reached: string[] = [];
  if (trace.stats.macroStates >= maxMacroStates) reached.push(`${count(maxMacroStates, 'screen', 'screens')}`);
  if (trace.stats.nodes >= maxTabRing) {
    reached.push(`${count(maxTabRing, 'place in one loop', 'places in one loop')}`);
  }
  if (trace.stats.ms >= timeoutMs) reached.push(plainTime(timeoutMs));
  return reached;
}

/**
 * What the run covered and the limits it ran under, read from the trace itself (How it works
 * promises the limits are printed with each run). A truncated run stopped at one of them, so it
 * says which one and never claims to have finished.
 */
export function boundsLine(trace: Trace): string {
  const { maxMacroStates, timeoutMs } = trace.task.bounds;
  if (trace.stats.truncated) {
    const reached = limitsReached(trace);
    const which = reached.length === 0 ? 'one of its limits' : reached.join(' and ');
    return `Stopped at its limit (${which}), so it may not have found every problem.`;
  }
  return `Checked ${count(trace.stats.macroStates, 'screen', 'screens')} and ${count(
    trace.stats.nodes,
    'place',
    'places',
  )}, inside its limits of ${count(maxMacroStates, 'screen', 'screens')} and ${plainTime(timeoutMs)}, so this result is complete.`;
}
