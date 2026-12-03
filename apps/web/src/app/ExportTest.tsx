import { useState } from 'react';
import type { TaskId, TraceSource } from '../trace/loadTraces';
import { downloadSpec, getSpec } from '../trace/specs';

interface ExportTestProps {
  taskId: TaskId;
  /** False when the task has no bundled trace, which is the only reason to disable the button. */
  hasTrace: boolean;
  /** Where the bundled trace came from: a golden CI recording, a real-library recording, or the hand-written sample. */
  source: TraceSource | null;
}

interface DownloadStatus {
  taskId: TaskId;
  text: string;
}

/**
 * Downloads the @playwright/test spec that `tabquest codegen` produced for this trace at build
 * time. The spec is already in the bundle, so there is no request and no backend (AT7).
 *
 * Saving a file changes nothing in the DOM, so the click writes a polite status line. The line is
 * always mounted (an announcement is only reliable when the live region already exists) and is
 * scoped to the task that produced it, so switching tasks never shows one task's download as if it
 * belonged to another. It also gives TabQuest's own dogfood run (G-31) something observable.
 */
export function ExportTest({ taskId, hasTrace, source }: ExportTestProps) {
  const spec = getSpec(taskId);
  const [status, setStatus] = useState<DownloadStatus | null>(null);
  const statusText = status !== null && status.taskId === taskId ? status.text : '';

  const note = !hasTrace
    ? 'No trace is recorded for this task yet, so there is no test to export.'
    : spec === null
      ? 'This build has no generated spec for the task. Regenerate it with `pnpm --filter @tabquest/web gen:specs` and rebuild.'
      : source === 'golden'
        ? `Downloads ${spec.fileName}: the @playwright/test regression test generated from this trace. It asserts the desired behaviour, so it fails on the cursed page and passes once the fix is in.`
        : source === 'real-world' && taskId.endsWith('-fixed')
          ? `Downloads ${spec.fileName}, generated from this fixed recording: it checks that the goal is reachable by the recorded route. Point TABQUEST_BASE_URL at the site's fixtures/ folder.`
          : source === 'real-world'
            ? `Downloads ${spec.fileName}, generated from this recording. It checks only that the goal is reachable by the recorded route, so it passes on the broken page too: codegen exports a trap test only for a trap inside a dialog, and this page's finding is not one. Point TABQUEST_BASE_URL at the site's fixtures/ folder.`
            : `Downloads ${spec.fileName}: the @playwright/test regression test generated from the bundled sample trace. It pins the sample's recorded keys; a golden trace recorded in CI makes it pin the live fixture.`;

  const exportSpec = () => {
    const entry = getSpec(taskId);
    if (entry === null) return;
    downloadSpec(taskId);
    setStatus({ taskId, text: `Download requested: ${entry.fileName}` });
  };

  return (
    <section className="export" aria-labelledby="export-heading">
      <h2 id="export-heading">Export test</h2>
      <button type="button" onClick={exportSpec} disabled={!hasTrace || spec === null}>
        Export test
      </button>
      <p className="hint" id="export-note">
        {note}
      </p>
      <p className="hint" role="status" data-testid="export-status">
        {statusText}
      </p>
    </section>
  );
}
