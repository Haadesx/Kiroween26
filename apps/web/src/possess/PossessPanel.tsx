/** "Try it with your keyboard": the visitor's own path, live, inside the real test page.
 *
 *  This is deliberately not an audit. TabQuest's findings come from a recorded run; this panel
 *  shows what *your* keys do in this tab, right now, by watching where the keyboard goes inside the
 *  embedded page. No key events are ever sent by the panel — the browser moves the keyboard, we only
 *  watch.
 */

import { useCallback, useEffect, useRef, useState, type ReactElement, type SyntheticEvent } from 'react';

import { getTask, type TaskId } from '../trace/loadTraces';

import { describeStop, snapshotOf } from './describe';
import { addStop, EMPTY_PATH, type PathState } from './pathReducer';
import './possess.css';

/**
 * Per task: the page this panel loads, and what the visitor should expect from its own Escape.
 * The cursed shop swallows the key on purpose; the fixed shop and the settings dialog hand the
 * keyboard back, so "this shop traps the keyboard" is only true for one of the three.
 */
const POSSESSED: Record<TaskId, { fixturePath: string; escapeNote: string }> = {
  'cursed-checkout': {
    fixturePath: 'cursed-checkout/',
    escapeNote: 'The shop swallows the first Escape: that is the bug on show. The second press is ours.',
  },
  'cursed-checkout-fixed': {
    fixturePath: 'cursed-checkout/?fixed=1',
    escapeNote: 'The fixed shop closes the popup on Escape and hands the keyboard back.',
  },
  'haunted-settings': {
    fixturePath: 'haunted-settings/',
    escapeNote: 'Escape closes this popup and returns the keyboard to whatever opened it.',
  },
  'monaco-tab-trapping': {
    fixturePath: 'real-world/monaco-tab-trapping/before.html',
    escapeNote:
      'The real Monaco Editor with its default settings: inside the editor, Tab and Shift+Tab indent instead of moving on.',
  },
  'monaco-tab-trapping-fixed': {
    fixturePath: 'real-world/monaco-tab-trapping/after.html',
    escapeNote: 'The same Monaco version with the setting that makes Tab move on: Tab and Shift+Tab leave the editor.',
  },
  'codemirror5-tab-trapping': {
    fixturePath: 'real-world/codemirror5-tab-trapping/before.html',
    escapeNote:
      'The real CodeMirror 5 with its default settings: inside the editor, Tab and Shift+Tab indent instead of moving on.',
  },
  'ace-tab-trapping': {
    fixturePath: 'real-world/ace-tab-trapping/before.html',
    escapeNote: 'The real Ace editor with its default settings: Tab indents rather than moving on.',
  },
  'ace-tab-trapping-fixed': {
    fixturePath: 'real-world/ace-tab-trapping/after.html',
    escapeNote: 'The same Ace version with its keyboard-accessibility setting on: Tab leaves the editor.',
  },
  'tingle-modal-focus-lost': {
    fixturePath: 'real-world/tingle-modal-focus-lost/before.html',
    escapeNote:
      'The real tingle.js popup: opening it leaves the keyboard behind it, and closing it drops the keyboard on the page itself, so the next Tab starts from the top.',
  },
  'tingle-modal-focus-lost-fixed': {
    fixturePath: 'real-world/tingle-modal-focus-lost/after.html',
    escapeNote:
      'The same tingle.js version with the keyboard moved into the popup and handed back to the button that opened it.',
  },
  'codemirror5-tab-trapping-fixed': {
    fixturePath: 'real-world/codemirror5-tab-trapping/after.html',
    escapeNote: 'The same CodeMirror version with Tab and Shift+Tab set to move on: both leave the editor.',
  },
};

