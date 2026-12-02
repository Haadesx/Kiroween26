import { useEffect, useRef } from 'react';

export interface ReplayKeys {
  toggle: () => void;
  next: () => void;
  prev: () => void;
}

/**
 * Space and Left/Right drive the replay only when focus is not on a control that owns those
 * keys itself (buttons, links, selects, text fields). The check is on the ancestors as well
 * as the target, so a Space on a label inside a button still belongs to the button.
 */
const INTERACTIVE = [
  'a[href]',
  'button',
  'select',
  'input',
  'textarea',
  'summary',
  '[role="button"]',
  '[role="link"]',
  '[role="combobox"]',
  '[role="listbox"]',
  '[role="textbox"]',
  '[contenteditable="true"]',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

export function useGlobalReplayKeys(keys: ReplayKeys): void {
  // The listener is registered once; the ref keeps it pointing at this render's callbacks.
  const latest = useRef(keys);

  useEffect(() => {
    latest.current = keys;
  });

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
      // Space belongs to an in-progress IME composition, not to the replay.
      if (event.isComposing) return;
      if (event.target instanceof Element && event.target.closest(INTERACTIVE)) return;
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        latest.current.next();
        return;
      }
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        latest.current.prev();
        return;
      }
      if (event.key === ' ') {
        event.preventDefault();
        latest.current.toggle();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}
