---
inclusion: always
---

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

- Unit tests are Vitest, colocated `*.test.ts` beside the source. Property tests are fast-check with
  `numRuns: 200` or more and a generator whose seed reproduces the failing case.
- Browser tests are Playwright, Chromium only, and assert real focus behaviour. Synchronise on state
  (`expect(locator).toBeFocused()`, `waitFor`, an exported promise) — never `waitForTimeout`, never a
  fixed sleep, in tests or in `packages/explorer`.
- No `test.skip`, `describe.skip`, `it.todo` or empty bodies. A test that cannot pass yet does not
  merge.

## Commands

| Command | What it must do |
|---|---|
| `pnpm install --frozen-lockfile` | install; CI uses this, so keep `pnpm-lock.yaml` in sync |
| `pnpm build` `pnpm typecheck` `pnpm lint` `pnpm test` | recursive, package by package |
| `pnpm verify` | the phase gate: build, typecheck, lint, test, contracts, kiro, schema (+ e2e from P1) |
| `pnpm check:contracts` | `types.ts` still hashes to `.orchestra/contracts.sha`, and the copy in `docs/KIRO_BRIEF.md` is byte-identical |
| `pnpm check:kiro` | `.kiro` is tracked, never gitignored |
| `pnpm check:schema` | every trace under `traces/` validates against `packages/core/schema/trace.v1.json` (ajv) |

## Errors and output

- Throw an `Error` with a sentence a human can act on; never swallow a failure to keep a green run.
- Nothing writes to `process.stdout` from a library. Only `packages/cli/src/bin.ts` prints, and it
  sets exit code 0 (no traps/blocked), 1 (traps or blocked findings) or 2 (error).
