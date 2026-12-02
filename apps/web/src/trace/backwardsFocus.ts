import type { Key, NodeId, Trace } from '@tabquest/core';

/** Elements whose rects differ in y by less than this are on the same visual row. */
export const ROW_TOLERANCE_PX = 8;

export interface BackwardsStep {
  /** 0-based index into trace.steps. */
  stepIndex: number;
  /** trace.steps[stepIndex].i — 1-based step number for display. */
  i: number;
  /** 'Tab' | 'Shift+Tab' — the only keys that can produce a backwards step. */
  key: Key;
  fromNode: NodeId;
  toNode: NodeId;
  fromRect: { x: number; y: number; w: number; h: number };
  toRect: { x: number; y: number; w: number; h: number };
}

/**
 * True when rect a is in reading order before rect b.
 * Same row (|a.y - b.y| < tolerance) → compare x ascending.
 * Different rows → compare y ascending.
 */
function isBefore(a: { x: number; y: number }, b: { x: number; y: number }, tolerance: number): boolean {
  if (Math.abs(a.y - b.y) < tolerance) {
    return a.x < b.x;
  }
  return a.y < b.y;
}

/**
 * Returns every step whose focus movement is against reading order for its key,
 * ordered by stepIndex ascending. Pure and deterministic.
 *
 * Reading order: left-to-right, top-to-bottom. Two elements whose rect.y values differ
 * by less than ROW_TOLERANCE_PX are on the same row; within a row, smaller x is earlier.
 * Across rows, smaller y is earlier.
 *
 * A step is skipped when any skip condition applies (see Requirement 2).
 */
export function backwardsFocusSteps(trace: Trace): BackwardsStep[] {
  const result: BackwardsStep[] = [];

  for (let k = 0; k < trace.steps.length; k += 1) {
    const step = trace.steps[k];
    if (step === undefined) continue;

    // 1. Skip if k === 0 (no preceding step).
    if (k === 0) continue;

    const prevStep = trace.steps[k - 1];
    if (prevStep === undefined) continue;

    const fromNodeId = prevStep.node;
    const toNodeId = step.node;

    // 2. Skip if either node id is not present in trace.nodes.
    const fromEntry = trace.nodes[fromNodeId];
    const toEntry = trace.nodes[toNodeId];
    if (fromEntry === undefined || toEntry === undefined) continue;

    const fromFocus = fromEntry.focus;
    const toFocus = toEntry.focus;

    // 3. Skip if either node's focus.isBody is true.
    if (fromFocus.isBody || toFocus.isBody) continue;

    // 4. Skip if either node's focus.rect is null.
    const fromRect = fromFocus.rect;
    const toRect = toFocus.rect;
    if (fromRect === null || toRect === null) continue;

    // 5. Skip if macros differ.
    if (fromEntry.macro !== toEntry.macro) continue;

    // 6. Skip if inDialog differs.
    if (fromFocus.inDialog !== toFocus.inDialog) continue;

    // 7. Skip if key is not 'Tab' or 'Shift+Tab'.
    if (step.key !== 'Tab' && step.key !== 'Shift+Tab') continue;

    // 7a. Wrap-around skip.
    // Collect every node sharing the same macro and inDialog as the from node.
    const macro = fromEntry.macro;
    const inDialog = fromFocus.inDialog;
    const coNodes = Object.entries(trace.nodes)
      .filter(
        ([, entry]) =>
          entry.macro === macro &&
          entry.focus.inDialog === inDialog &&
          entry.focus.rect !== null &&
          !entry.focus.isBody,
      )
      .map(([nodeId, entry]) => ({ nodeId, rect: entry.focus.rect! }));

    // Sort by reading order using isBefore.
    const sorted = coNodes.slice().sort((a, b) => {
      if (isBefore(a.rect, b.rect, ROW_TOLERANCE_PX)) return -1;
      if (isBefore(b.rect, a.rect, ROW_TOLERANCE_PX)) return 1;
      return a.nodeId < b.nodeId ? -1 : a.nodeId > b.nodeId ? 1 : 0;
    });

    if (sorted.length >= 2) {
      const firstRect = sorted[0]!.rect;
      const lastRect = sorted[sorted.length - 1]!.rect;

      // For Tab: skip if fromRect is last in reading order and toRect is first.
      if (step.key === 'Tab') {
        const fromIsLast =
          !isBefore(lastRect, fromRect, ROW_TOLERANCE_PX) && !isBefore(fromRect, lastRect, ROW_TOLERANCE_PX);
        const toIsFirst =
          !isBefore(firstRect, toRect, ROW_TOLERANCE_PX) && !isBefore(toRect, firstRect, ROW_TOLERANCE_PX);
        if (fromIsLast && toIsFirst) continue;
      }

      // For Shift+Tab: skip if fromRect is first in reading order and toRect is last.
      if (step.key === 'Shift+Tab') {
        const fromIsFirst =
          !isBefore(firstRect, fromRect, ROW_TOLERANCE_PX) && !isBefore(fromRect, firstRect, ROW_TOLERANCE_PX);
        const toIsLast = !isBefore(lastRect, toRect, ROW_TOLERANCE_PX) && !isBefore(toRect, lastRect, ROW_TOLERANCE_PX);
        if (fromIsFirst && toIsLast) continue;
      }
    }

    // 8. For 'Tab': flag if destination is before source in reading order.
    if (step.key === 'Tab') {
      if (isBefore(toRect, fromRect, ROW_TOLERANCE_PX)) {
        result.push({
          stepIndex: k,
          i: step.i,
          key: step.key,
          fromNode: fromNodeId,
          toNode: toNodeId,
          fromRect,
          toRect,
        });
      }
      continue;
    }

    // 9. For 'Shift+Tab': flag if destination is after source (moved forward in reading order).
    if (step.key === 'Shift+Tab') {
      if (isBefore(fromRect, toRect, ROW_TOLERANCE_PX)) {
        result.push({
          stepIndex: k,
          i: step.i,
          key: step.key,
          fromNode: fromNodeId,
          toNode: toNodeId,
          fromRect,
          toRect,
        });
      }
      continue;
    }
  }

  return result;
}

/**
 * True when the step at stepIndex (0-based) appears in the backwards set.
 * Convenience wrapper for the maze tile renderer and describeStep.
 */
export function isBackwardsStep(backwards: BackwardsStep[], stepIndex: number): boolean {
  return backwards.some((b) => b.stepIndex === stepIndex);
}
