# Design Document

## Overview

Tests only. Pure modules get fast-check properties over generated traces; components get Testing
Library tests in jsdom; interactive flows get Playwright tests on the built page. Every new test is
colocated (`src/**/X.property.test.ts(x)` or `X.test.ts(x)`) or lives in `apps/web/tests/*.pw.ts`.

## Generated traces

`src/trace/traceArbitrary.ts` (test-only, like `syntheticTrace.ts`, never imported by app code)
exports `traceArb`: a fast-check arbitrary that builds a `Trace` with

- 1-8 nodes spread over 1-3 macros (`m0#k`), each with optional rect, random
  `visibleFocus`/`isBody`, `inDialog` drawn from `{null, 'Coven'}`, and a name that may be empty or
  contain whitespace runs;
- 0-12 steps whose `node` is a recorded node or, with low weight, an unrecorded `ghost#9` (to model
  the missing-node fallback), dense 1-based `i`, keys from the five `Key`s;
- 0-3 Tab/Enter/Escape edges between recorded nodes;
- 0-3 findings of any kind over random subsets of nodes, `container` null or `'Coven'`, a non-empty
  unique explanation.

All properties pass the shared `RUNS` options from `traceArbitrary.ts` (`numRuns: 200`, pinned
`seed`); fast-check prints the seed, path and shrunk counter-example on failure.

## Determinism

Without a `seed`, fast-check seeds from `Date.now()`, so two CI runs of the same commit would check
different cases and a red run might not reproduce. `RUNS` therefore pins the seed: `FC_SEED` from
the environment when set (a 32-bit integer; anything else throws), otherwise the constant
`DEFAULT_SEED`. Every `fc.assert` added by this spec passes `RUNS`, never an inline options object.

- Reproduce a failure: rerun with `FC_SEED=<printed seed>`; to start at the shrunk case, pass
  `{ ...RUNS, path: '<printed path>' }` to that one `fc.assert` locally and do not commit it.
- Explore new cases: run the suite with a different `FC_SEED`. A failure found that way becomes an
  example test or a fixed-seed regression, not a change to `DEFAULT_SEED` to dodge it.

## Correctness Properties

**Property 1 - Step sentences are well-formed.** For every generated trace and step,
`describeStep(...).text` starts with `Step <i>: <key> ` and contains no `undefined`; for a step whose
node is unrecorded the name is the node ID and the role `unknown`. _Validates 1.1, 1.2._

