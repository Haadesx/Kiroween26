import { GENERATED_SPECS } from './specs.generated';
import type { TaskId } from './loadTraces';

/** Served as-is in the download; browsers save it, editors highlight it. */
export const SPEC_MIME = 'text/typescript;charset=utf-8';

export interface SpecEntry {
  fileName: string;
  spec: string;
}

/**
 * The Playwright spec generated at build time from the task's trace, or null when the task has
 * no trace (in which case the Export button is disabled with an explanation).
 */
export function getSpec(taskId: TaskId): SpecEntry | null {
  return GENERATED_SPECS[taskId] ?? null;
}

/** The exact bytes the button hands to the browser, kept separate so a test can read them. */
export function specBlob(taskId: TaskId): { fileName: string; blob: Blob } | null {
  const entry = getSpec(taskId);
  if (entry === null) return null;
  return { fileName: entry.fileName, blob: new Blob([entry.spec], { type: SPEC_MIME }) };
}

/**
 * Saves `<task-id>.spec.ts` through an object URL. No backend (AT7): the spec is already in the
 * bundle. Revoking on a task of its own keeps the URL alive until the download has started in
 * Firefox, which otherwise cancels it.
 */
export function downloadSpec(taskId: TaskId): boolean {
  const payload = specBlob(taskId);
  if (payload === null) return false;

  const url = URL.createObjectURL(payload.blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = payload.fileName;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
  return true;
}
