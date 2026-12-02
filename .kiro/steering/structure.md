---
inclusion: always
---

<!-- v2: revised by Kiro (G-50, #112) against the repo as shipped. -->

# TabQuest — structure steering

## Layout

| Path | What lives there |
|---|---|
| `packages/core` | frozen contracts (`src/types.ts`), `schema/trace.v1.json`, the core API (`stateHash`, `graph`, `scc`, `classify`, `predicate`, `replayPlan`) and its property tests |
| `packages/explorer` | the recorder (`src/recorder/**`, browser half in `page-runtime.ts`), `explore.ts`, `reset.ts`, `writeTrace.ts`, and the Playwright spec generator (`generateSpec`, `specFileName`) |
| `packages/cli` | `tabquest explore` / `replay` / `codegen` (`src/commands.ts`, option table in `src/cli.ts`); only `src/bin.ts` prints |
| `apps/fixtures` | Cursed Checkout (`/cursed-checkout`, `?fixed=1`) and Haunted Settings (`/haunted-settings`) |
| `apps/web` | the Vite app (`src/app`, `src/maze`, `src/trace`, `src/controls`, `src/theme`) and its Playwright e2e in `tests/` (`*.pw.ts`, shared `tests/helpers.ts`) |
| `tasks/*.task.json` | task specs (`TaskSpec`); `startUrl` is a **path** resolved against the CLI `--base` |
| `traces/sample` | hand-written sample trace |
| `traces/golden` | traces recorded by the CI `record-golden` job and committed from there. Never hand-edit or record locally. The web app bundles them and a golden trace wins over the sample for the same task id |
| `powers/tabquest-keyboard-audit` | the Kiro Power (`plugin.json`, Playwright `mcp.json`, 3 skills); installable from the repo URL |
| `action.yml`, `scripts/action/` | the reusable composite GitHub Action; `explore-all.sh` runs the CLI per task, `summarize.mjs` (dependency-free, tested with `node:test`) writes the summary and the verdict |
| `scripts/*.mjs` | repo checks: `check-hooks`, `check-provenance`, and the contracts / kiro / schema checks behind `pnpm verify` |
| `.github/workflows/` | `ci.yml`, `dogfood.yml` (TabQuest audits its own UI), `action-dogfood.yml` (the Action on our fixtures) |
| `.kiro/` | steering, specs, hooks (`hooks/*.json`), agents (`agents/trap-hunter.json`), `settings/mcp.json` |
| `docs/` | brief, `KIRO_LOG.md`, `PROVENANCE.md`, `ACTION.md`, and `kiro-evidence/` (transcripts, screenshots of real Kiro sessions) |
| `.orchestra/**` | orchestrator notes and `contracts.sha`; read-only for a spec change |

Each package exports through one `src/index.ts`; everything else in `src/` is internal.

## Who may write where

Decision 2026-12-02 (Hades): any agent may build any part once it has claimed the GOAL item. The
lane table below says who normally does. `Built-With:` still names the tool that really wrote the
change.

- **kiro lane (`mate-kiro`)**: `.kiro/steering|specs|hooks|agents/**`, `packages/core/src/**`
  (except `types.ts`), `powers/**`, `action.yml`, `scripts/action/**`, `docs/kiro-evidence/**`,
  `docs/KIRO_LOG.md`, `docs/KIRO_WRITEUP.md`, and Kiro-authored web helpers it claimed (G-38).
- `packages/explorer/src/recorder/**`: `wp2-recorder`. `explore.ts`, `reset.ts`, `writeTrace.ts`:
  `hades-codex` (G-20). `packages/cli/**` and the spec generator: `wp5-cli`.
- `apps/fixtures/**`: `wp1-fixtures`. `apps/web/src/{app,trace,controls}/**`: `wp6-ui-shell`.
  `apps/web/src/maze/**`: `wp7-maze`. `apps/web/src/theme/**`: `wp6-ui-shell`, then `wp10-polish`.
- `.github/**`: `wp8-ci`. Root configs, `GOAL.md`, `README.md`, `traces/golden/*`: claude lane.
- Touching another lane's path needs a comment on the Issue or PR first. Full map:
  `docs/KIRO_BRIEF.md` §8.5.

## Frozen contracts

- `packages/core/src/types.ts` is frozen. A change needs both humans' OK, a Decision entry in
  `GOAL.md`, a matching `design.md` update, and a refreshed `.orchestra/contracts.sha`
  (`pnpm check:contracts`). If `schema/trace.v1.json` and `Trace` disagree, the type wins.
- `CoreApi` is the only integration point between core and everything else.
- `packages/core/src/index.ts` exports the production `core: CoreApi`. The stub is gone (G-16);
  do not reintroduce `stub.ts`. Edit `index.ts` only with the orchestrator's say-so.
- `scripts/action/summarize.mjs` mirrors `FindingKind` by hand and must not import `@tabquest/core`
  (the Action runs it before anything is installed). Keep the two lists in step.

## Conventions

- Domain names come from `types.ts`: macro state (`MacroId`), focus position (`NodeId` =
  `${MacroId}#${focusIndex}`), ring, finding kind. Reuse them; no synonyms.
- `Trace.steps[].i` is 1-based. `DEFAULT_BOUNDS` (40 states / 80 presses per ring / depth 25 /
  90 000 ms) lives in `types.ts`; never re-declare the numbers.
- Files are kebab-case (`.ts`, `.mjs`) or lower-case folders; React components are PascalCase.
  Comments explain why, not what.

## Hooks (`.kiro/hooks/*.json`, Kiro v1 shape)

- Kiro CLI sends `PostFileSave` hooks an **absolute** `file_path` (backslashes on Windows) and tests
  `matcher` as an **unanchored regex** against it. `^packages/core/src/` never fires.
- Use the separator-agnostic form `(^|[\\/])packages[\\/]core[\\/]src[\\/]` (as JSON string:
  `(^|[\\\\/])packages[\\\\/]core[\\\\/]src[\\\\/]`).
- One invalid regex in a hook file disables every hook in that file. `scripts/check-hooks.mjs`
  compiles each matcher and checks it against POSIX and Windows sample paths, inside and outside
  the folder; add a `MATCHER_SAMPLES` entry for each new hook file.
- Hooks run only in a trusted workspace; a headless run needs `--trust-workspace`.
- A long command hook (the test suites) is cut off when a `--no-interactive` session exits. Prove
  such a hook in the IDE or an interactive CLI session; do not claim a headless run completed it.
- Hook commands must be `pnpm` scripts (or a real `tabquest` subcommand and flags) that exist;
  `node scripts/check-hooks.mjs` fails otherwise. Never write hook output or a "hook fired" claim by hand.
  Evidence lives in `docs/kiro-evidence/`.

## Git and provenance

Branch per unit of work: `kiro/<topic>`, `wp/<worker>`, `codex/<topic>`, `claude/<topic>`,
`mate/<topic>`. Never push to `main` or `dev` directly. Every commit ends with one final paragraph
of exactly these trailers:

```
Goal: G-XX
Agent: <agent-id>
Built-With: deepseek | claude | codex | kiro-spec | kiro-pbt | kiro-hook | kiro-mcp | kiro-cli
```

- Git reads trailers only from the **final paragraph**. Put `Co-Authored-By` and any prose before
  them, never after, or `check-provenance` reports "not a trailer block".
- `Built-With` is a comma list when one commit used several real Kiro surfaces (`kiro-spec,kiro-pbt`).
- `docs/KIRO_LOG.md`: one row per Kiro surface actually used, and the commit column must name a
  **real sha** of a commit with a `Built-With: kiro-*` trailer. A PR number alone fails the check.
  A Kiro commit with no row fails too. Run `node scripts/check-provenance.mjs` before pushing.
- Never log work Kiro did not do, never fake a Kiro contribution or tool output.
