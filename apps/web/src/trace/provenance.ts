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
  return `Recorded ${recorded} from a hand-written sample, not yet a CI recording.`;
}
