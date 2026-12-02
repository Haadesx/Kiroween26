import type { Trace } from '@tabquest/core';

export interface MazeSlotProps {
  trace: Trace;
  /** 1-based step currently shown. */
  step: number;
  reducedMotion: boolean;
}

/**
 * The maze slot. This is the only component allowed to import `../maze/Maze`; wp7-maze lands
 * there in P2 behind exactly `{ trace, step, reducedMotion }`. Until then the figure carries
 * the caption, so the two-pane layout and its text equivalent are already in place.
 */
export function MazeSlot({ trace, step, reducedMotion }: MazeSlotProps) {
  return (
    <figure className="maze" data-testid="maze" data-reduced-motion={reducedMotion ? 'true' : 'false'}>
      <p className="maze-placeholder" aria-hidden="true">
        Room map pending
      </p>
      <figcaption>
        Maze for “{trace.task.title}”, showing step {step} of {trace.steps.length}. The drawing arrives in phase 2;
        until then this caption and the trace list are the full text equivalent.
      </figcaption>
    </figure>
  );
}
