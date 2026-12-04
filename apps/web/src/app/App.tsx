import { useEffect, useMemo, useRef, useState } from 'react';
import { DotReveal } from './DotReveal';
import { ExportTest } from './ExportTest';
import { Findings } from './Findings';
import { HowItWorks } from './HowItWorks';
import { CaseStory } from './CaseStory';
import { JudgeHeadline } from './JudgeHeadline';
import { JudgesTour } from './JudgesTour';
import { MazeSlot } from './MazeSlot';
import { PossessPanel } from '../possess';
import { PagePane } from './PagePane';
import pageRects from './pageRects.generated.json';
import { ReplayControls } from '../controls/ReplayControls';
import { useGlobalReplayKeys } from '../controls/useGlobalReplayKeys';
import { useHighContrast } from '../controls/useHighContrast';
import { useReplay } from '../controls/useReplay';
import { invisibleFocusNodes } from '../trace/invisibleFocus';
import { recordedOutcome } from '../trace/judgeOutcome';
import { TASKS, getFixedTask, getTask, getTrace, isTaskId, type TaskId } from '../trace/loadTraces';
import { boundsLine, provenanceLine } from '../trace/provenance';
import { StepList } from '../trace/StepList';
import { stepAnnouncement } from '../trace/stepText';
import { tourFacts } from '../trace/tourFacts';
import { usePrefersReducedMotion } from '../trace/usePrefersReducedMotion';

const REPO_URL = 'https://github.com/Haadesx/Kiroween26';
const FIXTURES_URL = `${import.meta.env.BASE_URL}fixtures/`;

/**
 * Single page shell. State lives here and nowhere else: the selected task, the replay clock,
 * the theme, the live-region notice and the reduced-motion preference. Everything below it is
 * presentational.
 */
