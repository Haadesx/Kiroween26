# Requirements Document

## Introduction

`apps/web` is the demo a judge sees: a two-pane haunted maze and its text equivalent, driven by a
`Trace` recorded by real Playwright. It is also the proof of the product's third guardrail —
TabQuest's own interface must pass TabQuest's own audit. The app is static: it loads bundled traces
and never explores a page itself.

This spec covers `src/app`, `src/trace`, `src/controls`, `src/maze` and `src/theme`. The layout,
trace list and controls belong to `wp6-ui-shell` (G-12); the SVG maze belongs to `wp7-maze` (G-22);
the costume pass belongs to `wp10-polish` (G-30); the self-audit in CI belongs to `wp11-dogfood`
(G-31).

## Glossary

- **room** — one macro state (`MacroId`) drawn as a haunted chamber.
- **corridor** — a macro's Tab ring, drawn as a row of tiles.
- **wisp** — the current focus position, a glowing will-o'-the-wisp.
- **cursor** — the 1-based index into `trace.steps` currently on screen.

### Requirement 1 — Information architecture

**User Story:** As a judge, I want one screen that tells me what this is, lets me pick a fixture and
shows the result, so that I understand the product in ten seconds.

#### Acceptance Criteria

1. WHEN the page loads, THEN the system SHALL render a header with the name "TabQuest", the tagline
   "Find where keyboard users get lost — before they do", and the permanent banner "Bounded keyboard
   audit — not a WCAG certification".
2. WHEN the page loads, THEN the system SHALL offer a task picker listing Cursed Checkout, Cursed
   Checkout (fixed) and Haunted Settings.
3. WHEN a task is picked, THEN the system SHALL show a two-pane main area with the maze and the trace
   list, below it the findings panel, and an "Export test" button.
4. WHEN the page loads, THEN the system SHALL include a "How it works" section and footer links to
   the repository, the Kiro write-up and the fixtures.
5. WHEN a trace is selected, THEN the system SHALL render it without any network request beyond the
   static assets and bundled traces.

### Requirement 2 — The haunted maze

**User Story:** As a viewer, I want the focus path drawn as a maze, so that a trap is visible before
it is read.

#### Acceptance Criteria

1. WHEN a trace is shown, THEN the system SHALL draw one room per macro state, one corridor of tiles
   per Tab ring, and the wisp at the cursor's node.
2. WHEN a finding is visible, THEN the system SHALL draw it in the agreed language: `trap` a
   blood-red room with a "No keyboard exit" sigil, `intentional-loop` a purple warded circle with an
   Esc door, `blocked` a tombstone over the unreachable control, `completed` a lantern-lit path to the
   exit, `focus-lost` a fog patch.
3. WHEN the maze is drawn, THEN every node SHALL have a `<title>`, and the `<svg>` SHALL carry
   `role="img"` with `aria-describedby` pointing at the trace list, so the drawing always has a text
   twin.
4. WHEN a maze element represents a finding, THEN it SHALL pair its colour with a distinct sigil and
   a text label; colour SHALL NOT be the only signal.
5. WHEN the cursor moves, THEN the wisp SHALL move to the cursor's node and the current room and
   corridor SHALL be marked, without re-laying out the whole maze.

### Requirement 3 — The maze contract

**User Story:** As the UI shell owner, I want one narrow maze interface, so that the drawing can be
replaced without touching the page.

#### Acceptance Criteria

1. The system SHALL expose the maze as a component accepting exactly `{ trace, step, reducedMotion }`,
   where `step` is the 1-based cursor and `reducedMotion` is a boolean.
2. WHEN the shell renders the maze, THEN it SHALL do so through the `MazeSlot` wrapper, which is the
   only module allowed to import the maze component.
3. WHEN `reducedMotion` is true, THEN the maze SHALL render a static highlight instead of a
   travelling wisp, and SHALL NOT register a transition or animation.
4. WHEN the trace has one macro, or no findings, or a single step, THEN the maze SHALL still render a
   valid `<svg>` rather than an empty box.

### Requirement 4 — The nonvisual trace

**User Story:** As a screen-reader or keyboard-only user, I want the run as text, so that the audit is
usable by the people it protects.

#### Acceptance Criteria

1. WHEN a trace is shown, THEN the system SHALL render one `<li>` per step inside an ordered list,
   worded "Step N: <Key> → focus on '<name>' <role> [in dialog '<x>']" from `trace.steps[].i`.
2. WHEN the cursor is on a step, THEN exactly that `<li>` SHALL carry `aria-current="step"`.
3. WHEN a step's node is missing from the trace, THEN the system SHALL print the node ID instead of
   an empty name or `undefined`.
4. WHEN a finding visits several steps, THEN the list SHALL mark every visiting step, while the live
   region announces the finding once.
5. WHEN the trace is replayed, THEN the list SHALL scroll the current step into view without stealing
   focus from the user's control.

### Requirement 5 — Live announcements

**User Story:** As a screen-reader user, I want to hear the step and any finding as it plays, so that
I follow the same story as the maze.

#### Acceptance Criteria

1. WHEN the cursor changes, THEN one `aria-live="polite"` region SHALL announce the new step and any
   finding that this step enters for the first time.
2. WHEN the cursor stays on the same step, THEN the system SHALL NOT re-announce it.
3. WHEN a finding's explanation is announced, THEN the text SHALL be the trace's `explanation`, not a
   re-worded or shortened version.