**Property 2 - Announcements frame the step and name exactly the entered findings.** For every
cursor `c`: `c` outside `1..n` gives `''`; otherwise the text starts with `Step <i> of <n>: <key>.`
and, for every finding, contains `Finding (<label>): <explanation>` iff step `c` enters it.
_Validates 1.3-1.5._ (This is the implemented and tested rule "announced on entry, again on
re-entry"; haunted-ui Property 3's "exactly once" is the special case of a contiguous span.)

**Property 3 - The list is the trace.** For every generated trace and cursor in `1..n`, the
rendered list has `n` items whose text and ids match `describeStep` and `step-<i>`, with exactly one
`aria-current="step"` at the cursor. _Validates 2.1._

**Property 4 - Findings always resolve.** For every generated trace: one `<h3>` per finding with
`findingHeading`, the next paragraph equals `explanation`; `findingStep` is in `1..max(n,1)`, is the
first visiting step when one exists and 1 otherwise; the link's `href` names a rendered `#step-N`.
_Validates 3.1, 3.2, 3.4._

**Property 5 - Invisible controls partition the invisible nodes.** The union of `controls[].nodes`
equals the set of nodes with `!visibleFocus && !isBody`, with no node in two controls; `firstStep`
is non-decreasing with nulls last; each `firstStep` equals the minimum 1-based step over its nodes.
_Validates 4.1, 4.2._

**Property 6 - Tour facts are consistent with the steps.** `tourFacts` is null iff no trap; a
non-null `enterStep` is the first inside step; a non-null `escapeStep` is an Escape inside the trap
with `enterStep <= escapeStep`. _Validates 5.1-5.3._

**Property 7 - Verdict precedence.** completed > trap > blocked > none, and `keys` is the deciding
finding's `replay.length` (null for blocked and none). _Validates 6.1._

**Property 8 - Cursor-to-node clamping.** `nodeAtStep(t, s<=0) = findStartNode(t)`,
`nodeAtStep(t, s>n) = nodeAtStep(t, n)`, and `trailNodes(t, s)` is the recorded nodes of
`steps[0..clamp(s-1,0,n))`. _Validates 7.1, 7.2._

**Property 9 - Labels wrap within bounds and lose nothing.** For `maxChars >= 2`, `maxLines >= 1`:
`1 <= lines.length <= maxLines`, every line is at most `maxChars`, and a result with no `…` joins
back to `clean(value)`. _Validates 7.3._

**Property 10 - The layout covers the graph.** Tiles and folded entries partition `trace.nodes`; every
recorded step node is a tile; tiles lie within their room; rooms within `width x height`;
`layoutMaze` is deterministic. _Validates 7.4._

**Property 11 - The drawing is described.** Rendered with the full graph open, the `<svg>` is
`role="img"` / `aria-describedby="trace-list"` with a non-empty summary title, every node has a
non-empty `<title>`, the wisp sits on `nodeAtStep`, and `data-animated` mirrors `!reducedMotion`.
_Validates 8.1, 8.2._

**Property 12 - The replay clock stays in range.** For any sequence of operations (including
fake-timer ticks), `1 <= cursor <= max(n,1)`, and `next`/`prev`/`goToStep` leave `playing === false`.
_Validates 9.1._

**Property 13 - The visitor path is bounded and honest.** For any stop sequence, length is
`min(k, PATH_LIMIT)`, prior states are not mutated, and a non-null `stuckDialog` equals the last
stop's `inDialog`. _Validates 12.1._

## Example-based tests

| Area | File | What it pins |
|---|---|---|
| Replay clock | `controls/useReplay.test.tsx` | 9.2-9.6 with `vi.useFakeTimers()` |
| Global keys | `controls/useGlobalReplayKeys.test.tsx` | 10.1-10.3 via dispatched `KeyboardEvent`s on real elements (jsdom; the hook only reads `key`, modifiers, `target`) |
| Reduced motion | `trace/usePrefersReducedMotion.test.tsx` | 11.1 with a controllable `matchMedia` stub |
| Findings | `app/Findings.property.test.tsx` | 3.3, 3.5 plus Property 4; reduced-motion equivalence 8.3 lives in `app/App.reduced-motion.test.tsx` |
| Controls / export | `controls/ReplayControls.test.tsx`, `app/ExportTest.test.tsx` | 13.1-13.3 |
| Possess panel | `possess/PossessPanel.test.tsx` | 12.2, 12.3 |
| Task data | `trace/loadTraces.test.ts`, `trace/provenance.test.ts` | 14.1-14.3 |
| E2E replay | `tests/replay-keys.pw.ts` | 15.1-15.4 |
| E2E demo + axe | `tests/haunted-settings.pw.ts` | 16.1, 16.2 |

E2E tests synchronise with `expect(...).toBeFocused()`, `toHaveText` and `expect.poll`, never a
sleep. They use `reducedMotion: 'reduce'` (the suite default) so the page loads paused.

## Mutation evidence

To prove the tests can fail (17.3), each of these mutations is applied, the named test run and seen
failing, then reverted with `git checkout -- <file>`:

1. `stepText.ts`: drop the node-ID fallback (`name = ''`) → Property 1.
2. `findings.ts`: return the 0-based index from `findingStep` → Property 4.
3. `useReplay.ts`: remove the upper clamp in `goToStep` → Property 12.
4. `layout.ts`: break a word at `maxChars` instead of `maxChars - 1` → Property 9.
5. `useGlobalReplayKeys.ts`: drop the `ctrlKey` guard → 10.2 unit test and 15.1 E2E.
