import type { Trace } from '@tabquest/core';
import type { TaskOption } from '../trace/loadTraces';
import { toSpeed, type Replay } from './useReplay';

interface ReplayControlsProps {
  /** Null when the task has no bundled trace: the row stays mounted, its replay actions disabled. */
  trace: Trace | null;
  replay: Replay;
  /** The fixed twin of the current task, or null when no such task exists. */
  fixedTask: TaskOption | null;
  onShowFix: () => void;
  fixtureHref: string;
  fixtureLabel: string;
}

/**
 * Every control is a native button, select or link, so Space/Enter/arrow semantics come from
 * the platform. The replay's own Space and arrow shortcuts are suppressed while focus is on
 * one of these (see useGlobalReplayKeys) rather than by disabling the shortcuts globally.
 *
 * The row is always mounted, even with no trace: unmounting it would make the layout jump and
 * would take away the only way back from "Show fix" when the fixed trace is not bundled yet.
 * Only the replay actions are disabled, and the hint says why.
 */
export function ReplayControls({
  trace,
  replay,
  fixedTask,
  onShowFix,
  fixtureHref,
  fixtureLabel,
}: ReplayControlsProps) {
  const lastStep = trace?.steps.length ?? 0;
  const hasTrace = trace !== null;

  return (
    <div className="replay-controls">
      <div className="control-row">
        <button type="button" className="primary" onClick={replay.toggle} disabled={!hasTrace}>
          {replay.playing ? 'Pause' : 'Summon'}
        </button>
        <button type="button" onClick={replay.prev} disabled={!hasTrace}>
          Step back
        </button>
        <button type="button" onClick={replay.next} disabled={!hasTrace}>
          Step forward
        </button>
        <span className="speed">
          <label htmlFor="speed">Speed</label>
          <select
            id="speed"
            value={String(replay.speed)}
            onChange={(event) => replay.setSpeed(toSpeed(event.target.value))}
            disabled={!hasTrace}
          >
            <option value="0.5">0.5×</option>
            <option value="1">1×</option>
            <option value="2">2×</option>
          </select>
        </span>
        <button type="button" onClick={onShowFix} disabled={fixedTask === null}>
          Show fix
        </button>
        <a className="try-it" href={fixtureHref} target="_blank" rel="noopener noreferrer">
          Try it yourself
          <span className="visually-hidden"> (opens the {fixtureLabel} fixture in a new tab)</span>
        </a>
      </div>
      <p className="hint" id="show-fix-note">
        Show fix switches to the Kiro-fixed Cursed Checkout trace, which becomes available once that trace is
        recorded.
      </p>
      <p className="hint">
        {hasTrace
          ? `Step ${replay.cursor} of ${lastStep}. Space plays or pauses, and the Left and Right arrow keys step back and forward, while focus is not on a control.`
          : 'No trace is recorded for this task yet, so the replay controls are disabled. Try it yourself opens the fixture, and the task picker switches traces.'}
      </p>
    </div>
  );
}
