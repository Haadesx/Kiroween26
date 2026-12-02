---
inclusion: fileMatch
fileMatchPattern: 'packages/explorer/**'
---

# TabQuest explorer — determinism steering

<!-- v2: revised by Kiro (G-50, #112). -->

Applies to `packages/explorer/**`. The explorer is evidence: an edge exists only if a real key press
produced it. Two runs of the same task on the same build must produce the same nodes, edges and
findings (AT4), or every downstream claim is unfounded.

## Real keystrokes only

- Move focus with `page.keyboard.press(...)` through the recorder's `pressKey(page, key)`. Playwright
  key names are `'Tab'`, `'Shift+Tab'`, `'Enter'`, `' '` (Space), `'Escape'`.
- Never synthesise a `KeyboardEvent`/`dispatchEvent` from `page.evaluate`. Synthetic events are
  untrusted, browsers move no focus for them, and the trace would describe a page nobody can use.
- Never call `element.focus()` to reach a node. Focus arrives by pressing keys from a fresh page.
- A probe that needs a new DOM state opens a **fresh `BrowserContext`** (the reset helper in
  `reset.ts`, G-20 — `withFreshPage` on `codex/explorer`), replays the known shortest key prefix to
  the source node, **verifies the replay landed**, and only then presses the probe key. A replay that
  misses marks `stats.truncated = true` instead of inventing an edge. Check the helper's real name
  in `reset.ts` before citing it.
- Fixed context options (1280×720, DPR 1, `en-US`, UTC) keep focus rectangles and geometry identical
  between runs.

## Synchronisation

- After each press, wait for 2 × `requestAnimationFrame` via `page.evaluate` (`stabilize`). No
  `waitForTimeout`, no `setTimeout`, no sleeps, no "give it 300 ms" — a timing guess is the top cause
  of a flaky trace.
- A navigation during an evaluate surfaces as "Execution context was destroyed"; treat it as a
  document swap, wait for the new document, then take the frames there. Do not press the key twice.
- The overall run honours `bounds.timeoutMs` on wall clock and aborts through
  `ExplorationTimeout`; a timeout sets `truncated`, it does not produce a partial "trap".

## Bounded, and honest about it

- Respect `maxMacroStates`, `maxTabRing`, `maxDepth` (macro-to-macro hops; ring presses inside a
  macro do not count) and `timeoutMs`. Hitting any bound sets `stats.truncated = true`.
- A truncated trace never asserts `trap` (issue #4), and it is never reported as clean either:
  it is **inconclusive**. Incomplete evidence proves neither a trap nor its absence. The CLI exits 3
  for a truncated run with no trap or blocked finding (#109, landed), and the Action maps exit 3 to
  a failure (#110, landed). A truncated run that has a trap exits 1.
- Exit code 0 does not prove success. Callers must still read `stats.truncated`.
- Golden traces under `traces/golden` come only from the CI `record-golden` job; never write one
  from here.
- Exploration is BFS over unseen macro states, so the discovered set is a function of the page plus
  the bounds — not of scheduling order.

## Trace output is byte-stable

- `writeTrace` writes `JSON.stringify(trace, null, 2)` plus a trailing newline. Keys in insertion
  order for records built by iteration; sort anything whose source order is not guaranteed
  (`openDialogs`, `expanded`, node lists in findings).
- Node IDs are `${MacroId}#${focusIndex}` where the index is the position in the macro's stable
  focusable order; the macro ID is `stateHash(DomSignature)` over `[url, openDialogs, expanded,
  focusableHash]`, never over a timestamp, `Math.random()` or object identity.
- `recordedAt` is the only field allowed to differ between two runs, and `stats.ms` is the only
  timing number; a diff of two traces must otherwise be empty. CI pins the rest (AT4: 5 runs, same
  node set, edge set and findings).
- `Trace.steps[].i` is 1-based.

## Errors

- Surface a real failure (closed browser, bad selector, page error) unchanged; only a document swap
  is retried, and only a bounded number of times.
- Log nothing from a library. Fail loudly, with the selector or key in the message.