4. WHEN nothing is playing and nothing moved, THEN the region SHALL stay silent.

### Requirement 6 — Findings panel

**User Story:** As the person fixing the site, I want each finding as a heading with its reason and a
jump link, so that I can go straight to the evidence.

#### Acceptance Criteria

1. WHEN findings exist, THEN each SHALL render as an `<h3>` heading naming the kind and container,
   followed by the trace's `explanation` as body text.
2. WHEN a finding is rendered, THEN the system SHALL offer a "Jump to step" link that moves the
   cursor to the first step visiting one of its nodes and pauses playback; WHEN no step visits any of
   its nodes (start-state findings such as `blocked`, which points at the initial focus position),
   THEN the link SHALL target step 1, so it never resolves to a missing anchor.
3. WHEN a finding's paragraph renders, THEN it SHALL be reachable by a link or heading navigation,
   not only by colour or position.
4. WHEN there are no findings, THEN the panel SHALL say so in a sentence, not render an empty region.

### Requirement 7 — Controls

**User Story:** As a keyboard-only viewer, I want to drive the replay without a mouse, so that the
demo proves its own claim.

#### Acceptance Criteria

1. WHEN the page is keyboard-only, THEN the system SHALL expose Summon/Pause (Space), Step back and
   Step forward (←/→), a speed select (0.5×/1×/2×), Show fix, Try it yourself, and a high-contrast
   toggle — each a native `<button>`, `<select>` or `<a>`.
2. WHEN a control is focused, THEN it SHALL show a visible focus indicator meeting 3:1 against both
   themes.
3. WHEN a shortcut is pressed, THEN the system SHALL ignore it while focus is in a text field or while
   a modifier key is held, and SHALL NOT hijack Space on a button the user focused.
4. WHEN the user cues a step (arrow, button or jump link), THEN playback SHALL pause so a manual
   stepper is never overtaken by the clock.
5. WHEN the speed select changes, THEN only the replay interval SHALL change; the current step SHALL
   not jump.
6. WHEN "Show fix" is activated, THEN the system SHALL show the fixed fixture's trace or the exported
   test, and "Try it yourself" SHALL open the fixture in a new tab with `rel="noreferrer"`.

### Requirement 8 — The accessibility bar

**User Story:** As the team, we want an interface that would pass our own audit, so that the demo is
credible.

#### Acceptance Criteria

1. WHEN the page renders in either theme, THEN text contrast SHALL be at least 4.5:1 and large text
   and UI boundaries at least 3:1.
2. WHEN the page is operated keyboard-only, THEN every control SHALL be reachable in logical order,
   a skip link SHALL jump to the main content, and no element SHALL carry a positive `tabIndex`.
3. WHEN axe-core runs on the page in both themes, THEN zero serious or critical violations SHALL be
   reported.
4. WHEN TabQuest explores the built page with the task "reach Export test and activate it", THEN zero
   `trap` and zero `blocked` findings SHALL be reported (dogfood).
5. WHEN `prefers-reduced-motion: reduce` is set, THEN the page SHALL honour it in CSS and JS, and the
   trace list and findings SHALL still update.
6. WHEN meaning is conveyed, THEN it SHALL be conveyed by text or shape as well as colour.

### Requirement 9 — Static deployment (guardrail 4)

**User Story:** As a judge on the live URL, I want the app to work without a backend, so that the demo
cannot break during judging.

#### Acceptance Criteria

1. WHEN the app is built, THEN it SHALL be a static bundle that loads bundled golden traces with no
   backend and no API keys.
2. WHEN the app replays a run, THEN it SHALL play back a trace recorded by real Playwright in CI, and
   SHALL NOT expose any in-browser exploration that fabricates one.
3. WHEN the app is deployed under a base path, THEN its asset URLs SHALL resolve correctly under that
   base.
4. WHEN a bundled trace is missing or invalid, THEN the app SHALL show a readable error state, not a
   blank page.

### Requirement 10 — Scope

**User Story:** As the team, we want the UI honest about limits, so that the entry does not overclaim.

#### Acceptance Criteria

1. The system SHALL describe its results as a bounded keyboard audit and SHALL NOT claim WCAG
   certification anywhere in the interface.
2. The system SHALL NOT offer arbitrary-URL scanning; the hosted app only replays bundled traces.
3. The system SHALL NOT present a passing result as proof that a site is accessible.
4. WHEN a trace is truncated, THEN the interface SHALL say the run hit its bounds, adjacent to the
   findings.

### Requirement 11 — Testing

**User Story:** As a reviewer, I want the UI's claims checked by tests, so that an accessibility
regression fails CI.

#### Acceptance Criteria

1. WHEN the Playwright suite runs, THEN a keyboard-only script SHALL exercise every control and
   assert focus, step changes and the live region text (AT6).
2. WHEN axe runs in the suite, THEN serious and critical violations SHALL be zero in both themes.
3. WHEN a generated trace is rendered, THEN every node SHALL have a `<title>`, the step list length
   SHALL equal `trace.steps.length`, and exactly one `aria-current="step"` SHALL exist.
4. WHEN the reduced-motion emulation is active, THEN no transition or animation SHALL be present on
   the wisp.
5. No test SHALL be skipped, and no test SHALL synchronise with a fixed sleep.
