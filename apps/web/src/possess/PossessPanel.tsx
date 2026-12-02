/** "Possess the wisp": the visitor's own keyboard trail, live, inside the real fixture.
 *
 *  This is deliberately not an audit. TabQuest's findings come from a recorded trace; this panel
 *  shows what *your* keys do in this tab, right now, by listening for focusin inside a same-origin
 *  iframe. No synthetic key events are ever dispatched — the browser moves focus, we only watch.
 */

import { useCallback, useEffect, useRef, useState, type ReactElement, type SyntheticEvent } from 'react';

import { describeStop, snapshotOf } from './describe';
import { addStop, EMPTY_PATH, type PathState } from './pathReducer';
import './possess.css';

const FIXTURE_URL = `${import.meta.env.BASE_URL}fixtures/cursed-checkout/`;

export function PossessPanel(): ReactElement {
  const [isOpen, setIsOpen] = useState(false);
  const [path, setPath] = useState<PathState>(EMPTY_PATH);
  const summaryRef = useRef<HTMLElement>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);

  const record = useCallback((event: FocusEvent) => {
    const target = event.target as Element | null;
    // nodeType, not instanceof: the node belongs to the iframe's realm.
    if (target === null || target.nodeType !== 1) {
      return;
    }
    setPath((current) => addStop(current, snapshotOf(target)));
  }, []);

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
      try {
        watched = frame.contentDocument;
      } catch {
        watched = null; // cross-origin: there is nothing we may read
      }
      watched?.addEventListener('focusin', record);
    };

    attach(); // the document may already exist when the iframe mounts
    frame.addEventListener('load', attach);
    return () => {
      frame.removeEventListener('load', attach);
      watched?.removeEventListener('focusin', record);
    };
  }, [isOpen, record]);

  const leave = (): void => {
    setIsOpen(false);
    setPath(EMPTY_PATH);
    summaryRef.current?.focus();
  };

  const toggled = (event: SyntheticEvent<HTMLDetailsElement>): void => {
    const open = event.currentTarget.open;
    setIsOpen(open);
    if (open) {
      setPath(EMPTY_PATH);
    }
  };

  return (
    <section className="possess" data-testid="possess-panel" aria-labelledby="possess-heading">
      <h2 id="possess-heading">Possess the wisp</h2>
      <p className="possess__note">
        <strong>Your path, not an audit.</strong> The findings above come from a recorded trace. This is a
        live, same-origin copy of the Cursed Checkout: press Tab, Enter, Space and Escape yourself and
        watch your own trail. Nothing here is synthesised — the panel only listens for focus moving.
      </p>

      <details className="possess__details" open={isOpen} onToggle={toggled}>
        <summary ref={summaryRef}>Possess the wisp</summary>

        <div className="possess__body">
          {/* Before the iframe on purpose: Shift+Tab from inside the fixture lands here. */}
          <button type="button" className="possess__leave" onClick={leave}>
            Leave the fixture
          </button>

          {isOpen ? (
            <iframe
              ref={frameRef}
              className="possess__frame"
              data-testid="possess-frame"
              title="Cursed Checkout fixture — press Tab to walk it with your own keyboard"
              src={FIXTURE_URL}
            />
          ) : null}

          <p className="possess__stuck" role="status" data-testid="possess-status">
            {path.stuckDialog === null ? '' : `You're stuck in ${path.stuckDialog}: no keyboard exit`}
          </p>

          <ol className="possess__list" aria-live="polite" data-testid="possess-path">
            {path.stops.map((stop, index) => (
              <li key={index}>
                Your step {index + 1}: focus on {describeStop(stop)}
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
