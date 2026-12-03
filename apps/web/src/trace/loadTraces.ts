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

// Real libraries, reproduced from their published versions in examples/real-world/<case>/. Each
// case's before/after recordings become the task <case> and its Show fix twin <case>-fixed.
const realWorld = import.meta.glob<Trace>('../../../../examples/real-world/*/{before,after}.trace.json', {
  eager: true,
  import: 'default',
});

export type TaskId =
  | 'cursed-checkout'
  | 'cursed-checkout-fixed'
  | 'haunted-settings'
  | 'monaco-tab-trapping'
  | 'monaco-tab-trapping-fixed'
  | 'codemirror5-tab-trapping'
  | 'codemirror5-tab-trapping-fixed'
  | 'ace-tab-trapping'
  | 'ace-tab-trapping-fixed'
  | 'tingle-modal-focus-lost'
  | 'tingle-modal-focus-lost-fixed';

export interface TaskOption {
  id: TaskId;
  label: string;
  blurb: string;
  /** Path under the roster of fixtures, relative to `${BASE_URL}fixtures/`. */
  fixturePath: string;
  /** A published third-party library rather than one of our haunted test pages. */
  realWorld?: true;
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
    blurb: 'The same shop after the fix: the close button is reachable and Escape works.',
    fixturePath: 'cursed-checkout/?fixed=1',
  },
  {
    id: 'haunted-settings',
    label: 'Haunted Settings',
    blurb: 'A correct native dialog: it loops while open, but Escape leaves it.',
    fixturePath: 'haunted-settings/',
  },
  {
    id: 'monaco-tab-trapping',
    label: 'Monaco Editor 0.52.2',
    blurb:
      'The code editor inside VS Code, as published, default settings: Tab indents, so a keyboard user who enters the editor cannot Tab out of it.',
    fixturePath: 'real-world/monaco-tab-trapping/before.html',
    realWorld: true,
  },
  {
    id: 'monaco-tab-trapping-fixed',
    label: 'Monaco Editor 0.52.2 (fixed)',
    blurb: "The same version with the editor's own Tab-moves-focus mode switched on.",
    fixturePath: 'real-world/monaco-tab-trapping/after.html',
    realWorld: true,
  },
  {
    id: 'codemirror5-tab-trapping',
    label: 'CodeMirror 5.65.21',
    blurb:
      'A code editor used across many sites, as published, default keymap: Tab and Shift+Tab indent, so focus cannot leave the editor.',
    fixturePath: 'real-world/codemirror5-tab-trapping/before.html',
    realWorld: true,
  },
  {
    id: 'codemirror5-tab-trapping-fixed',
    label: 'CodeMirror 5.65.21 (fixed)',
    blurb: "The same version with Tab and Shift+Tab rebound through the editor's documented extraKeys option.",
    fixturePath: 'real-world/codemirror5-tab-trapping/after.html',
    realWorld: true,
  },
  {
    id: 'ace-tab-trapping',
    label: 'Ace editor 1.32.7',
    blurb:
      'The code editor behind Cloud9 and many config pages, as published, default settings: Tab indents, so focus cannot leave the editor.',
    fixturePath: 'real-world/ace-tab-trapping/before.html',
    realWorld: true,
  },
  {
    id: 'ace-tab-trapping-fixed',
    label: 'Ace editor 1.32.7 (fixed)',
    blurb: "The same version with the editor's own opt-in keyboard-accessibility mode switched on.",
    fixturePath: 'real-world/ace-tab-trapping/after.html',
    realWorld: true,
  },
  {
    id: 'tingle-modal-focus-lost',
    label: 'tingle.js 0.16.0 modal',
    blurb:
      'A popup library, as published, default settings: opening the modal leaves focus behind it, and closing it drops focus on the page body.',
    fixturePath: 'real-world/tingle-modal-focus-lost/before.html',
    realWorld: true,
  },
  {
    id: 'tingle-modal-focus-lost-fixed',
    label: 'tingle.js 0.16.0 modal (fixed)',
    blurb:
      "The same version with focus moved in and handed back through the library's documented open and close callbacks (page code; the library has no focus option).",
    fixturePath: 'real-world/tingle-modal-focus-lost/after.html',
    realWorld: true,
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

// Recorded locally against the published library, not by the CI recorder, so kept apart from golden.
const realWorldTraces = new Map<string, Trace>();
for (const [path, trace] of Object.entries(realWorld)) {
  const match = /real-world\/([^/]+)\/(before|after)\.trace\.json$/.exec(path);
  if (match === null) continue;
  realWorldTraces.set(match[2] === 'before' ? match[1]! : `${match[1]}-fixed`, trace);
}

export type TraceSource = 'golden' | 'sample' | 'real-world';

export interface TraceEntry {
  trace: Trace;
  source: TraceSource;
}

/** Golden trace first, then a hand-written sample with the same task id, else null. */
export function getTrace(taskId: TaskId): TraceEntry | null {
  const goldenTrace = golden.get(taskId);
  if (goldenTrace !== undefined) return { trace: goldenTrace, source: 'golden' };
  const realWorldTrace = realWorldTraces.get(taskId);
  if (realWorldTrace !== undefined) return { trace: realWorldTrace, source: 'real-world' };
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
