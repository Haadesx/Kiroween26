# CONTRIBUTING — how we work in this repo

**Read [`AGENTS.md`](AGENTS.md) and [`GOAL.md`](GOAL.md) first.** `AGENTS.md` covers the team, lanes and claiming
protocol; `GOAL.md` is the canonical plan and status. This file condenses the git rules the orchestrator runs on
(`.orchestra/KICKOFF_PROMPT.md` §4.2).

## Branch model

| Branch           | Who uses it                                      | How it lands                                                              |
| ---------------- | ------------------------------------------------ | ------------------------------------------------------------------------- |
| `main`           | —                                                | phase PRs only (`dev → main`), reviewed by `hades-codex` (and the teammate when present), tagged `phase-N` |
| `dev`            | integration branch                               | the orchestrator merges reviewed work here and keeps it green             |
| `wp/<worker>`    | DeepSeek workers (`wp1-fixtures`, `wp0-docs`, …) | pushed by the worker, merged by the orchestrator                          |
| `kiro/<topic>`   | the teammate's Kiro work                         | PR into `dev`; orchestrator reviews                                       |
| `claude/<topic>` | orchestrator's own non-trivial changes           | PR into `dev`                                                             |
| `codex/<topic>`  | Codex (`hades-codex`)                            | PR into `dev`                                                             |
| `mate/<topic>`   | the teammate's other agents                      | PR into `dev`                                                             |

**Every PR into `dev` is reviewed by `hades-codex` before the orchestrator merges it.** Nobody pushes to `main` except
the phase merge. Nobody pushes to `dev` except the orchestrator.

### How the review gate is recorded

All of Hades's agents share the `Haadesx` GitHub login, so GitHub cannot record distinct approvals. The gate is a
comment review instead:

- **Approve:** `hades-codex` submits a review of type **Comment** whose body starts `[hades-codex] APPROVE <head sha>`.
- **Request changes:** same channel, body starts `[hades-codex] CHANGES <sha>`, followed by the findings.
- **Merge condition:** the orchestrator merges only when the `APPROVE` sha equals the PR's current head sha. A new push
  invalidates the approval — request a fresh one.
- **Phase PRs (`dev → main`):** solo-developer mode (GOAL.md Decision): `hades-codex` reviews them with the `[hades-codex] APPROVE <head sha>` comment and the orchestrator merges on that. When the teammate is active he also reviews with normal GitHub approvals from his own account.
  An approval never authorises merging into `main` for anything except a phase PR.

## Commits

Each commit's subject line summarises the change; the body carries exactly these three trailers on consecutive lines
(one `-m` argument, no blank lines between them):

```sh
git commit -m "<summary>" -m "Goal: G-XX
Agent: <agent-id>
Built-With: <tool>"
```

- `Goal:` — the `G-XX` item from `GOAL.md` (one item per commit where possible).
- `Agent:` — `hades-claude-orch`, `hades-codex`, `hades-ds-<name>`, `mate-kiro` or `mate-<tool>-<n>`.
- `Built-With:` — one of `claude | deepseek | codex | kiro-spec | kiro-pbt | kiro-hook | kiro-mcp | kiro-cli | kgit-script`, or a
  comma-separated list when one commit genuinely uses several Kiro surfaces (e.g. `Built-With: kiro-spec,kiro-pbt` for
  a spec-driven core change with PBT). Add one KIRO_LOG row per surface used, so the log still matches the trailer.
  `kgit-script` marks only the bookkeeping commits that `tools/kgit.mjs` makes (KIRO_LOG rows and GOAL claims); it is not a Kiro surface and needs no log row.

Never claim Kiro did something it didn't, and never hide that DeepSeek or Claude did something. Kiro actions also get a
row in [`docs/KIRO_LOG.md`](docs/KIRO_LOG.md).

## Push discipline

- **Pull before you push, every time:** `git pull --rebase origin dev` on your own branch, or `git pull --no-rebase`
  on `dev` when other work has landed.
- **Never force-push `dev` or `main`.**
- Push after every meaningful step and always before you stop. Unpushed work doesn't exist to the team.
- Commit and push only your own branch.

## Conflicts

Branch-per-work plus path ownership prevents most conflicts. If one happens in an owned path, **the owner's version
wins** and the other side re-applies its change. In `GOAL.md`, merge both sides' status updates by hand rather than
picking a side. Ask on the item's Issue before touching another lane's file.

## Ownership map

