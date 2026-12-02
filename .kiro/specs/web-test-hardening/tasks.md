# Implementation Plan

Issue #118, branch `kiro/web-tests`, agent `mate-kiro`. Tests only, except the Requirement 18 bugfix.

- [x] 1. Shared generator
  - [x] 1.1 `src/trace/traceArbitrary.ts`: `traceArb` as in design "Generated traces" _(R17.1)_

- [x] 2. Pure-module properties (fast-check, `numRuns: 200`)
  - [x] 2.1 `trace/stepText.property.test.ts` - Properties 1, 2 plus the 1.1 example _(R1)_
  - [x] 2.2 `trace/findings.test.ts` - Property 4 (pure half) and 3.5 examples _(R3.4, R3.5)_
  - [x] 2.3 `trace/invisibleFocus.property.test.ts` - Property 5 _(R4)_
  - [x] 2.4 `trace/tourFacts.property.test.ts` - Property 6 _(R5)_
  - [x] 2.5 `trace/judgeOutcome.property.test.ts` - Property 7 _(R6)_
  - [x] 2.6 `maze/layout.property.test.ts` - Properties 8, 9, 10 _(R7)_
  - [x] 2.7 `possess/pathReducer.property.test.ts` - Property 13 _(R12.1)_

- [x] 3. Hooks
  - [x] 3.1 `controls/useReplay.test.tsx` - Property 12 and 9.2-9.6 with fake timers _(R9)_
  - [x] 3.2 `controls/useGlobalReplayKeys.test.tsx` _(R10)_
  - [x] 3.3 `trace/usePrefersReducedMotion.test.tsx` _(R11)_

- [x] 4. Components
  - [x] 4.1 `trace/StepList.property.test.tsx` - Property 3 _(R2)_
  - [x] 4.2 `app/Findings.property.test.tsx` - Property 4 (rendered half), 3.3 _(R3)_
  - [x] 4.3 `maze/Maze.property.test.tsx` - Property 11 _(R8.1, R8.2)_
  - [x] 4.4 `app/App.reduced-motion.test.tsx` - list and findings identical with and without reduced motion _(R8.3)_
  - [x] 4.5 `controls/ReplayControls.test.tsx`, `app/ExportTest.test.tsx` _(R13)_
  - [x] 4.6 `possess/PossessPanel.test.tsx` _(R12.2, R12.3)_
  - [x] 4.7 `trace/loadTraces.test.ts`, `trace/provenance.test.ts` _(R14)_

- [x] 5. Playwright
  - [x] 5.1 `tests/replay-keys.pw.ts` _(R15)_
  - [x] 5.2 `tests/haunted-settings.pw.ts` _(R16)_

- [x] 7. Bugfix (Requirement 18)
  - [x] 7.1 Failing tests first: zero-step trace renders no jump link; truncated run states its bounds _(R18.1, R18.2)_
    - Observed on `dev`: `expected [ <a class="jump-link" …> ] to have a length of +0 but got 1`;
      `Unable to find an element by: [data-testid="truncated-note"]`
  - [x] 7.2 Minimal fix in `src/app/Findings.tsx` only; tests green _(R18.3)_

- [x] 6. Evidence
  - [x] 6.1 Mutation checks, each seen failing and reverted with `git checkout -- <file>` _(R17.3)_
    - M1 `stepText.ts` node-id fallback → `''`: 2 failed (Req 1.1 example, Property 1; counter-example a step on `ghost#9`)
    - M2 `findings.ts` 0-based `findingStep`: 3 failed (Property 4 pure and rendered halves, first-visit example)
    - M3 `useReplay.ts` no upper clamp in `goToStep`: 2 failed (Property 12, counter-example `[0, [goToStep 2]]`; no-trace example)
    - M4 `layout.ts` break words at `maxChars`: 1 failed (Property 9, counter-example `["xxx", 2, 1]`)
    - M5 `useGlobalReplayKeys.ts` no `ctrlKey` guard: unit "ignores every replay key while Control is involved" failed, and E2E
      `replay-keys.pw.ts` "held modifiers" failed with `Expected: 2, Received: 4`
  - [x] 6.2 Gates green: `pnpm --filter @tabquest/web test` 35 files / 260 tests; `typecheck` clean; `pnpm lint` clean;
    `pnpm --filter @tabquest/web test:e2e` 44 passed, 1 skipped (pre-existing conditional skip in `show-fix.pw.ts:78`) _(R17)_

- [x] 8. Determinism (hades-codex review on `8e522e3`)
  - [x] 8.1 `RUNS` in `traceArbitrary.ts` pins `seed` (`FC_SEED` or `DEFAULT_SEED`), keeps `numRuns: 200`; the
    inline `{ numRuns: 200 }` in `possess/pathReducer.property.test.ts` now uses `RUNS`, so every `fc.assert`
    added by this spec shares it (design "Determinism")
  - [x] 8.2 `pnpm --filter @tabquest/web test` run twice with `FC_SEED` unset: 35 files / 260 tests both times;
    `FC_SEED=7` 35 / 260; `FC_SEED=abc` fails with the `FC_SEED must be a 32-bit integer` error; `pnpm lint`
    and web `typecheck` clean
