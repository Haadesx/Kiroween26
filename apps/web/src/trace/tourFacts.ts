import type { Trace } from '@tabquest/core';

export interface TourFacts {
  /** Dialog the trap finding names, e.g. "Join the Coven". */
  trapContainer: string;
  /** 1-based step where focus first lands inside that dialog, or null when the steps never do. */
  enterStep: number | null;
  /** 1-based step of an Escape pressed while still inside, i.e. the key that does not get you out. */
  escapeStep: number | null;
  /** Accessible name of the control that Escape lands on, for the sentence. */
  escapeName: string | null;
}

/**
 * The numbers the judges' tour quotes, read out of the bundled trace instead of hard-coded.
 *
 * The golden cursed trace has five steps and enters the dialog at step 2, so a sentence that
 * promised "step 6" was describing a recording we do not ship. Everything here is derived:
 * the trap finding supplies the dialog, the first step inside it supplies the entry, and the
 * first Escape that stays inside supplies the key that does not help.
 *
 * Returns null when the trace has no trap finding, so the tour can fall back to wording that
 * quotes no numbers at all.
 */
export function tourFacts(trace: Trace | null): TourFacts | null {
  if (trace === null) return null;

  const trap = trace.findings.find((finding) => finding.kind === 'trap');
  if (trap === undefined) return null;
  const trapNodes = new Set(trap.nodes);
  const container = trap.container;

  const isInside = (step: Trace['steps'][number]): boolean => {
    const focus = trace.nodes[step.node]?.focus;
    if (focus === undefined) return trapNodes.has(step.node);
    if (container !== null) return focus.inDialog === container;
    return trapNodes.has(step.node);
  };

  const enterIndex = trace.steps.findIndex(isInside);
  const escapeIndex = trace.steps.findIndex((step) => step.key === 'Escape' && isInside(step));
  const escapeStep = escapeIndex === -1 ? null : trace.steps[escapeIndex]!;
  const escapeName = escapeStep === null ? null : escapeNameOf(trace, escapeStep);

  return {
    trapContainer: container ?? 'the dialog',
    enterStep: enterIndex === -1 ? null : enterIndex + 1,
    escapeStep: escapeIndex === -1 ? null : escapeIndex + 1,
    escapeName,
  };
}

function escapeNameOf(trace: Trace, step: Trace['steps'][number]): string | null {
  const focus = trace.nodes[step.node]?.focus;
  if (focus === undefined) return null;
  return focus.name || focus.tag;
}
