import { useState } from 'react';
import type { TaskId, TraceSource } from '../trace/loadTraces';
import { downloadSpec, getSpec } from '../trace/specs';

interface ExportTestProps {
  taskId: TaskId;
  /** False when the task has no bundled trace, which is the only reason to disable the button. */
  hasTrace: boolean;
  /** Where the bundled trace came from: a golden CI recording, or the hand-written sample. */
  source: TraceSource | null;
}

/**
 * Downloads the @playwright/test spec that `tabquest codegen` produced for this trace at build
 * time. The spec is already in the bundle, so there is no request and no backend (AT7).
 *
 * Saving a file changes nothing in the DOM, so the click writes a visible, polite status line
 * ("Exported <file>."). That gives a sighted user confirmation, gives a screen-reader user an
 * announcement, and gives TabQuest's own dogfood run (G-31) something observable to assert
 * instead of only proving the button can be reached.
 */
export function ExportTest({ taskId, hasTrace, source }: ExportTestProps) {
  const spec = getSpec(taskId);
  const [status, setStatus] = useState('');

  const note = !hasTrace
    ? 'No trace is recorded for this task yet, so there is no test to export.'
    : spec === null
      ? 'This build has no generated spec for the task. Regenerate it with `pnpm --filter @tabquest/web gen:specs` and rebuild.'
      : source === 'golden'
        ? `Downloads ${spec.fileName}: the @playwright/test regression test generated from this trace. It asserts the desired behaviour, so it fails on the cursed page and passes once the fix is in.`
        : `Downloads ${spec.fileName}: the @playwright/test regression test generated from the bundled sample trace. It pins the sample's recorded keys; a golden trace recorded in CI makes it pin the live fixture.`;

  const exportSpec = () => {
    const entry = getSpec(taskId);
    if (entry === null) return;
    // Says the same thing whether or not the browser reports success: the spec text is bundled,
    // so a failed download is a browser setting, and the file name is the useful part either way.
    downloadSpec(taskId);
    setStatus(`Exported ${entry.fileName}.`);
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
      {status === '' ? null : (
        <p className="hint" role="status" data-testid="export-status">
          {status}
        </p>
      )}
    </section>
  );
}
