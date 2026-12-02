import type { Trace } from '@tabquest/core';
import { Maze } from '../maze/Maze';

export interface MazeSlotProps {
  trace: Trace;
  /** 1-based step currently shown. */
  step: number;
  reducedMotion: boolean;
}

/**
 * The maze slot: the only place in the shell that imports `../maze/Maze` (wp7-maze, G-22).
 * The drawing owns the accessible name of the SVG (`role="img"`, `aria-labelledby` its own
 * <title>, `aria-describedby="trace-list"`), so the figure keeps a caption rather than
 * repeating that description: the caption adds the replay position, which the SVG's summary
 * deliberately leaves out.
 */
export function MazeSlot({ trace, step, reducedMotion }: MazeSlotProps) {
  return (
    <figure className="maze" data-testid="maze" data-reduced-motion={reducedMotion ? 'true' : 'false'}>
      <Maze trace={trace} step={step} reducedMotion={reducedMotion} />
      <figcaption>
        Maze for “{trace.task.title}”, showing step {step} of {trace.steps.length}. The trace list is the full text
        equivalent of this drawing.
      </figcaption>
    </figure>
  );
}
