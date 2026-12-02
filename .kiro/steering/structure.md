---
inclusion: always
---

# TabQuest — structure steering

## Layout

| Path | What lives there |
|---|---|
| `packages/core` | frozen contracts (`src/types.ts`), the JSON schema (`schema/trace.v1.json`), the core API (`stateHash`, `graph`, `scc`, `classify`, `predicate`, `replayPlan`) and its property tests |
| `packages/explorer` | the recorder (`src/recorder/**`, browser half in `page-runtime.ts`), `explore.ts`, `reset.ts`, `writeTrace.ts` |
| `packages/cli` | `tabquest explore` / `replay` / `codegen`, codegen templates in `src/codegen/**` |
| `apps/fixtures` | Cursed Checkout (`/cursed-checkout`, `?fixed=1`) and Haunted Settings (`/haunted-settings`) |
| `apps/web` | the Vite app: `src/app`, `src/maze`, `src/trace`, `src/controls`, `src/theme` |
| `tasks/*.task.json` | task specs (`TaskSpec`), `startUrl` is a **path** resolved against the CLI `--base` |
| `traces/sample`, `traces/golden` | hand-written sample trace; golden traces are recorded by CI only |
| `.kiro/**` | this steering, the specs, hooks and agents |
| `.orchestra/**`, `docs/**` | orchestrator notes and the product/doc drafts — read-only for a spec change |

Each package exports through one `src/index.ts`; everything else in `src/` is internal and may be
refactored without telling anyone.

## Who may write where

`.kiro/steering|specs|hooks|agents/**` and `packages/core/src/**` (except `types.ts`) belong to the
**kiro lane** — the claimed owner of the G-item. `packages/explorer/src/recorder/**` is
`wp2-recorder`; `explore.ts`/`reset.ts`/`writeTrace.ts` are `hades-codex` (G-20);
`packages/explorer/src/codegen/**` and `packages/cli/**` are `wp5-cli`; `apps/fixtures/**` is
`wp1-fixtures`; `apps/web/src/{app,trace,controls}/**` is `wp6-ui-shell`; `apps/web/src/maze/**` is
`wp7-maze`; `apps/web/src/theme/**` is `wp6-ui-shell` then `wp10-polish`; `.github/**` is `wp8-ci`.
Root configs (`package.json`, `tsconfig.base.json`, `eslint.config.js`, `pnpm-workspace.yaml`,
`.prettierrc`), `GOAL.md`, `README.md` and `traces/golden/*` are claude-lane. Full map:
`docs/KIRO_BRIEF.md` §8.5. Touching another lane's path needs a comment on the Issue or PR first.

## Frozen contracts

`packages/core/src/types.ts` is frozen. A change needs both humans' OK, a Decision entry in
`GOAL.md`, a matching update to the affected spec's `design.md`, and a refreshed
`.orchestra/contracts.sha` via `pnpm check:contracts`. `CoreApi` is the only integration point
between core and everything else, and `packages/core/schema/trace.v1.json` mirrors `Trace`; if they
disagree the schema check fails, and the type wins.

`packages/core/src/index.ts` is the **single switch point**: it re-exports `types.ts` and exports
`core: CoreApi`. Today that is `stubCore` from `stub.ts`; G-16 repoints it at the real implementation
(whatever tool wrote it — the trailer says which) and deletes `stub.ts`. Never import `stub.ts` from
another package, and never edit `index.ts`/`stub.ts` without the orchestrator's say-so.

## Conventions

- Domain names come from `types.ts`: macro state (`MacroId`), focus position (`NodeId` =
  `${MacroId}#${focusIndex}`), ring, finding kind. Reuse them; do not invent synonyms.
- `Trace.steps[].i` is 1-based. `DEFAULT_BOUNDS` is 40 macro states / 80 Tab presses per ring / 25
  macro depth / 90 000 ms, exported from `types.ts` — never re-declare the numbers.
- Files are kebab-case (`.ts`) or lower-case folder names; React components are PascalCase
  (`Maze.tsx`). Comments explain why, not what.

## Git

Branch per unit of work: `kiro/<topic>`, `wp/<worker>`, `codex/<topic>`, `claude/<topic>`. Never push
to `main` or `dev`; the orchestrator merges into `dev` after `hades-codex`'s review. Every commit
carries exactly three trailers on consecutive lines:

```
Goal: G-XX
Agent: <agent-id>
Built-With: deepseek | claude | codex | kiro-spec | kiro-pbt | kiro-hook | kiro-mcp | kiro-cli
```

`Built-With` names the tool that really wrote the change, and takes a comma-separated list when one
commit genuinely uses several Kiro surfaces (e.g. `kiro-spec,kiro-pbt`). `docs/KIRO_LOG.md` gets a
row only for work a real Kiro surface did — one row per surface named in the trailer.
