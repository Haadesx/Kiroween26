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

/**
 * How far `container` must scroll so `target` sits inside it, nearest edge first. A target that is
 * already visible yields zero on that axis, so a reader who scrolled elsewhere is not yanked back.
 */
export function scrollDeltaWithin(container: Box, target: Box): ScrollDelta {
  let left = 0;
  let top = 0;
  if (target.right > container.right) left = target.right - container.right;
  else if (target.left < container.left) left = target.left - container.left;
  if (target.bottom > container.bottom) top = target.bottom - container.bottom;
  else if (target.top < container.top) top = target.top - container.top;
  return { left, top };
}

/** Scroll the pane itself. Returns true when it moved, false when the target was already in view. */
export function revealWithin(container: HTMLElement, target: Element, behavior: ScrollBehavior): boolean {
  const delta = scrollDeltaWithin(boxOf(container.getBoundingClientRect()), boxOf(target.getBoundingClientRect()));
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
