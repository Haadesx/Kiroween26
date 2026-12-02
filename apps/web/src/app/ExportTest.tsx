import type { TaskId } from '../trace/loadTraces';
import { downloadSpec, getSpec } from '../trace/specs';

interface ExportTestProps {
  taskId: TaskId;
  /** False when the task has no bundled trace, which is the only reason to disable the button. */
  hasTrace: boolean;
}

/**
 * Downloads the @playwright/test spec that `tabquest codegen` produced for this trace at build
 * time. The spec is already in the bundle, so there is no request and no backend (AT7).
 */
export function ExportTest({ taskId, hasTrace }: ExportTestProps) {
  const spec = getSpec(taskId);

  const note = !hasTrace
    ? 'No trace is recorded for this task yet, so there is no test to export.'
    : spec === null
      ? 'This build has no generated spec for the task. Regenerate it with `pnpm --filter @tabquest/web gen:specs` and rebuild.'
      : `Downloads ${spec.fileName}: the @playwright/test regression test generated from this trace. It asserts the desired behaviour, so it fails on the cursed page and passes once the fix is in.`;

  return (
    <section className="export" aria-labelledby="export-heading">
      <h2 id="export-heading">Export test</h2>
      <button type="button" onClick={() => downloadSpec(taskId)} disabled={!hasTrace || spec === null}>
        Export test
      </button>
      <p className="hint" id="export-note">
        {note}
      </p>
    </section>
  );
}
