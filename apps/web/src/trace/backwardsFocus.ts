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

interface PlacedNode {
  nodeId: NodeId;
  row: number;
  x: number;
}

/**
 * Orders nodes in reading order: (row, x, nodeId). Rows come from anchor-based clustering of
 * the nodes' y values, so the order is total and transitive. A pairwise "within tolerance"
 * comparison is not: A(x20,y0), B(x10,y5), C(x0,y10) would give B<A, C<B and A<C.
 */
function readingOrder(nodes: { nodeId: NodeId; rect: { x: number; y: number } }[]): PlacedNode[] {
  const byY = nodes
    .slice()
    .sort((a, b) => a.rect.y - b.rect.y || (a.nodeId < b.nodeId ? -1 : a.nodeId > b.nodeId ? 1 : 0));
  const placed: PlacedNode[] = [];
  let row = -1;
  let anchor = 0;
  for (const node of byY) {
    // A new row starts when y is a full tolerance below the row's FIRST y (no chaining).
    if (row < 0 || node.rect.y - anchor >= ROW_TOLERANCE_PX) {
      row += 1;
      anchor = node.rect.y;
    }
    placed.push({ nodeId: node.nodeId, row, x: node.rect.x });
  }
  return placed.sort((a, b) => a.row - b.row || a.x - b.x || (a.nodeId < b.nodeId ? -1 : a.nodeId > b.nodeId ? 1 : 0));
}
/** Negative when a is strictly before b in (row, x), positive when strictly after, 0 when coincident. */
function compareSpot(a: PlacedNode, b: PlacedNode): number {
  return a.row - b.row || a.x - b.x;
}

/**
 * Returns every step whose focus movement is against reading order for its key,
 * ordered by stepIndex ascending. Pure and deterministic.
 *
 * Reading order: the total order (row, x, nodeId) over the co-nodes; see readingOrder(). NodeId is\n * used only for stable ordering (wrap endpoints). A hint needs the destination's (row, x) strictly\n * before (Tab) or strictly after (Shift+Tab) the source's.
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

    // Both step nodes are co-nodes (same macro and inDialog, non-null rect, not body), so one
    // total order covers the wrap-around endpoints and the before/after comparison.
    const ordered = readingOrder(coNodes);
    const position = new Map(ordered.map((node, index) => [node.nodeId, index]));
    const fromPos = position.get(fromNodeId);
    const toPos = position.get(toNodeId);
    if (fromPos === undefined || toPos === undefined) continue;
    const fromPlace = ordered[fromPos];
    const toPlace = ordered[toPos];
    if (fromPlace === undefined || toPlace === undefined) continue;
    // NodeId only breaks ties for a stable order (wrap endpoints). Movement is judged on (row, x)
    // alone, so two nodes at the same spot never look like a jump.
    const dest = compareSpot(toPlace, fromPlace);
    const lastPos = ordered.length - 1;

    if (ordered.length >= 2) {
      // Tab: skip the wrap-around from the last node to the first.
      if (step.key === 'Tab' && fromPos === lastPos && toPos === 0) continue;
      // Shift+Tab: skip the wrap-around from the first node to the last.
      if (step.key === 'Shift+Tab' && fromPos === 0 && toPos === lastPos) continue;
    }
    // 8. For 'Tab': flag if destination is before source in reading order.
    if (step.key === 'Tab') {
      if (dest < 0) {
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
      if (dest > 0) {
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
