/**
 * Keeping the wisp visible on a narrow screen (G-30) without touching the page's own scroll.
 *
 * `scrollIntoView` scrolls every scrollable ancestor, the document included: on a phone that pulled
 * the visitor away from the hero, and once the replay autoplays it did so on every tick. So the maze
 * measures the overflow of the target inside its own pane and scrolls only that pane.
 */

export interface Box {
  top: number;
  left: number;
  right: number;
  bottom: number;
}

export interface ScrollDelta {
  left: number;
  top: number;
}

export function boxOf(rect: Pick<DOMRect, 'top' | 'left' | 'right' | 'bottom'>): Box {
  return { top: rect.top, left: rect.left, right: rect.right, bottom: rect.bottom };
}

export interface BoxPadding {
  x?: number;
  y?: number;
  /** Stroke/gap around the target that must stay clear too (the focused tile's 3px ring). */
  outline?: number;
}

/**
 * How far `container` must scroll so `target` sits inside it, nearest edge first. A target that is
 * already visible yields zero on that axis, so a reader who scrolled elsewhere is not yanked back.
 *
 * `padding` shrinks the usable box on every side: the maze passes its fog depth so the focused
 * tile is never aligned under an overlay strip.
 */
export function scrollDeltaWithin(container: Box, target: Box, padding: BoxPadding = {}): ScrollDelta {
  const width = container.right - container.left;
  const height = container.bottom - container.top;
  const outline = Math.max(padding.outline ?? 0, 0);
  // A target that only just fits must not be pushed out by the inset: cap it at the slack on
  // each axis, so a fitting tile keeps the plain reveal instead of scrolling.
  const slackX = Math.max(0, (width - (target.right - target.left + outline * 2)) / 2);
  const slackY = Math.max(0, (height - (target.bottom - target.top + outline * 2)) / 2);
  const padX = Math.min(Math.max(padding.x ?? 0, 0), slackX);
  const padY = Math.min(Math.max(padding.y ?? 0, 0), slackY);
  const left_edge = container.left + padX;
  const right_edge = container.right - padX;
  const top_edge = container.top + padY;
  const bottom_edge = container.bottom - padY;

  let left = 0;
  let top = 0;
  if (target.right > right_edge) left = target.right - right_edge;
  else if (target.left < left_edge) left = target.left - left_edge;
  if (target.bottom > bottom_edge) top = target.bottom - bottom_edge;
  else if (target.top < top_edge) top = target.top - top_edge;
  return { left, top };
}

/** Scroll the pane itself. Returns true when it moved, false when the target was already in view. */
export function revealWithin(
  container: HTMLElement,
  target: Element,
  behavior: ScrollBehavior,
  padding: BoxPadding = {},
): boolean {
  const delta = scrollDeltaWithin(
    boxOf(container.getBoundingClientRect()),
    boxOf(target.getBoundingClientRect()),
    padding,
  );
  if (delta.left === 0 && delta.top === 0) return false;
  if (typeof container.scrollBy === 'function') {
    container.scrollBy({ left: delta.left, top: delta.top, behavior });
  } else {
    // jsdom and older engines: an instant jump is still correct, it just cannot animate.
    container.scrollLeft += delta.left;
    container.scrollTop += delta.top;
  }
  return true;
}
