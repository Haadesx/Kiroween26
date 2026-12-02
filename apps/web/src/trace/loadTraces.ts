import type { Trace } from '@tabquest/core';

/**
 * No backend (AT7): every trace is bundled at build time. Golden traces win over samples,
 * and a task with neither shows "Not recorded yet" instead of an empty shell.
 *
 * The path is relative to this file: apps/web/src/trace -> repo root.
 */
const bundled = import.meta.glob<Trace>('../../../../traces/{golden,sample}/*.trace.json', {
  eager: true,
  import: 'default',
});

export type TaskId = 'cursed-checkout' | 'cursed-checkout-fixed' | 'haunted-settings';

export interface TaskOption {
  id: TaskId;
  label: string;
  blurb: string;
  /** Path under the roster of fixtures, relative to `${BASE_URL}fixtures/`. */
  fixturePath: string;
}

export const TASKS: readonly TaskOption[] = [
  {
    id: 'cursed-checkout',
    label: 'Cursed Checkout',
    blurb: 'A modal that closes over the keyboard: the trap we ship as the haunted example.',
    fixturePath: 'cursed-checkout/',
  },
  {
    id: 'cursed-checkout-fixed',
    label: 'Cursed Checkout (fixed)',
    blurb: 'The same shop after the Kiro fix: the close button is reachable and Escape works.',
    fixturePath: 'cursed-checkout/?fixed=1',
  },
  {
    id: 'haunted-settings',
    label: 'Haunted Settings',
    blurb: 'A correct native dialog: it loops while open, but Escape leaves it.',
    fixturePath: 'haunted-settings/',
  },
];

const golden = new Map<string, Trace>();
const samples: Trace[] = [];

for (const [path, trace] of Object.entries(bundled)) {
  if (path.includes('/golden/')) {
    if (golden.has(trace.task.id)) {
      // Two goldens for one task would make the UI silently pick the alphabetically later file.
      console.warn(`traces: duplicate golden for task '${trace.task.id}' at ${path}; keeping the first.`);
      continue;
    }
    golden.set(trace.task.id, trace);
  } else {
    samples.push(trace);
  }
}

export type TraceSource = 'golden' | 'sample';

export interface TraceEntry {
  trace: Trace;
  source: TraceSource;
}

/** Golden trace first, then a hand-written sample with the same task id, else null. */
export function getTrace(taskId: TaskId): TraceEntry | null {
  const goldenTrace = golden.get(taskId);
  if (goldenTrace !== undefined) return { trace: goldenTrace, source: 'golden' };
  const sample = samples.find((trace) => trace.task.id === taskId);
  return sample === undefined ? null : { trace: sample, source: 'sample' };
}

export function isTaskId(value: string): value is TaskId {
  return TASKS.some((option) => option.id === value);
}

export function getTask(taskId: TaskId): TaskOption {
  const task = TASKS.find((option) => option.id === taskId);
  if (!task) throw new Error(`Unknown task id: ${taskId}`);
  return task;
}

/** The fixed counterpart of a task, when one exists in the picker. */
export function getFixedTask(taskId: TaskId): TaskOption | null {
  return TASKS.find((option) => option.id === `${taskId}-fixed`) ?? null;
}
