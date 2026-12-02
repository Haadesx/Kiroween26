import type { Trace } from '@tabquest/core';
import { findingLabel } from './findings';
import { hasInvisibleFocus } from './invisibleFocus';

export interface StepDescription {
  /** 1-based step number straight from the trace (`steps[].i`). */
  i: number;
  name: string;
  role: string;
  inDialog: string | null;
  /** True when the focused control was drawn without a visible focus indicator (WCAG 2.4.7). */
  invisibleFocus: boolean;
  text: string;
}

/**
 * The one place the step sentence is built, so the list, the live region and the tests never
 * disagree. Role falls back to the tag; a nameless control falls back to its tag too, and a
 * node missing from the trace falls back to its id instead of printing '' or undefined.
 *
 * A control with no visible focus indicator gets the clause appended here, so every consumer of
 * the sentence says the same thing. The ghost glyph next to it is decoration: this clause is its
 * text alternative, which is why the icon itself is aria-hidden.
 */
export function describeStep(trace: Trace, step: Trace['steps'][number]): StepDescription {
  const focus = trace.nodes[step.node]?.focus;
  const name = focus ? focus.name || focus.tag : step.node;
  const role = focus ? (focus.role ?? focus.tag) : 'unknown';
  const inDialog = focus?.inDialog ?? null;
  const invisibleFocus = hasInvisibleFocus(focus);
  const dialog = inDialog ? ` in dialog '${inDialog}'` : '';
  const gap = invisibleFocus ? ' — no visible focus indicator' : '';
  return {
    i: step.i,
    name,
    role,
    inDialog,
    invisibleFocus,
    text: `Step ${step.i}: ${step.key} → focus on '${name}' ${role}${dialog}${gap}`,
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
  const description = describeStep(trace, step);
  const dialog = description.inDialog ? `, in dialog '${description.inDialog}'` : '';
  const previous = trace.steps[index - 1];
  const parts = [
    `Step ${description.i} of ${trace.steps.length}: ${step.key}. Focus is on '${description.name}', ${description.role}${dialog}.`,
  ];
  if (description.invisibleFocus) parts.push('No visible focus indicator.');
  for (const finding of trace.findings) {
    const enters = finding.nodes.includes(step.node) && !(previous && finding.nodes.includes(previous.node));
    if (enters) parts.push(`Finding (${findingLabel(finding.kind)}): ${finding.explanation}`);
  }
  return parts.join(' ');
}