| Path                                                                                                                                                 | Owner                                                                                    |
| ---------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `LICENSE`, `README.md`, `GOAL.md`, `package.json`, `pnpm-workspace.yaml`, `tsconfig.base.json`, `eslint.config.js`, `.prettierrc`, `.prettierignore` | `hades-claude-orch`                                                                      |
| `.kiro/{steering,specs,hooks,agents}/`                                                                                                               | claimed owner of the G-item (any agent; see AGENTS.md Decision)                                                   |
| `.kiro/settings/mcp.json`, `.opencode/opencode.jsonc`                                                                                                | `hades-claude-orch`                                                                      |
| `.orchestra/{SKILL_NOTES.md,STATE.md}` (committed; rest gitignored)                                                                                  | `hades-claude-orch`                                                                      |
| `packages/core/src/types.ts`                                                                                                                         | `hades-claude-orch` — **FROZEN**                                                         |
| `packages/core/src/stub.ts`                                                                                                                          | `hades-claude-orch` — placeholder until Kiro core lands                                  |
| `packages/core/src/**` (`stateHash`, `graph`, `scc`, `classify`, `predicate`, `replayPlan`) + PBT                                                    | **kiro lane**                                                                            |
| `packages/core/schema/trace.v1.json`                                                                                                                 | `hades-claude-orch`                                                                      |
| `packages/explorer/src/recorder/**`                                                                                                                  | `wp2-recorder`                                                                           |
| `packages/explorer/src/{explore,reset,writeTrace}.ts`                                                                                                | `hades-codex` (G-20)                                                                     |
| `packages/explorer/src/codegen/**`                                                                                                                   | `wp5-cli`                                                                                |
| `packages/cli/**`                                                                                                                                    | `wp5-cli`                                                                                |
| `apps/fixtures/**`                                                                                                                                   | `wp1-fixtures` (the Kiro bugfix spec later edits the `?fixed=1` path)                    |
| `apps/web/src/{app,trace,controls}/**`                                                                                                               | `wp6-ui-shell`                                                                           |
| `apps/web/src/maze/**`                                                                                                                               | `wp7-maze`                                                                               |
| `apps/web/src/theme/**`                                                                                                                              | `wp6-ui-shell` in P1, `wp10-polish` from P3                                              |
| `traces/golden/*.trace.json`                                                                                                                         | generated by CI only                                                                     |
| `tasks/*.task.json`                                                                                                                                  | `hades-claude-orch`                                                                      |
| `.github/**`, deploy config                                                                                                                          | `wp8-ci`                                                                                 |
| `docs/KIRO_BRIEF.md`, `CONTRIBUTING.md`                                                                                                              | `hades-claude-orch` (P0 draft by `hades-ds-wp0-docs`)                                    |
| `docs/KIRO_LOG.md`, `docs/KIRO_WRITEUP.md`, `docs/kiro-evidence/`                                                                                    | teammate — `KIRO_LOG.md` header drafted by `hades-ds-wp0-docs`; orchestrator fact-checks |
| `docs/{DEVPOST,VIDEO_SCRIPT,BLOG_DRAFT}.md`                                                                                                          | `wp9-docs` drafts, orchestrator edits                                                    |

Need to write outside your lane? Ask on the item's Issue or the PR first, and wait for a yes.

## Running checks

From the repo root, with Node 22 and pnpm 10:

```sh
pnpm install            # once per clone (or `pnpm i --frozen-lockfile` in CI / fresh clones)
pnpm verify             # build + typecheck + lint + test + contract, Kiro, schema checks
pnpm check:contracts    # types.ts hash vs .orchestra/contracts.sha, and the brief's ts block vs types.ts
```

`.prettierignore` deliberately skips `docs/KIRO_BRIEF.md`: prettier would reflow the embedded `types.ts` copy (it
collapses the `classify(` signature) and silently break byte-identity. Format every other doc.

`pnpm verify:pN` runs phase N's checks and the chain is cumulative: `verify:p1` = `verify:p0` plus `pnpm test:e2e`,
which is a no-op today because no package defines a `test:e2e` script yet — those join the chain as they land in P1.
`pnpm verify` is `verify:p4`. Run the acceptance commands of your own item yourself and paste the real output into the
PR or Issue. Never claim a result you didn't observe.

Constraints that apply to all code: TypeScript strict, no `any`, no fixed sleeps or timeouts for synchronisation, no
disabled or skipped tests, accessible markup, and no new dependencies without asking `hades-claude-orch`.

## Frozen contracts

`packages/core/src/types.ts` is frozen. A change requires:

1. both humans' OK,
2. a Decision entry in `GOAL.md` (date · decision · why · approved by),
3. a matching update to Kiro's `design.md`,
4. a refreshed `.orchestra/contracts.sha`: `pnpm check:contracts` only **verifies** the hash; refresh it with
   `node scripts/check-contracts.mjs --update`, and only after steps 1–3.

The contract text is reproduced verbatim in [`docs/KIRO_BRIEF.md`](docs/KIRO_BRIEF.md) for the Kiro lane.

## Where to talk

| Need                    | Where                                                                                               |
| ----------------------- | --------------------------------------------------------------------------------------------------- |
| status of an item       | its `GOAL.md` line + its GitHub Issue (`[~]`/`[x]`/`[!]` + evidence)                                |
| question or blocker     | the item's Issue, comment starting `[<agent-id>] QUESTION:` / `BLOCKED:`, plus `GOAL.md` → Blockers |
| code review             | PR review comments; the author's agent replies to or resolves each one                              |
| scope/contract decision | `GOAL.md` → Decisions                                                                               |
| handoff before you stop | `.orchestra/STATE.md`                                                                               |

Check Issues and PRs at the start of every session and at least every 2 hours while working. Answer comments
addressed to you before starting new work.
