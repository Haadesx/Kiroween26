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
    ? 'No recording for this task yet, so there is no test to download.'
    : spec === null
      ? 'This build has no automated test for this task yet.'
      : source === 'golden'
        ? 'Downloads an automated test for your developers. It fails while the trap is there and passes once it is fixed.'
        : source === 'real-world' && taskId.endsWith('-fixed')
          ? 'Downloads an automated test for your developers, made from this fixed recording: it checks that the goal can be reached by the recorded route.'
          : source === 'real-world'
            ? 'Downloads an automated test for your developers, made from this recording. It only checks that the goal can be reached by the recorded route, so it passes on the broken page too.'
            : 'Downloads an automated test for your developers, made from the bundled sample recording. It repeats the keys recorded in the sample.';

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
