import type { Trace } from '@tabquest/core';
import { findingLabel } from './findings';

export interface StepDescription {
  /** 1-based step number straight from the trace (`steps[].i`). */
  i: number;
  name: string;
  role: string;
  inDialog: string | null;
  text: string;
}

/**
 * The one place the step sentence is built, so the list, the live region and the tests never
 * disagree. Role falls back to the tag; a nameless control falls back to its tag too, and a
 * node missing from the trace falls back to its id instead of printing '' or undefined.
 */
export function describeStep(trace: Trace, step: Trace['steps'][number]): StepDescription {
  const focus = trace.nodes[step.node]?.focus;
  const name = focus ? focus.name || focus.tag : step.node;
  const role = focus ? (focus.role ?? focus.tag) : 'unknown';
  const inDialog = focus?.inDialog ?? null;
  const dialog = inDialog ? ` in dialog '${inDialog}'` : '';
  return {
    i: step.i,
    name,
    role,
    inDialog,
    text: `Step ${step.i}: ${step.key} → focus on '${name}' ${role}${dialog}`,
  };
}

/**
 * Sentence for the polite live region: the step, plus the finding it first reaches.
 * A finding is announced once, on the first step that visits one of its nodes — the sample trap
 * spans two nodes and is visited by four steps, and repeating the same long sentence four times
 * is noise for a screen-reader user. Worded differently from the list item so it reads as a
 * sentence rather than a duplicate of the row.
 *
 * Steps are read positionally (`steps[cursor - 1]`): the recorder writes them dense, ordered and
 * 1-based, and `steps[].i` is displayed exactly as recorded.
 */
export function stepAnnouncement(trace: Trace, cursor: number): string {
  const step = trace.steps[cursor - 1];
  if (!step) return '';
  const description = describeStep(trace, step);
  const dialog = description.inDialog ? `, in dialog '${description.inDialog}'` : '';
  const parts = [
    `Step ${description.i} of ${trace.steps.length}: ${step.key}. Focus is on '${description.name}', ${description.role}${dialog}.`,
  ];
  for (const finding of trace.findings) {
    const firstVisit = trace.steps.findIndex((candidate) => finding.nodes.includes(candidate.node));
    if (firstVisit === cursor - 1) {
      parts.push(`Finding (${findingLabel(finding.kind)}): ${finding.explanation}`);
    }
  }
  return parts.join(' ');
}
