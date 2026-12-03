import type { FocusSnapshot, NodeId, Trace } from '@tabquest/core';

export interface InvisibleFocusControl {
  /** Every recorded DOM state in which this same control had no visible focus ring. */
  nodes: NodeId[];
  /**
   * Identity used to deduplicate, scoped to the recorded page: `<url>\u0000<selector>`, or the
   * role+name fallback within that URL. One control seen in four macro states is still one control;
   * the same `#id` on two routes is not.
   */
  key: string;
  /** Recorded URL this control was seen on. CSS selectors are document-local, so it is part of identity. */
  url: string;
  /** Accessible name, falling back to the tag then the node id. */
  name: string;
  role: string;
  tag: string;
  /** 1-based step where this control is first reached, or null when no recorded step visits it. */
  firstStep: number | null;
  /** Box from the first recorded state that has one, so the maze can draw a ghost over it. */
  rect: FocusSnapshot['rect'];
}

/**
 * Stable identity for "the same control": the recorded page plus the selector. Selectors are
 * document-local, so `#continue` on /checkout and /confirmation are two different controls even
 * though the string matches; within one page, four macro states of `#gift-wrap` are one control.
 * Empty or body selectors fall back to role + name, still scoped to the URL.
 */
function controlKey(focus: FocusSnapshot, url: string): string {
  const selector = focus.selector.trim();
  if (selector !== '' && selector !== 'body') return `${url}\u0000${selector}`;
  return `${url}\u0000${focus.role ?? focus.tag}\u0000${focus.name || focus.tag}`;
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
 * Identity is scoped to the recorded page as well as the selector: a CSS selector is only unique
 * inside one document, so '#continue' on /checkout and '/confirmation' are two controls, while the
 * same selector across macro states of one URL is one control.
 *
 * The page body is excluded: it never draws a focus ring and focusing it is not a control.
 */
export function invisibleFocusNodes(trace: Trace): InvisibleFocusControl[] {
  const byControl = new Map<string, InvisibleFocusControl>();

  for (const [nodeId, entry] of Object.entries(trace.nodes)) {
    const focus = entry.focus;
    if (focus.visibleFocus || focus.isBody) continue;

    const url = trace.macros[entry.macro]?.url ?? '';
    const key = controlKey(focus, url);
    const stepIndex = trace.steps.findIndex((step) => step.node === nodeId);
    const firstStep = stepIndex === -1 ? null : stepIndex + 1;
    const existing = byControl.get(key);

    if (existing === undefined) {
      byControl.set(key, {
        nodes: [nodeId],
        key,
        url,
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

/**
 * How many of `invisibleFocusNodes(trace)`'s controls were reached at one of `nodes`. The maze
 * counts with this so a room and the findings panel name the same controls, never ghost tiles.
 */
export function invisibleControlCount(trace: Trace, nodes: Iterable<NodeId>): number {
  const wanted = new Set(nodes);
  return invisibleFocusNodes(trace).filter((control) => control.nodes.some((node) => wanted.has(node))).length;
}

/** True when this focus position was drawn without a visible focus indicator. */
export function hasInvisibleFocus(focus: FocusSnapshot | undefined): boolean {
  return focus !== undefined && !focus.visibleFocus && !focus.isBody;
}
