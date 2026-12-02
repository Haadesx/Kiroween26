import type { FindingKind, Trace } from '@tabquest/core';

export interface RecordedOutcome {
  /** True when the recording contains a replay that reaches the task's goal. */
  canOrder: boolean;
  /**
   * Keys the recording needs to reach that outcome: the completed replay, or — when the task
   * cannot be finished — the keys that get you into the reported problem.
   */
  keys: number | null;
  /** The finding that decides the verdict, for wording and for tests. */
  kind: FindingKind | null;
}

/**
 * The judge-facing verdict, read out of the trace instead of hard-coded: a `completed` finding
 * means the keyboard finishes the task; a trap or a blocked goal means it cannot. Numbers come
 * from the recorded replays so they cannot drift from the recording the page is showing.
 */
export function recordedOutcome(trace: Trace | null): RecordedOutcome {
  if (trace === null) return { canOrder: false, keys: null, kind: null };

  const completed = trace.findings.find((finding) => finding.kind === 'completed');
  if (completed !== undefined) return { canOrder: true, keys: completed.replay.length, kind: 'completed' };

  const trap = trace.findings.find((finding) => finding.kind === 'trap');
  if (trap !== undefined) return { canOrder: false, keys: trap.replay.length, kind: 'trap' };

  const blocked = trace.findings.find((finding) => finding.kind === 'blocked');
  if (blocked !== undefined) return { canOrder: false, keys: null, kind: 'blocked' };

  return { canOrder: false, keys: null, kind: null };
}
