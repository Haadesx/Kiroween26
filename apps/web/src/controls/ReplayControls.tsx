import type { Trace } from '@tabquest/core';
import type { TaskOption } from '../trace/loadTraces';
import { toSpeed, type Replay } from './useReplay';

interface ReplayControlsProps {
  trace: Trace;
  replay: Replay;
  highContrast: boolean;
  onToggleHighContrast: () => void;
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
 */
export function ReplayControls({
  trace,
  replay,
  highContrast,
  onToggleHighContrast,
  fixedTask,
  onShowFix,
  fixtureHref,
  fixtureLabel,
}: ReplayControlsProps) {
  const lastStep = trace.steps.length;

  return (
    <div className="replay-controls">
      <div className="control-row">
        <button type="button" className="primary" onClick={replay.toggle}>
          {replay.playing ? 'Pause' : 'Summon'}
        </button>
        <button type="button" onClick={replay.prev}>
          Step back
        </button>
        <button type="button" onClick={replay.next}>
          Step forward
        </button>
        <span className="speed">
          <label htmlFor="speed">Speed</label>
          <select
            id="speed"
            value={String(replay.speed)}
            onChange={(event) => replay.setSpeed(toSpeed(event.target.value))}
          >
            <option value="0.5">0.5×</option>
            <option value="1">1×</option>
            <option value="2">2×</option>
          </select>
        </span>
        <button type="button" onClick={onShowFix} disabled={fixedTask === null} aria-describedby="show-fix-note">
          Show fix
        </button>
        <a className="try-it" href={fixtureHref} target="_blank" rel="noopener noreferrer">
          Try it yourself
          <span className="visually-hidden"> (opens the {fixtureLabel} fixture in a new tab)</span>
        </a>
        <button type="button" aria-pressed={highContrast} onClick={onToggleHighContrast}>
          High contrast
        </button>
      </div>
      <p className="hint" id="show-fix-note">
        Show fix switches to the Kiro-fixed Cursed Checkout trace, which becomes available once that trace is
        recorded.
      </p>
      <p className="hint">
        Step {replay.cursor} of {lastStep}. Space plays or pauses, and the Left and Right arrow keys step back and
        forward, while focus is not on a control.
      </p>
    </div>
  );
}
