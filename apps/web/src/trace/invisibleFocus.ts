import type { FocusSnapshot, NodeId, Trace } from '@tabquest/core';

export interface InvisibleFocusControl {
  /** Every recorded DOM state in which this same control had no visible focus ring. */
  nodes: NodeId[];
  /**
   * Identity used to deduplicate. The recorder's selector is preferred because one control seen
   * in four macro states is still one control; role+name is the fallback when a selector is empty.
   */
  key: string;
  /** Accessible name, falling back to the tag then the node id. */
  name: string;
  role: string;
  tag: string;
  /** 1-based step where this control is first reached, or null when no recorded step visits it. */
  firstStep: number | null;
  /** Box from the first recorded state that has one, so the maze can draw a ghost over it. */
  rect: FocusSnapshot['rect'];
}

/** Stable identity for "the same control", across macro states. */
function controlKey(focus: FocusSnapshot): string {
  const selector = focus.selector.trim();
  if (selector !== '' && selector !== 'body') return selector;
  return `${focus.role ?? focus.tag}\u0000${focus.name || focus.tag}`;
}

/**
 * Controls that received keyboard focus without any visible focus indicator — the WCAG 2.4.7
 * "focus visible" gap — counted once per control, not once per macro state.
 *
 * The same control appears as a separate node in every DOM state the explorer recorded, so the
 * raw node list counts '#gift-wrap' four times in the cursed trace and eight in the fixed one. The
 * summary must say one control; the maze (wp10-polish) still gets every node id it needs to place
 * a ghost wherever that control was reached.
 *
 * The page body is excluded: it never draws a focus ring and focusing it is not a control.
 */
export function invisibleFocusNodes(trace: Trace): InvisibleFocusControl[] {
  const byControl = new Map<string, InvisibleFocusControl>();

  for (const [nodeId, entry] of Object.entries(trace.nodes)) {
    const focus = entry.focus;
    if (focus.visibleFocus || focus.isBody) continue;

    const key = controlKey(focus);
    const stepIndex = trace.steps.findIndex((step) => step.node === nodeId);
    const firstStep = stepIndex === -1 ? null : stepIndex + 1;
    const existing = byControl.get(key);

    if (existing === undefined) {
      byControl.set(key, {
        nodes: [nodeId],
        key,
        name: focus.name || focus.tag,
        role: focus.role ?? focus.tag,
        tag: focus.tag,
        firstStep,
        rect: focus.rect,
      });
      continue;
    }

    existing.nodes.push(nodeId);
    if (existing.rect === null && focus.rect !== null) existing.rect = focus.rect;
    if (firstStep !== null && (existing.firstStep === null || firstStep < existing.firstStep)) {
      existing.firstStep = firstStep;
    }
  }

  const controls = [...byControl.values()];
  // Earliest step first (so "Jump to first" is the first entry), then by key for a stable order.
  return controls.sort((a, b) => {
    const left = a.firstStep ?? Number.POSITIVE_INFINITY;
    const right = b.firstStep ?? Number.POSITIVE_INFINITY;
    if (left !== right) return left - right;
    return a.key < b.key ? -1 : a.key > b.key ? 1 : 0;
  });
}

/** True when this focus position was drawn without a visible focus indicator. */
export function hasInvisibleFocus(focus: FocusSnapshot | undefined): boolean {
  return focus !== undefined && !focus.visibleFocus && !focus.isBody;
}