export function PossessPanel({ taskId = 'cursed-checkout' }: { taskId?: TaskId }): ReactElement {
  const task = getTask(taskId);
  const possessed = POSSESSED[taskId];
  const fixtureUrl = `${import.meta.env.BASE_URL}fixtures/${possessed.fixturePath}`;
  const [isOpen, setIsOpen] = useState(false);
  const [path, setPath] = useState<PathState>(EMPTY_PATH);
  const summaryRef = useRef<HTMLElement>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);

  // Switching tasks swaps the embedded fixture and the copy, so the trail captured in the previous
  // shop must not survive it: a path or a "stuck in …" status from another page would be a lie.
  useEffect(() => {
    setPath(EMPTY_PATH);
    setArmed(false);
    armedRef.current = false;
  }, [taskId]);

  const record = useCallback((event: FocusEvent) => {
    const target = event.target as Element | null;
    // nodeType, not instanceof: the node belongs to the iframe's realm.
    if (target === null || target.nodeType !== 1) {
      return;
    }
    setPath((current) => addStop(current, snapshotOf(target)));
  }, []);

  const leave = useCallback((): void => {
    setIsOpen(false);
    setPath(EMPTY_PATH);
    // The summary is the element the visitor opened the demo with, and it stays mounted when the
    // panel collapses, so focus lands somewhere visible instead of the body.
    summaryRef.current?.focus();
  }, []);

  // The demo's way out is two plain Escape presses: unreserved in Chrome (Shift+Escape is the
  // browser's Task Manager shortcut on Windows/Linux, so a real visitor never delivers it), and it
  // needs no timer — the first press stays armed for as long as nothing else takes focus.
  const [armed, setArmed] = useState(false);
  const armedRef = useRef(false);

  const resetArmed = useCallback((): void => {
    armedRef.current = false;
    setArmed(false);
  }, []);

  /** Counts Escape presses in the capture phase, before the fixture's own handler swallows them.
   *  Holding the key does not count twice: autorepeat is ignored. */
  const escapePress = useCallback(
    (event: KeyboardEvent): void => {
      if (event.key !== 'Escape' || event.repeat) {
        return;
      }
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
        return;
      }
      if (!armedRef.current) {
        armedRef.current = true;
        setArmed(true);
        // The first press is left to the fixture: swallowing it is the bug on show.
        return;
      }
      event.preventDefault();
      event.stopImmediatePropagation();
      resetArmed();
      leave();
    },
    [leave, resetArmed],
  );

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    const frame = frameRef.current;
    if (frame === null) {
      return;
    }

    let watched: Document | null = null;
    const attach = (): void => {
      watched?.removeEventListener('focusin', record);
      watched?.removeEventListener('keydown', escapePress, true);
      try {
        watched = frame.contentDocument;
      } catch {
        watched = null; // cross-origin: there is nothing we may read
      }
      watched?.addEventListener('focusin', record);
      watched?.addEventListener('keydown', escapePress, true);
    };

    // Focus moving back out of the fixture disarms the first press: two presses must belong to the
    // same visit, not be split across a trip to another control.
    const onParentFocus = (): void => {
      resetArmed();
    };

    attach(); // the document may already exist when the iframe mounts
    frame.addEventListener('load', attach);
    document.addEventListener('keydown', escapePress, true);
    document.addEventListener('focusin', onParentFocus);
    return () => {
      frame.removeEventListener('load', attach);
      watched?.removeEventListener('focusin', record);
      watched?.removeEventListener('keydown', escapePress, true);
      document.removeEventListener('keydown', escapePress, true);
      document.removeEventListener('focusin', onParentFocus);
    };
  }, [isOpen, record, escapePress, resetArmed]);

  const toggled = (event: SyntheticEvent<HTMLDetailsElement>): void => {
    const open = event.currentTarget.open;
    setIsOpen(open);
    resetArmed();
    if (open) {
      setPath(EMPTY_PATH);
    }
  };

  return (
    <section className="possess" data-testid="possess-panel" aria-labelledby="possess-heading">
      <h2 id="possess-heading">Try it with your keyboard</h2>
      <p className="possess__note">
        {taskId === 'cursed-checkout' ? (
          <>
            Try the test shop yourself with <kbd>Tab</kbd>, <kbd>Enter</kbd>, <kbd>Space</kbd> and <kbd>Escape</kbd>,
            and watch your own path. The shop traps the keyboard on purpose: to leave, press Escape twice.
          </>
        ) : (
          <>
            Try {task.label} yourself with <kbd>Tab</kbd>, <kbd>Enter</kbd>, <kbd>Space</kbd> and <kbd>Escape</kbd>, and
            watch your own path. To leave the demo, press Escape twice.
          </>
        )}
      </p>
      <p className="possess__escape">{possessed.escapeNote}</p>

      <details className="possess__details" open={isOpen} onToggle={toggled}>
        <summary ref={summaryRef}>Try it with your keyboard</summary>

        <div className="possess__body">
          {/* Before the iframe on purpose: Shift+Tab from inside the page lands here. */}
          <button type="button" className="possess__leave" onClick={leave}>
            Leave the demo
          </button>

          {armed ? (
            <p className="possess__armed" role="status" data-testid="possess-armed">
              Press Escape once more to leave the demo.
            </p>
          ) : null}

          {isOpen ? (
            <iframe
              ref={frameRef}
              className="possess__frame"
              data-testid="possess-frame"
              title={`${task.label} — press Tab to walk it with your own keyboard`}
              src={fixtureUrl}
            />
          ) : null}

          <p className="possess__stuck" role="status" data-testid="possess-status">
            {path.stuckDialog === null ? '' : `You're stuck in ${path.stuckDialog}: no key gets you out.`}
          </p>

          <ol className="possess__list" aria-live="polite" data-testid="possess-path">
            {path.stops.map((stop, index) => (
              <li key={index}>
                Your step {index + 1}: the keyboard on {describeStop(stop)}
              </li>
            ))}
          </ol>

          <MiniPath path={path} />
        </div>
      </details>
    </section>
  );
}

/** The last few stops as a corridor of tiles: a wisp on the current one, dialogs as rooms. */
function MiniPath({ path }: { path: PathState }): ReactElement | null {
  if (path.stops.length === 0) {
    return null;
  }
  const recent = path.stops.slice(-12);
  const current = recent[recent.length - 1];

  return (
    <div className="possess__mini-wrap">
      <p className="possess__mini-caption">
        Current room: <strong>{current?.inDialog ?? 'the shop floor'}</strong>
      </p>
      {/* Decorative duplicate of the ordered list above. */}
      <div className="possess__mini" aria-hidden="true" data-testid="possess-mini">
        {recent.map((stop, index) => {
          const classes = ['possess__tile'];
          if (stop.inDialog !== null) {
            classes.push('possess__tile--dialog');
          }
          if (index === recent.length - 1) {
            classes.push('possess__tile--current');
          }
          return (
            <span key={index} className={classes.join(' ')} title={describeStop(stop)}>
              {stop.role.slice(0, 4)}
            </span>
          );
        })}
      </div>
    </div>
  );
}
