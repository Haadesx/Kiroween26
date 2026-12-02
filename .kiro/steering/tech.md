---
inclusion: always
---

<!-- v2: revised by Kiro (G-50, #112). -->

# TabQuest — tech steering

## Runtime and workspace

- pnpm 10 workspaces (`pnpm-workspace.yaml`: `packages/*`, `apps/*`). Root `package.json` is
  `private`, `type: module`, `packageManager: pnpm@10.27.0`, `engines.node: ">=22"`; CI runs Node 22
  (`.github/workflows/ci.yml`). Never put npm or yarn commands in scripts, docs or CI steps.
- Every package is ESM with `module`/`moduleResolution: NodeNext` from `tsconfig.base.json` and is
  built with `tsc -p tsconfig.build.json`. Relative imports inside a package end in `.js`.
- Cross-package imports use the workspace name (`@tabquest/core`, `@tabquest/explorer`), never a
  relative path into another package's `src`.

## TypeScript

- `typescript ~6.0` (7.0 has no JS API; typescript-eslint needs < 6.1). `strict: true` plus
  `noUncheckedIndexedAccess`, `noImplicitOverride`, `noFallthroughCasesInSwitch`, `isolatedModules`.
- `noUncheckedIndexedAccess` makes every `array[i]`, `Map.get`-then-index and `Record` lookup
  `T | undefined`. Narrow it (`const first = comp[0]; if (!first) continue;`) rather than asserting
  where a real check is possible. `!` stays legal for an invariant you state in a comment.
- `@typescript-eslint/no-explicit-any` is an **error**. Use `unknown` plus a type guard. No
  `@ts-ignore`; `@ts-expect-error` only with a comment naming the bug it documents.
- Move data with the frozen types in `packages/core/src/types.ts`. Do not redeclare a local `Trace`,
  `Finding`, `FocusSnapshot` or `CoreApi`.

## Libraries — the whole set; adding one needs claude-orch's OK

vite 8, vitest 5, @playwright/test (Chromium only), fast-check 4, ajv 8, jsdom,
@testing-library/react, react 19 + react-dom, @axe-core/playwright. No CSS framework, no chart or
graph library, no animation library: the maze is hand-written SVG and the theme is plain CSS.

## Tests

- Unit tests are Vitest, colocated `*.test.ts`. Browser tests are Playwright, Chromium only
  (`apps/web/tests/*.pw.ts`). `scripts/**` tests use `node:test` or Vitest (`pnpm exec vitest run
  --dir scripts`). Details, and the rules on property tests, regressions, sleeps and golden traces,
  are in `testing.md`.
- No `waitForTimeout` or fixed sleep in tests or in `packages/explorer`.
- No `test.skip`, `describe.skip`, `it.todo` or empty bodies.

## Commands

| Command | What it must do |
|---|---|
| `pnpm install --frozen-lockfile` | install; CI uses this, so keep `pnpm-lock.yaml` in sync |
| `pnpm build` `pnpm typecheck` `pnpm lint` `pnpm test` | recursive, package by package |
| `pnpm verify` | the phase gate: build, typecheck, lint, test, contracts, kiro, schema (+ e2e from P1) |
| `pnpm check:contracts` | `types.ts` still hashes to `.orchestra/contracts.sha`, and the copy in `docs/KIRO_BRIEF.md` is byte-identical |
| `pnpm check:kiro` | `.kiro` is tracked, never gitignored |
| `pnpm check:schema` | every trace under `traces/` validates against `packages/core/schema/trace.v1.json` (ajv) |
| `node scripts/check-hooks.mjs` | every `.kiro/hooks/*.json` is valid, its command resolves, its matcher accepts POSIX and Windows absolute paths |
| `node scripts/check-provenance.mjs` | KIRO_LOG rows and `Built-With: kiro-*` commit trailers agree (needs full history, skips on a shallow clone) |

Check `package.json` for which of these `pnpm verify` runs; do not assume.

## Errors and output

- Throw an `Error` with a sentence a human can act on; never swallow a failure to keep a green run.
- Nothing writes to `process.stdout` from a library. Only `packages/cli/src/bin.ts` prints.
- Exit codes of `tabquest explore`: 0 no trap/blocked, 1 trap or blocked, 2 usage error or crash,
  3 inconclusive (truncated run). **Landed:** the CLI emits 3 for a truncated run with no trap or
  blocked finding (#109, `exitCodeFor` in `packages/cli/src/traces.ts`), and the Action maps exit 3
  to inconclusive and fails a missing task path (#110, `summarize.mjs`). A truncated run that has a
  trap or blocked finding exits 1, so callers must still read `stats.truncated` rather than
  trusting the exit code alone.
- **A truncated trace (`stats.truncated`) is INCONCLUSIVE.** Never describe it as clean, "no trap"
  or passing, in code, UI, docs or a commit message. Exit 0 from `explore` does not prove the
  audit succeeded: read `stats.truncated` and the findings.
- Never fake output: not a hook run, a test result, a trace, nor a Kiro contribution.

## Classifier rule

- **Ships today:** `classify` implements the canonical GOAL.md trap Decision (2026-12-02): no
  trap when truncated, when the ring is the top-level ring, when it has a qualifying exit (Escape,
  or Enter/Space on a button or link), or when a path reaches start, the top-level ring or a goal.
- **Proposed — pending [#108](https://github.com/Haadesx/Kiroween26/pull/108):** in an untruncated
  audit, a reachable Tab/Shift+Tab cycle through a control is a trap if no tested-key path reaches
  the goal or an observed page-level Tab boundary. An intentional modal exit needs a route to
  recovery or the goal that does not return to the ring. A blur to body or a state change can leave
  focus confined, so recovery must reach something outside the ring. A focus position with no
  tested Tab edges is unexplored, not evidence of "no exit". Do not code or test against this rule
  until #108 lands with its Decision.
- `codegen` emits runnable tests only for dialog traps and completed goals; other finding kinds
  get no runnable test. Do not document or assert more.