export function App() {
  const [taskId, setTaskId] = useState<TaskId>('cursed-checkout');
  const traceEntry = useMemo(() => getTrace(taskId), [taskId]);
  const trace = traceEntry?.trace ?? null;
  const replay = useReplay(trace);
  const reducedMotion = usePrefersReducedMotion();
  const [highContrast, toggleHighContrast] = useHighContrast();

  // The live region speaks either an action notice ("Showing the fixed trace") or the step the
  // replay is standing on. Any replay action clears the notice, so the next announcement is the
  // step again and a stale notice can never mask it.
  const [notice, setNotice] = useState('');
  const clearNotice = () => setNotice('');
  // Set by the one-time autoplay below, and by any replay action the visitor takes first: a judge
  // who already stepped or paused has chosen where the replay stands, so it must not start by itself.
  const autoplayed = useRef(false);
  const act = () => {
    clearNotice();
    autoplayed.current = true;
  };

  const controls = {
    ...replay,
    play: () => {
      act();
      replay.play();
    },
    toggle: () => {
      act();
      replay.toggle();
    },
    next: () => {
      act();
      replay.next();
    },
    prev: () => {
      act();
      replay.prev();
    },
    goToStep: (step: number) => {
      act();
      replay.goToStep(step);
    },
  };

  useGlobalReplayKeys({ toggle: controls.toggle, next: controls.next, prev: controls.prev });

  const task = getTask(taskId);
  const fixedTask = getFixedTask(taskId);
  const stepText = trace ? stepAnnouncement(trace, replay.cursor) : '';
  const announcement = notice || stepText;

  // The verdict strip above the controls, read from the two bundled recordings rather than written
  // by hand: the cursed trace decides "can't place an order" and the keys it takes to get stuck,
  // the fixed trace decides the green "Task completed in N keys".
  const cursedOutcome = useMemo(() => recordedOutcome(getTrace('cursed-checkout')?.trace ?? null), []);
  const fixedOutcome = useMemo(() => recordedOutcome(getTrace('cursed-checkout-fixed')?.trace ?? null), []);
  const showingFixed = taskId === 'cursed-checkout-fixed';

  // Play the cursed recording once, unprompted, so the first ten seconds show the wisp landing in
  // the red room. Motion is decoration here, not information, so reduced motion skips it and the
  // page simply loads on step 1. It waits for the dot-matrix reveal to hand over (DotReveal calls
  // back at once when it does not run), so the first press is never spent under the reveal. The
  // case story now sits above the maze, so it also waits until the maze is on screen: a judge who
  // reads the story first still arrives in time to watch the wisp walk into the trap.
  const [revealed, setRevealed] = useState(false);
  const mazeRef = useRef<HTMLElement>(null);
  const pageRef = useRef<HTMLElement>(null);
  // No IntersectionObserver (jsdom, very old browsers): behave as before and treat the maze as seen.
  const [mazeSeen, setMazeSeen] = useState(() => typeof IntersectionObserver === 'undefined');
  useEffect(() => {
    // The page pane sits above the maze at the top of the replay stage; either one on screen counts.
    const stage = [pageRef.current, mazeRef.current].filter((element) => element !== null);
    if (mazeSeen || stage.length === 0) return;
    // Seen once the maze's top edge is in the upper 60% of the viewport, not on a sliver at the
    // bottom. In pixels: a percentage rootMargin resolves against the root's width, not its height.
    // The margin is fixed when an observer is built, so a resize builds a new one.
    let observer: IntersectionObserver | undefined;
    const watch = () => {
      observer?.disconnect();
      observer = new IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting)) setMazeSeen(true);
        },
        { rootMargin: `0px 0px -${Math.round(window.innerHeight * 0.4)}px 0px` },
      );
      for (const element of stage) observer.observe(element);
    };
    watch();
    window.addEventListener('resize', watch);
    return () => {
      window.removeEventListener('resize', watch);
      observer?.disconnect();
    };
  }, [mazeSeen]);
  useEffect(() => {
    if (!revealed || !mazeSeen || autoplayed.current || reducedMotion) return;
    if (taskId !== 'cursed-checkout' || trace === null) return;
    autoplayed.current = true;
    controls.play();
  }, [revealed, mazeSeen, reducedMotion, taskId, trace, controls]);

  // With no trace for the current task every replay control is disabled, which leaves the task
  // select as the only way out — a dead end for a keyboard user with no arrow-key model (the
  // G-31 dogfood explorer classifies it as a trap, and the shape is wrong even though the select
  // can be operated). So that state always offers a real button back to a recorded task.
  const backTask =
    trace === null ? (TASKS.find((option) => option.id !== taskId && getTrace(option.id) !== null) ?? null) : null;

  // The task picker is the one control that survives every task change, so it is where focus goes
  // when a button's own activation removes it (or disables it).
  const taskSelectRef = useRef<HTMLSelectElement>(null);
  const focusTaskPicker = () => taskSelectRef.current?.focus();

  // Whether an automated accessibility check covers the page on show. The test shop (before and
  // after the fix) and the Haunted Settings page are in the gate; the published libraries are not.
  const automatedOn: 'checkout' | 'page' | null = taskId.startsWith('cursed-checkout')
    ? 'checkout'
    : taskId === 'haunted-settings'
      ? 'page'
      : null;

  const showFix = () => {
    if (fixedTask === null) return;
    // The Show fix button becomes disabled on the next render (the fixed task has no twin), and a
    // focused control that turns disabled drops focus to <body>. Park focus on the picker first.
    focusTaskPicker();
    setNotice(`Showing the fixed version: ${fixedTask.label}.`);
    setTaskId(fixedTask.id);
  };

  const goBackToRecordedTask = () => {
    if (backTask === null) return;
    // This button unmounts as soon as the task changes, so focus must already be somewhere stable.
    focusTaskPicker();
    setNotice(`Showing ${backTask.label}.`);
    setTaskId(backTask.id);
  };

  return (
    <>
      <DotReveal reducedMotion={reducedMotion} onDone={() => setRevealed(true)} />
      <a className="skip-link" href="#main">
        Skip to main content
      </a>

      <header className="site-header">
        <h1 className="logo">TabQuest</h1>
        <p className="tagline">Find where keyboard users get lost — before they do</p>
        <p className="banner">A keyboard test, not a full accessibility (WCAG) certification</p>
        {/* A reading preference, not a replay control: it stays reachable whatever task is
            selected, including tasks whose trace is not bundled yet. */}
        <p className="prefs">
          <button type="button" aria-pressed={highContrast} onClick={toggleHighContrast}>
            High contrast
          </button>
        </p>
      </header>

      <main id="main" tabIndex={-1}>
        {/* The verdict is the first thing on the page: it is the sentence the video opens on. */}
        <JudgeHeadline
          cursed={cursedOutcome}
          fixed={fixedOutcome}
          showingFixed={showingFixed}
          automatedOn={automatedOn}
        />
        {/* The verdict is the hook; the case explains it, problem first, before the live tool. */}
        <CaseStory
          repoUrl={REPO_URL}
          onReplay={(id) => {
            focusTaskPicker();
            setNotice(`Showing ${getTask(id).label}.`);
            setTaskId(id);
          }}
        />

        {/* Deliberately not a labelled region: an aria-labelledby containing "Task" collides
            with the select's own label for getByLabel-style queries. */}
        <section className="task-picker">
          <h2>Task</h2>
          <h3 data-testid="task-title">{task.label}</h3>
          <label htmlFor="task-select">Task</label>
          <select
            id="task-select"
            ref={taskSelectRef}
            value={taskId}
            onChange={(event) => {
              // A native select hands back a string; the trace lookup needs the narrowed id.
              const value = event.target.value;
              if (isTaskId(value)) {
                clearNotice();
                setTaskId(value);
              }
            }}
          >
            {[
              { label: 'Our haunted test pages', options: TASKS.filter((option) => !option.realWorld) },
              { label: 'Real libraries, as published', options: TASKS.filter((option) => option.realWorld) },
            ].map((group) => (
              <optgroup key={group.label} label={group.label}>
                {group.options.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
          <p className="hint">{task.blurb}</p>
          <p className="hint" data-testid="any-page">
            These are examples. TabQuest works on any web page: give it an address and a goal. Teams can run it from the
            command line, or on every change through <a href={`${REPO_URL}/blob/main/docs/ACTION.md`}>GitHub</a>.
          </p>
          {taskId.endsWith('-fixed') ? (
            <p className="fix-panel" data-testid="fix-panel">
              Showing the fixed version: the same task after the fix, from a new recording.
            </p>
          ) : null}
        </section>

        <section className="replay" aria-labelledby="replay-heading">
          <h2 id="replay-heading">Replay</h2>
          <ReplayControls
            trace={trace}
            replay={controls}
            fixedTask={fixedTask}
            onShowFix={showFix}
            fixtureHref={`${FIXTURES_URL}${task.fixturePath}`}
            fixtureLabel={task.label}
          />
          <p className="visually-hidden" role="status" aria-live="polite" data-testid="live-region">
            {announcement}
          </p>
          {backTask === null ? null : (
            <p>
              <button type="button" onClick={goBackToRecordedTask} data-testid="back-to-recorded-task">
                Back to {backTask.label}
              </button>
            </p>
          )}
        </section>

        <div className="panes">
          {/* The real page first, the maze as its map: the ring and the wisp follow the same step. */}
          <PagePane
            trace={trace}
            step={replay.cursor}
            src={`${import.meta.env.BASE_URL}pages/${taskId}.jpg`}
            label={task.label}
            reducedMotion={reducedMotion}
            shotRects={
              (pageRects as Record<string, Record<string, { x: number; y: number; w: number; h: number }>>)[taskId]
            }
            sectionRef={pageRef}
          />
          <section className="maze-pane" aria-labelledby="maze-heading" ref={mazeRef}>
            <h2 id="maze-heading">Maze</h2>
            {traceEntry ? (
              <>
                <MazeSlot trace={traceEntry.trace} step={replay.cursor} reducedMotion={reducedMotion} />
                <p className="hint" data-testid="provenance">
                  {provenanceLine(traceEntry)}
                </p>
                <p className="hint" data-testid="bounds">
                  {boundsLine(traceEntry.trace)}
                </p>
              </>
            ) : (
              <p className="hint">No map for this task yet.</p>
            )}
          </section>

          <section className="trace-pane" aria-labelledby="trace-heading">
            <h2 id="trace-heading">Steps</h2>
            {trace ? (
              <>
                <p className="trace-meta">
                  {trace.steps.length} {trace.steps.length === 1 ? 'step' : 'steps'} · {Object.keys(trace.nodes).length}{' '}
                  {Object.keys(trace.nodes).length === 1 ? 'place' : 'places'} reached ·{' '}
                  {(() => {
                    // A completed task and a popup with a working exit are results, not problems; a control
                    // with no outline is one (Findings lists it), so it counts.
                    const problems =
                      trace.findings.filter((f) => f.kind !== 'completed' && f.kind !== 'intentional-loop').length +
                      invisibleFocusNodes(trace).length;
                    return problems === 0
                      ? 'no problems found'
                      : `${problems} ${problems === 1 ? 'problem' : 'problems'} found`;
                  })()}
                </p>
                <StepList trace={trace} currentStep={replay.cursor} />
              </>
            ) : (
              <p className="hint">No recording for this task yet.</p>
            )}
          </section>
        </div>

        <JudgesTour
          repoUrl={REPO_URL}
          fixturesUrl={FIXTURES_URL}
          fixedTraceBundled={getTrace('cursed-checkout-fixed') !== null}
          trap={tourFacts(getTrace('cursed-checkout')?.trace ?? null)}
        />

        <Findings trace={trace} onJumpToStep={controls.goToStep} />

        <PossessPanel taskId={taskId} />

        <ExportTest taskId={taskId} hasTrace={trace !== null} source={traceEntry?.source ?? null} />

        <HowItWorks />
      </main>

      <footer>
        <ul className="footer-links">
          <li>
            <a href={REPO_URL}>Source on GitHub</a>
          </li>
          <li>
            <a href={`${REPO_URL}/blob/main/docs/KIRO_LOG.md`}>Kiro log</a>
          </li>
          <li>
            <a href={FIXTURES_URL}>Test pages</a>
          </li>
        </ul>
      </footer>
    </>
  );
}
