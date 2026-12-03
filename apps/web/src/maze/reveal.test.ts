import { describe, expect, it } from 'vitest';
import { scrollDeltaWithin } from './reveal';

/**
 * The maze scrolls its own pane (never the document) so the wisp stays visible on a phone. These
 * are the deltas behind that: nearest edge first, zero when the target is already in view.
 */
describe('scrolling the maze pane to the wisp (G-30)', () => {
  const pane = { top: 0, left: 0, right: 320, bottom: 500 };

  it('does nothing when the target is already inside the pane', () => {
    expect(scrollDeltaWithin(pane, { top: 40, left: 20, right: 120, bottom: 140 })).toEqual({ left: 0, top: 0 });
  });

  it('scrolls down by exactly the overflow past the bottom edge', () => {
    expect(scrollDeltaWithin(pane, { top: 900, left: 0, right: 100, bottom: 1000 })).toEqual({ left: 0, top: 500 });
  });

  it('scrolls up by the overflow above the top edge', () => {
    const lower = { top: 900, left: 0, right: 320, bottom: 1400 };
    expect(scrollDeltaWithin(lower, { top: 800, left: 0, right: 100, bottom: 880 })).toEqual({ left: 0, top: -100 });
  });

  it('scrolls right and left on the horizontal axis', () => {
    expect(scrollDeltaWithin(pane, { top: 10, left: 300, right: 400, bottom: 110 })).toEqual({ left: 80, top: 0 });
    expect(scrollDeltaWithin(pane, { top: 10, left: -60, right: 40, bottom: 110 })).toEqual({ left: -60, top: 0 });
  });

  it('moves both axes when the target sticks out on both', () => {
    expect(scrollDeltaWithin(pane, { top: 600, left: 400, right: 500, bottom: 700 })).toEqual({ left: 180, top: 200 });
  });

  it('clamps the inset so a tile that already fits is not pushed out (150px pane, 132px tile)', () => {
    // Codex's case: the tile fits with its 3px outline; a 28px inset would scroll it out of view.
    const narrow = { top: 0, left: 0, right: 150, bottom: 150 };
    const tile = { top: 10, left: 10, right: 142, bottom: 142 };
    expect(scrollDeltaWithin(narrow, tile, { x: 28, y: 28, outline: 3 })).toEqual({ left: 0, top: 0 });

    // A tile that genuinely overflows still scrolls, inset and all.
    const over = { top: 10, left: 10, right: 190, bottom: 142 };
    expect(scrollDeltaWithin(narrow, over, { x: 28, y: 28, outline: 3 }).left).toBeGreaterThan(0);
  });

  it('never returns a negative overshoot from the far edge', () => {
    // A target taller than the pane pins to the nearest edge rather than the middle.
    const tall = { top: 480, left: 10, right: 110, bottom: 1400 };
    expect(scrollDeltaWithin(pane, tall)).toEqual({ left: 0, top: 900 });
  });
});
