# TabQuest — Kiro brief

**How to use this file:** paste it into Kiro IDE as the input for steering files and specs (see
[§8](#8-what-kiro-owns-and-how-it-plugs-in)). It is assembled from `.orchestra/KICKOFF_PROMPT.md`, which is the
orchestrator's master plan. Facts here are copied from that file and from
[`packages/core/src/types.ts`](../packages/core/src/types.ts) — do not treat prose as a contract when a type exists.

TabQuest is a Kiroween 2026 (Devpost, **Costume Contest**) entry. **Kiro is a real, critical-path builder**:
the `kiro` lane owns `.kiro/**` (steering, specs, hooks, agents) and `packages/core/src/**` except `types.ts`, plus
the `cursed-checkout-trap-fix` bugfix spec and the Playwright-MCP exploration evidence. Every other agent implements
against Kiro's specs and Kiro's core.

---

## 1. The product

**One-liner:** TabQuest turns keyboard-only navigation into a visible haunted maze and finds exactly where a real task
gets stuck.

**Problem:** axe, Lighthouse and Pa11y check markup, not journeys. No automated axe rule reliably detects keyboard
traps; telling a trap apart from intentional modal containment needs behavioral judgment. So a checkout can pass a
static scan while a keyboard user can't close a promo modal and can't buy anything.

**Flow:** **Define task** (completion predicate) → **Explore** (real Playwright keystrokes: Tab, Shift+Tab, Enter,
Space, Escape) → **Map the maze** (trap / blocked / intentional-loop / completed / focus-lost) → **Replay + fix** (the
task completes without a mouse, and an exported Playwright regression test proves it).

**Differentiators to make visible in the UI and README:**

1. task-completion predicate instead of per-rule checks;
2. bounded exploration across DOM state changes (modals opening and closing);
3. a classifier that separates traps from intentional modal loops;
4. every finding exports as a deterministic Playwright test;
5. a nonvisual trace, so the audit is usable by the people it protects.

### 1.1 Demo (the whole build serves this ~2:45 video)

1. A green static-scan result on Cursed Checkout: "passes automated scan".
2. A human tabs into the "Join the Coven" promo modal. Escape does nothing. They're stuck.
3. In TabQuest: pick the task "Reach *Order placed*" → **Summon** → the wisp moves room to room with real recorded
   keystrokes → a blood-red room: **"Haunted: no keyboard exit"**. Alongside it, the trace list reads "Step 9: Escape →
   focus stays on 'Email' textbox in dialog 'Join the Coven'".
4. Haunted Settings: a purple **warded circle**, "a focus loop isn't a trap if you can leave". Zero traps.
5. The Kiro bugfix spec → Kiro patches → a Kiro hook auto-replays → red to green → the checkout completes
   keyboard-only, and the exported test passes.
6. A montage of the Kiro artifacts. Close with the URL and repo.

---

## 2. Scope guardrails (product requirements — put these in every spec)

1. A bounded keyboard audit, **not** WCAG certification. The UI banner and README say so.
2. An intentional modal focus loop is **never** labeled a trap if Escape or a keyboard-operable close control exits it.
3. Every visual has a nonvisual equivalent, and TabQuest's own UI must pass TabQuest's own audit.
4. The hosted demo **replays traces recorded by real Playwright in CI**. Never fake live exploration in-browser
   (synthetic KeyboardEvents are untrusted and don't move focus). Live exploration is local via the CLI.
5. Out of scope: arbitrary-URL scanning from the hosted site (local CLI only), screen-reader semantics, multiple
   browsers, iframes in targets, and WCAG 2.4.11 (stretch goal only).

---

## 3. Frozen contracts — `packages/core/src/types.ts`

This block is the file, verbatim (the only `ts` fence in this document). **Do not edit `types.ts`.** A change needs
both humans' OK, a Decision entry in `GOAL.md`, a matching Kiro `design.md` update, and a refreshed
`.orchestra/contracts.sha` via `pnpm check:contracts`.

```ts
// FROZEN CONTRACTS (G-04). Changing this file needs both humans' OK, a Decision entry in GOAL.md,
// a matching Kiro design.md update, and a refreshed .orchestra/contracts.sha (`pnpm check:contracts`).

export type Key = 'Tab' | 'Shift+Tab' | 'Enter' | 'Space' | 'Escape';

export interface FocusSnapshot {
  selector: string;
  role: string | null;
  name: string;
  tag: string;
  /** Accessible name of the enclosing open <dialog> / [role=dialog][aria-modal=true]. */
  inDialog: string | null;
  rect: { x: number; y: number; w: number; h: number } | null;
  visibleFocus: boolean;
  isBody: boolean;
}

export interface DomSignature {
  url: string;
  openDialogs: string[];
  expanded: string[];
  focusableHash: string;
}

/** hash(DomSignature) */
export type MacroId = string;
/** `${MacroId}#${focusIndex}` */
export type NodeId = string;

export interface Edge {
  from: NodeId;
  key: Key;
  to: NodeId;
}

/** Defaults 40 / 80 / 25 / 90000. */
export interface ExploreBounds {
  maxMacroStates: number;
  maxTabRing: number;
  maxDepth: number;
  timeoutMs: number;
}

export type Predicate =
  | { type: 'textVisible'; text: string }
  | { type: 'urlMatches'; pattern: string }
  | { type: 'focused'; role: string; name: string }
  | { type: 'all'; of: Predicate[] }
  | { type: 'any'; of: Predicate[] };

export interface TaskSpec {
  id: string;
  title: string;
  startUrl: string;
  goal: Predicate;
  keys: Key[];
  bounds: ExploreBounds;
}

export type FindingKind = 'trap' | 'blocked' | 'intentional-loop' | 'completed' | 'focus-lost';

export interface Finding {
  kind: FindingKind;
  nodes: NodeId[];
  container: string | null;
  replay: Key[];
  explanation: string;
}

export interface Trace {
  schema: 'tabquest.trace/v1';
  task: TaskSpec;
  recordedAt: string;
  engine: 'playwright';
  browser: string;
  nodes: Record<NodeId, { macro: MacroId; focus: FocusSnapshot }>;
  macros: Record<MacroId, DomSignature>;
  edges: Edge[];
  steps: { i: number; key: Key; node: NodeId; t: number }[];
  findings: Finding[];
  stats: { macroStates: number; nodes: number; presses: number; ms: number; truncated: boolean };
}

// Core API (Kiro implements; stub.ts provides placeholders until then)
export interface CoreApi {
  stateHash(sig: DomSignature): MacroId;
  buildGraph(nodes: Trace['nodes'], edges: Edge[]): Graph;
  scc(g: Graph): NodeId[][];
  classify(
    g: Graph,
    start: NodeId,
    goalNodes: Set<NodeId>,
    nodes: Trace['nodes'],
    truncated: boolean,
  ): Finding[];
  evaluate(p: Predicate, ctx: PredicateContext): boolean;
  shortestReplay(g: Graph, from: NodeId, to: NodeId): Key[] | null;
}

export interface Graph {
  out: Map<NodeId, Edge[]>;
  nodes: Set<NodeId>;
}

export interface PredicateContext {
  url: string;
  visibleText: string;
  focus: FocusSnapshot;
}

export const DEFAULT_BOUNDS: ExploreBounds = {
  maxMacroStates: 40,
  maxTabRing: 80,
  maxDepth: 25,
  timeoutMs: 90000,
};
```

`packages/core/schema/trace.v1.json` is the JSON Schema for `Trace`; CI validates every trace against it. The sample
trace is `traces/sample/cursed.sample.trace.json` (schema-valid, hand-written so UI work could start before the
explorer existed).

---

## 4. Algorithms (§5.2)

- **Recorder (wp2):** `page.addInitScript` installs a capturing `focusin` listener that pushes to `window.__tq`. After
  each `page.keyboard.press(k)` (Space = `' '`, Shift+Tab = `'Shift+Tab'`), stabilize with 2×`requestAnimationFrame`
  via `page.evaluate`, with **no fixed sleeps**. Then snapshot `document.activeElement`: a stable selector
  (id > data-testid > role+name > nth-of-type path); role/name from aria attributes, `computedRole` or the element's
  text; `inDialog` from the closest open `dialog`/`[aria-modal=true]` and its accessible name; `visibleFocus` =
  `:focus-visible` matches AND computed outline or box-shadow is non-zero; `isBody`.
- **DomSignature:** URL path, open dialog names, `[aria-expanded=true]` names, and a hash of the ordered list of
  focusable selectors.
- **Explorer (hades-codex, G-20), two levels:**
  1. For each macro state M, walk the Tab ring from the current focus until a node repeats or `maxTabRing` is hit (no
     reset needed). Record the edges. Check the Shift+Tab ring is the reverse; record mismatches in the finding
     explanation.
  2. For each ring position f × {Enter, Space, Escape}: open a fresh `BrowserContext`, replay the shortest prefix to
     (M,f) deterministically, press the key, and compute M'. BFS over unseen macros within
     `maxMacroStates`/`maxDepth`/`timeoutMs`. Set `stats.truncated` when a bound hits.

  Evaluate the predicate at every node. Write a schema-valid Trace.
- **Classifier (Kiro core):** Tarjan SCCs over **Tab/Shift+Tab edges only** — a focus loop is a Tab ring. Judge exits
  using edges of **all** keys. If SCCs used all keys, Enter into a dialog plus Escape back to its opener would merge the
  modal and the opener into one component and AT2 would lose the very loop it must identify. For each reachable SCC C
  with a non-empty Tab ring where the goal is unsatisfied:
  - The **top-level Tab ring** is the ring the first `Tab` from `start` lands in (`start` is often `<body>`). Node IDs
    embed their macro ID, so a dialog ring in another macro can never be a literal subset of the page-wide node set:
    compare ring to ring. C is only a `trap` candidate if its ring is not the top-level ring and no path from C reaches
    that ring or the goal.
  - `trap`: no edge of any key leaves C, C's ring is not the top-level ring, no path from C reaches the top-level ring
    or the goal, the trace is **not truncated**, and no observed qualifying exit exists. A truncated trace is never a
    trap verdict (incomplete exit evidence, #4); an observed qualifying exit always beats a trap verdict.
  - `intentional-loop`: C's nodes share `inDialog` AND some edge leaves C via Escape, or via Enter/Space on a button or
    link. `<body>` vertices do not vote on `inDialog` — a native `<dialog>` can Tab through `<body>` while still open
    (#15). **Never reported as a trap.** An Escape observed landing in a dead-end macro still counts as an exit (#4).
  - `blocked`: the goal is never satisfied, the graph is not truncated, and the report gives the nearest node and the
    reason (e.g. target not focusable).
  - `completed`: some node satisfies the goal, with `replay` = BFS shortest key path.
  - `focus-lost`: a warning when focus lands on `<body>` after a state change.
  - `explanation` is plain language and drives the nonvisual trace.
- **Codegen (wp5):** emits a `@playwright/test` file that asserts the **desired** behaviour, not the bug: for a trap
  finding it replays the finding's keys and then asserts that Escape (or a keyboard-operable close control) does leave
  the dialog and restore focus to the opener; for `completed` it asserts the goal predicate. So the generated spec
  **fails on `/cursed-checkout/` and passes on `?fixed=1`** — that red-to-green is the deliverable (AT5). Reproducing a
  finding — replaying its `replay` keys and observing the same focus positions — is the separate `tabquest replay`
  operation, not the regression test.
- **CLI (wp5):** `tabquest explore <task.json> --base <url> [--out trace.json] [--headed]`, `tabquest replay
  <trace|dir> [--fail-on-diff]`, `tabquest codegen <trace.json> --out tests/`. `--base` is required because
  `TaskSpec.startUrl` is a path: resolve it **under** the base path, e.g.
  `new URL(startUrl.replace(/^\//, ''), base.endsWith('/') ? base : base + '/')`, which keeps any query string
  (`?fixed=1`). Never `new URL('/cursed-checkout/', base)` — it drops a deployed base path such as
  `/Kiroween26/fixtures/`. Exit codes: 0 when there are no traps/blocked findings, 1 when there are, 2 on error,
  3 when the run was truncated without a verdict (reported as INCONCLUSIVE).

---

## 5. Fixtures (§5.3) — `apps/fixtures`

- **Cursed Checkout** `/cursed-checkout`: a cart with 2 items → a "Checkout" button opens the promo modal **"Join the
  Coven"** (email field + "Join" button). A custom keydown handler wraps Tab inside the modal, `Escape` is swallowed
  (`preventDefault`, no close), and the close "×" is a non-focusable `<div onclick>`. Second bug: on the details step,
  "Place order" is a `<div onclick>` (blocked path).
- **`?fixed=1`:** the close is a `<button aria-label="Close">`, Escape closes and restores focus to the opener, Place
  order is a `<button>`, and success shows "Order placed" at `/cursed-checkout/confirmation`.
- **Haunted Settings** `/haunted-settings`: a settings page with a correct native `<dialog>.showModal()` (focus
  contained, Escape closes, focus restored) → must classify `intentional-loop`.
- Both must pass axe on load (serious/critical = 0). That's the point: they pass static scans.
- Theme them as plausible spooky shops (a potion shop, a ghost-hunting gear store) using system fonts and CSS-drawn
  ornaments only.

---

## 6. Web UI (§5.4) — haunting AND exemplary a11y

- **Information architecture:** a header (logo "TabQuest", tagline "Find where keyboard users get lost — before they
  do", banner "Bounded keyboard audit — not a WCAG certification") → task picker (Cursed Checkout / Cursed Checkout
  (fixed) / Haunted Settings) → a two-pane main area: **Maze** (SVG) + **Trace** (ordered list) → a findings panel →
  an "Export test" button (downloads the codegen file bundled at build time) → a "How it works" section → footer links
  (repo, Kiro write-up, fixtures).
- **Maze visual language:** macro state = haunted room; Tab ring = a corridor of tiles; the current focus = a glowing
  will-o'-wisp; `trap` = a blood-red room with a "No keyboard exit" sigil; `intentional-loop` = a purple warded circle
  with an Esc door; `blocked` = a tombstone over the unreachable control; `completed` = a lantern-lit path to the exit;
  `focus-lost` = a fog patch. Every node has `<title>`. The SVG is `role="img"` with `aria-describedby` pointing to the
  trace.
- **Trace:** one `<li>` per step, "Step N: <Key> → focus on '<name>' <role> [in dialog '<x>']". The current step has
  `aria-current="step"`; the live region (`aria-live="polite"`) announces the step and any finding during replay.
  Findings are rendered as `<h3>` headings with explanations and "Jump to step" links.
- **Controls:** Summon/Pause (Space), Step back/forward (←/→), Speed (0.5×/1×/2×), Show fix, Try it yourself (opens the
  fixture in a new tab), High-contrast toggle. All are native buttons or selects with visible focus.
- **A11y bar:** contrast ≥4.5:1 (≥3:1 for large text and UI components) in both themes; `prefers-reduced-motion` turns
  the wisp into a static highlight; no color-only meaning (icons + text); logical tab order; a skip link; the page is
  fully usable keyboard-only.
- **Dogfood (wp11):** CI runs `tabquest explore` on the built web app with a task "reach Export test and activate it"
  and requires zero trap/blocked findings.
- **Deploy (wp8):** a Vite static build; fixtures copied under `/fixtures/`; golden traces bundled from
  `traces/golden/`. GitHub Pages via Actions (or Vercel), with the base path configured. The URL goes into the README
  and GOAL.

---

## 7. Acceptance tests AT1–AT9 (`pnpm verify` runs all; `verify:pN` runs the phase subset)

- **AT1** Cursed Checkout → exactly one `trap`, container "Join the Coven"; a replay of ≤15 keys reproduces it in a
  fresh context; ≤90 s; not truncated. (Also one `blocked` on Place order, if reached via a path around the modal;
  document whichever the explorer finds.)
- **AT2** Haunted Settings → `intentional-loop`, **zero** `trap`.
- **AT3** Cursed `?fixed=1` → `completed` with keyboard-only replay; zero `trap`/`blocked`.
- **AT4** Determinism: 5 runs produce identical node sets, edge sets and findings.
- **AT5** The codegen spec fails on cursed and passes on fixed.
- **AT6** UI: a keyboard-only Playwright script exercises every control; axe serious/critical = 0 in both themes; the
  dogfood run finds no trap/blocked; reduced motion is respected; the aria-live region updates.
- **AT7** The static deploy loads golden traces with no backend; fixtures are reachable at `/fixtures/...` on the live
  URL.
- **AT8** Kiro-authored PBT (fast-check, ≥200 runs each): stateHash is deterministic; SCC matches brute-force
  reachability on random graphs; an escapable modal loop is never classified `trap`; every reported trap's replay
  reproduces it on synthetic graphs; bounds are respected.
- **AT9** Compliance: GitHub detects the MIT licence; `git check-ignore -q .kiro` exits 1; a fresh clone passes
  `pnpm i --frozen-lockfile && pnpm build && pnpm verify`; the README has run + judge instructions; KIRO_LOG rows match
  the commit trailers.

---

## 8. What Kiro owns and how it plugs in

### 8.1 Steering files (K1)

Generate steering in Kiro, then edit it into exactly these files:

| File | Inclusion | Must cover |
|---|---|---|
| `.kiro/steering/product.md` | always | the product, problem, flow, differentiators, guardrails |
| `.kiro/steering/tech.md` | always | pnpm + TypeScript strict, Node 22, Vite, Vitest, Playwright, React 19 + SVG, fast-check; no `any` |
| `.kiro/steering/structure.md` | always | the repo layout, the ownership map (§8.5), the frozen contracts (§3) |
| `.kiro/steering/a11y-ui.md` | fileMatch `apps/web/**` | keyboard operability, the a11y bar, nonvisual equivalents, reduced motion |
| `.kiro/steering/explorer-determinism.md` | fileMatch `packages/explorer/**` | real keystrokes only, 2×rAF stabilisation, no fixed sleeps, deterministic traces |

### 8.2 Specs

Requirements-first specs with **EARS** acceptance criteria that include the guardrails (§2), and a `design.md` that
lists correctness properties for property-based tests:

- `focus-graph-core` — `stateHash`, graph build, Tarjan SCC, `classify`, `evaluate`, `shortestReplay` against
  `CoreApi`.
- `keyboard-explorer` — recorder snapshots, the two-level bounded explorer, DomSignature, trace writing.
- `haunted-ui` — the maze, the nonvisual trace, the controls, the a11y bar.

Later, in P3: the bugfix spec `cursed-checkout-trap-fix` (Kiro patches the `?fixed=1` path in `apps/fixtures` and the
hook-triggered replay goes red → green for the video).

When `tasks.md` lands, the Kiro task IDs get mapped into `GOAL.md` items (e.g. `G-20 (kiro: keyboard-explorer#3)`).
Workers then cite both IDs.

### 8.3 Core plug-in — implement `CoreApi` in `packages/core/src/**`

- Suggested files: `stateHash.ts`, `graph.ts`, `scc.ts`, `classify.ts`, `predicate.ts`, `replayPlan.ts`, exporting one
  `CoreApi` object from `packages/core/src/**`.
- **Do not touch `index.ts` or `stub.ts`.** They belong to `hades-claude-orch`; the orchestrator switches `index.ts`
  from `stubCore` to your object and deletes `stub.ts` in **G-16**, once your PBT is green. If you would rather do the
  switch yourself, say so on the PR first.
- The seven scenarios in `packages/core/src/stub.test.ts` must keep passing:
  1. a dialog with no exit is a `trap` (container "Join the Coven", replay `Tab`, `Enter`);
  2. an escapable dialog loop is `intentional-loop`, never `trap`;
  3. a truncated graph never asserts a `trap` (#4);
  4. an observed Escape to a dead-end macro is `intentional-loop`, not `trap` (#4);
  5. a native dialog ring that Tabs through `<body>` stays `intentional-loop` (#15);
  6. `completed` with the shortest replay;
  7. `stateHash` is deterministic and `evaluate` handles `all` + `textVisible` + `urlMatches`.

  Read the reasoning behind scenarios 3–5 in GitHub issues **#4** and **#15** before implementing `classify`; the
  properties they encode (truncation is never a trap; a real observed exit is an intentional loop; `<body>` inside a
  native dialog ring is not a trap) belong in `design.md` as correctness properties.
- Property-based tests with fast-check at **≥200 runs** per property, covering the AT8 list in §7.
- `packages/core/src/types.ts` is frozen (§3) — `CoreApi` is the only integration point.

### 8.4 Decisions already made (from `GOAL.md` → Decisions)

- `TaskSpec.startUrl` is a **path** (e.g. `/cursed-checkout/`, or `/cursed-checkout/?fixed=1`) resolved against a base
  URL the CLI takes (`tabquest explore <task.json> --base <url>`, §4), so one task file works locally, in CI and on
  Pages. Join it under the base path as shown in §4; a deployed base such as `https://host/Kiroween26/fixtures/` must
  end up at `…/fixtures/cursed-checkout/` with the query intact, never at the host root.
- `Trace.steps[].i` is **1-based** (the UI shows "Step i").
- `DEFAULT_BOUNDS` = `maxMacroStates` 40 / `maxTabRing` 80 / `maxDepth` 25 / `timeoutMs` 90000, exported from
  `types.ts`.
- The sample trace is `traces/sample/cursed.sample.trace.json`.
- TypeScript is pinned ~6.0 (7.0 has no JS API; typescript-eslint needs <6.1).

### 8.5 Ownership map (who may write where)

| Path | Owner |
|---|---|
| `LICENSE`, `README.md`, `GOAL.md`, `package.json`, `pnpm-workspace.yaml`, `tsconfig.base.json`, `eslint.config.js`, `.prettierrc`, `.prettierignore` | `hades-claude-orch` |
| `.kiro/{steering,specs,hooks,agents}/` | claimed owner of the G-item (any agent; see AGENTS.md Decision) |
| `.kiro/settings/mcp.json`, `.opencode/opencode.jsonc` | `hades-claude-orch` |
| `.orchestra/{SKILL_NOTES.md,STATE.md}` (committed; rest gitignored) | `hades-claude-orch` |
| `packages/core/src/types.ts` | `hades-claude-orch` — **FROZEN** |
| `packages/core/src/stub.ts` | `hades-claude-orch` — placeholder until Kiro core lands |
| `packages/core/src/**` (stateHash, graph, scc, classify, predicate, replayPlan) + PBT | **kiro lane** |
| `packages/core/schema/trace.v1.json` | `hades-claude-orch` |
| `packages/explorer/src/recorder/**` | `wp2-recorder` |
| `packages/explorer/src/{explore,reset,writeTrace}.ts` | `hades-codex` (G-20) |
| `packages/explorer/src/codegen/**` | `wp5-cli` |
| `packages/cli/**` | `wp5-cli` |
| `apps/fixtures/**` | `wp1-fixtures` (the Kiro bugfix spec later edits the `?fixed=1` path) |
| `apps/web/src/{app,trace,controls}/**` | `wp6-ui-shell` |
| `apps/web/src/maze/**` | `wp7-maze` |
| `apps/web/src/theme/**` | `wp6-ui-shell` in P1, `wp10-polish` from P3 |
| `traces/golden/*.trace.json` | generated by CI only |
| `tasks/*.task.json` | `hades-claude-orch` |
| `.github/**`, deploy config | `wp8-ci` |
| `docs/KIRO_BRIEF.md`, `CONTRIBUTING.md` | `hades-claude-orch` (P0 draft by `hades-ds-wp0-docs`) |
| `docs/KIRO_LOG.md`, `docs/KIRO_WRITEUP.md`, `docs/kiro-evidence/` | teammate — `KIRO_LOG.md` header drafted by `hades-ds-wp0-docs`; orchestrator fact-checks |
| `docs/{DEVPOST,VIDEO_SCRIPT,BLOG_DRAFT}.md` | `wp9-docs` drafts, orchestrator edits |

Git rules — branch names, the `hades-codex` review gate, commit trailers and the frozen-contract rule — are in
[`CONTRIBUTING.md`](../CONTRIBUTING.md). Coordination is in the repo: `GOAL.md` status, one Issue per `G-XX`, PR
comments. Log every Kiro action in [`KIRO_LOG.md`](KIRO_LOG.md) with `time · surface · what · artifact · commit`.
