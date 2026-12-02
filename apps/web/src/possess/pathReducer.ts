/** The visitor's live path, as a pure reducer so it can be tested without a browser. */

import { stopKey, type FocusStop } from './describe';

export interface PathState {
  readonly stops: readonly FocusStop[];
  /** Name of the dialog the visitor is cycling inside, or null while they are free. */
  readonly stuckDialog: string | null;
}

export const EMPTY_PATH: PathState = { stops: [], stuckDialog: null };

/** The same control focused this many times while one dialog holds focus counts as a cycle. */
export const STUCK_REPEATS = 2;

/** Bound the list if someone leans on Tab for a minute. */
export const PATH_LIMIT = 400;

export function addStop(state: PathState, stop: FocusStop): PathState {
  if (state.stops.length >= PATH_LIMIT) {
    return state;
  }
  const stops = [...state.stops, stop];
  return { stops, stuckDialog: stuckDialogIn(stops) };
}

/** Only the trailing run inside the current dialog counts, so leaving it clears the verdict. */
function stuckDialogIn(stops: readonly FocusStop[]): string | null {
  const last = stops[stops.length - 1];
  if (last === undefined || last.inDialog === null) {
    return null;
  }

  let start = stops.length - 1;
  while (start > 0 && stops[start - 1]?.inDialog === last.inDialog) {
    start -= 1;
  }

  const seen = new Map<string, number>();
  for (let index = start; index < stops.length; index += 1) {
    const stop = stops[index];
    if (stop === undefined) {
      continue;
    }
    const key = stopKey(stop);
    const count = (seen.get(key) ?? 0) + 1;
    if (count >= STUCK_REPEATS) {
      return last.inDialog;
    }
    seen.set(key, count);
  }
  return null;
}
