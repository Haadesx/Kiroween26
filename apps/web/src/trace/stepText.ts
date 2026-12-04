import type { Trace } from '@tabquest/core';
import { findingLabel, plainExplanation } from './findings';
import { isBackwardsStep, type BackwardsStep } from './backwardsFocus';
import { hasInvisibleFocus } from './invisibleFocus';

export interface StepDescription {
  /** 1-based step number straight from the trace (`steps[].i`). */
  i: number;
  name: string;
  role: string;
  inDialog: string | null;
  /** True when the focused control was drawn without a visible focus indicator (WCAG 2.4.7). */
  invisibleFocus: boolean;
  /** True when this step is in the backwards set passed to describeStep. */
  backwardsFocus: boolean;
  /** True when focus was on the page itself: a navigation step, not a control. */
  isBody: boolean;
  /** URL of the macro state this step ended in, when the trace recorded one. */
  url: string | null;
  text: string;
}

/** URL a step ended on, via its node's macro. Null when the trace has no macro for the node. */
function stepUrl(trace: Trace, step: Trace['steps'][number] | undefined): string | null {
  if (step === undefined) return null;
  const macro = trace.nodes[step.node]?.macro;
  if (macro === undefined) return null;
  return trace.macros[macro]?.url ?? null;
}

/**
 * The one place the step sentence is built, so the list, the live region and the tests never
 * disagree. Role falls back to the tag; a nameless control falls back to its tag too, and a
 * node missing from the trace falls back to its id instead of printing '' or undefined.
 *
 * Two special cases are worded here rather than in the components:
 * - a control with no visible focus indicator gets the clause appended (the ghost glyph beside it
 *   is decoration; this clause is its text alternative, which is why the icon is aria-hidden);
 * - a step that ends on the page body is not a control. "focus on '' body" is meaningless to a
 *   reader, so it says focus is on the page itself; a body step is NOT proof that a navigation
 *   happened (Tab can reach body, and focus can fall there when a control is removed), so the
 *   new route is appended only when the recorded URLs actually differ.
 *
 * `backwards` is the output of `backwardsFocusSteps(trace)`; a step in it gets the reading-order
 * hint appended. Omitting it leaves the sentence exactly as before. `previous` is only used to
 * detect a navigation on a body step.
 */
export function describeStep(
  trace: Trace,
  step: Trace['steps'][number],
  backwards: BackwardsStep[] = [],
  previous?: Trace['steps'][number],
): StepDescription {
  const focus = trace.nodes[step.node]?.focus;
  const name = focus ? focus.name || focus.tag : step.node;
  const role = focus ? (focus.role ?? focus.tag) : 'unknown';
  const inDialog = focus?.inDialog ?? null;
  const invisibleFocus = hasInvisibleFocus(focus);
  const isBody = focus?.isBody === true;
  const url = stepUrl(trace, step);
  // Backwards steps are keyed by 0-based index into trace.steps; the recorder writes `i` dense and
  // 1-based, so `i - 1` is the fallback when the step object is not the one in the trace.
  const found = trace.steps.indexOf(step);
  const backwardsFocus = isBackwardsStep(backwards, found === -1 ? step.i - 1 : found);

  if (isBody) {
    const previousUrl = stepUrl(trace, previous);
    const moved = url !== null && previousUrl !== null && url !== previousUrl;
    return {
      i: step.i,
      name,
      role,
      inDialog,
      invisibleFocus,
      backwardsFocus,
      isBody,
      url,
      text:
        `Step ${step.i}: ${step.key} → focus is on the page itself (no control focused)` +
        (moved ? ` — now on ${url}` : ''),
    };
  }

  const dialog = inDialog ? ` in dialog '${inDialog}'` : '';
  const gap = invisibleFocus ? ' — no visible focus indicator' : '';
  const jump = backwardsFocus ? ' — focus jumped backwards' : '';
  return {
    i: step.i,
    name,
    role,
    inDialog,
    invisibleFocus,
    backwardsFocus,
    isBody,
    url,
    text: `Step ${step.i}: ${step.key} → focus on '${name}' ${role}${dialog}${gap}${jump}`,
  };
}

/**
 * Sentence for the polite live region: the step, plus a finding the step *enters*.
 * A finding is announced when this step visits one of its nodes and the previous step did not —
 * so the sample trap (two nodes, four visiting steps) is said once instead of four times, while a
 * step that lands in the middle of a span from outside still announces it.
 * Worded differently from the list item so it reads as a sentence rather than a duplicate row.
 *
 * Steps are read positionally (`steps[cursor - 1]`): the recorder writes them dense, ordered and
 * 1-based, and `steps[].i` is displayed exactly as recorded.
 */
export function stepAnnouncement(trace: Trace, cursor: number): string {
  const index = cursor - 1;
  const step = trace.steps[index];
  if (!step) return '';
  const previous = trace.steps[index - 1];
  const description = describeStep(trace, step, [], previous);
  const parts: string[] = [];

  if (description.isBody) {
    const previousUrl = stepUrl(trace, previous);
    const moved = description.url !== null && previousUrl !== null && description.url !== previousUrl;
    parts.push(
      `Step ${description.i} of ${trace.steps.length}: ${step.key}. Focus is on the page itself (no control focused)` +
        (moved ? `, now on ${description.url}` : '') +
        '.',
    );
  } else {
    const dialog = description.inDialog ? `, in dialog '${description.inDialog}'` : '';
    parts.push(
      `Step ${description.i} of ${trace.steps.length}: ${step.key}. Focus is on '${description.name}', ${description.role}${dialog}.`,
    );
    if (description.invisibleFocus) parts.push('No visible focus indicator.');
  }

  for (const finding of trace.findings) {
    const enters = finding.nodes.includes(step.node) && !(previous && finding.nodes.includes(previous.node));
    if (enters) parts.push(`Finding (${findingLabel(finding.kind)}): ${plainExplanation(trace, finding)}`);
  }
  return parts.join(' ');
}
