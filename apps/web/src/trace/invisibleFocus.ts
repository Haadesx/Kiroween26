import type { FocusSnapshot, NodeId, Trace } from '@tabquest/core';

export interface InvisibleFocusNode {
  node: NodeId;
  /** Accessible name, falling back to the tag then the node id. */
  name: string;
  role: string;
  tag: string;
  /** 1-based step where this node is first reached, or null when no recorded step visits it. */
  firstStep: number | null;
  /** Box on the recorded page, so the maze can draw a ghost over the control. */
  rect: FocusSnapshot['rect'];
}

/**
 * Controls that received keyboard focus without any visible focus indicator — the WCAG 2.4.7
 * "focus visible" gap. The page body is excluded: it never draws a focus ring and focusing it
 * is not a control a user could see.
 *
 * Lives in src/trace so the maze (wp10-polish) can draw faded ghosts over the same list that
 * the trace list and the findings summary describe; keep it pure and deterministic.
 */
export function invisibleFocusNodes(trace: Trace): InvisibleFocusNode[] {
  const nodes: InvisibleFocusNode[] = [];
  for (const [nodeId, entry] of Object.entries(trace.nodes)) {
    const focus = entry.focus;
    if (focus.visibleFocus || focus.isBody) continue;
    const firstIndex = trace.steps.findIndex((step) => step.node === nodeId);
    nodes.push({
      node: nodeId,
      name: focus.name || focus.tag,
      role: focus.role ?? focus.tag,
      tag: focus.tag,
      firstStep: firstIndex === -1 ? null : firstIndex + 1,
      rect: focus.rect,
    });
  }
  // Earliest step first (so "Jump to first" is the first entry), then by id for a stable order.
  return nodes.sort((a, b) => {
    const left = a.firstStep ?? Number.POSITIVE_INFINITY;
    const right = b.firstStep ?? Number.POSITIVE_INFINITY;
    if (left !== right) return left - right;
    return a.node < b.node ? -1 : a.node > b.node ? 1 : 0;
  });
}

/** True when this focus position was drawn without a visible focus indicator. */
export function hasInvisibleFocus(focus: FocusSnapshot | undefined): boolean {
  return focus !== undefined && !focus.visibleFocus && !focus.isBody;
}
