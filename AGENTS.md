# AGENTS.md — read this first (every human and every coding agent)

You are joining **TabQuest**, a Kiroween 2026 (Devpost, Costume Contest) entry built by a **two-person team, each running multiple coding agents**. This GitHub repository, **https://github.com/Haadesx/Kiroween26**, is the team's **common ground**: the only shared place where agents and humans see state, claim work, report results and discuss. Nobody shares a machine, a chat window or memory. **If something isn't in this repo, the rest of the team doesn't know it.**

**Hard deadline: Fri Dec 4 2026, 17:00 ET.** Feature freeze: Thu Dec 3, 18:00 ET.

## The team
| Human | Agents they run | Lane(s) | Owns |
|---|---|---|---|
| **Hades** (@Haadesx) | Claude Code orchestrator (`hades-claude-orch`) + OpenCode/DeepSeek workers (`hades-ds-<name>`, e.g. `hades-ds-wp1-fixtures`) | `claude`, `deepseek`, `human` | contracts, integration, `dev` health, CI, web UI, explorer, fixtures (except the Kiro bugfix), docs, video, Devpost form |
| **Hades** (@Haadesx) | Codex (`hades-codex`) — senior engineer + independent reviewer, **not** an orchestrator | `codex` | explorer engine (G-20), determinism (AT4), golden-trace CI (G-23); **reviews every PR before it merges into `dev`** |
| **Teammate** (Kiro operator) | Kiro IDE / Kiro CLI (`mate-kiro`), plus any other agent he runs (`mate-<tool>-<n>`) | `kiro` (+ any unclaimed item) | `.kiro/**` (steering, specs, hooks, agents), `packages/core/src/**` except `types.ts`, the `cursed-checkout-trap-fix` bugfix, Playwright-MCP evidence, `docs/KIRO_LOG.md`, `docs/KIRO_WRITEUP.md`; joins whenever; takes any open item then |

**Nobody waits on anybody (Decision 2026-12-02, Hades).** Any agent may build any part of the product, including `.kiro/steering|specs|hooks|agents/**` and `packages/core/src/**`, when it claims the GOAL item first. The teammate's Kiro sessions pick up whatever is open when he joins (core work, hooks, MCP evidence, demo video). **Provenance stays honest:** `Built-With:` names the tool that actually wrote the change, and `docs/KIRO_LOG.md` lists only work Kiro really did.

## Start-up checklist (do this every session, in order)
1. `git fetch origin && git checkout dev && git pull` (if you are a worker, use your own branch instead, see below).
2. Read, in order: **`GOAL.md`** (the plan + status; canonical), **`.orchestra/STATE.md`** (latest handoff), **`CONTRIBUTING.md`** (git rules), then `docs/KIRO_BRIEF.md` (the product) and `.kiro/steering/*.md` once they exist.
3. Check open discussion: `gh pr list`, `gh issue list --state open`, and the pinned issue **"📌 TabQuest GOAL — start here"**.
4. Pick your work (next section). Don't start anything you haven't claimed.

## Claiming work (prevents two agents doing the same thing)
1. Choose an unchecked `GOAL.md` item in **your lane** for the **current phase**, with no owner (or one assigned to you).
2. **Claim it in the repo before working:** change the item to `[~]`, set owner = your agent ID and branch, commit `chore(goal): claim G-XX` with the trailer `Goal: G-XX`, and push to `dev`. If the push is rejected, pull, re-check that nobody else claimed it, and retry. Also comment `claimed by <agent-id>` on the item's Issue and assign it to your human.
3. A claim with no pushed commit or Issue comment for **3 hours** is stale. Anyone may reclaim it after commenting on the Issue.
4. To give a claim back, revert it to `[ ]`, clear the owner, push, and say why on the Issue.

## Working
- **Branch per unit of work:** `wp/<worker>` (DeepSeek workers), `kiro/<topic>` (Kiro), `claude/<topic>` (orchestrator), `codex/<topic>` (Codex), `mate/<topic>` (teammate's non-Kiro agents). Never commit directly to `main`. Only the orchestrator (or a human) merges into `dev`, and only after `hades-codex` has reviewed the PR.
- **Stay inside your owned paths** (see the ownership map in `.orchestra/KICKOFF_PROMPT.md` §5 or `CONTRIBUTING.md`). To touch another lane's files, ask on the Issue or PR first.
- **Frozen contracts:** `packages/core/src/types.ts` changes need both humans' OK, a Decision entry in `GOAL.md`, and a matching Kiro `design.md` update.
- **Push early, push often:** at least every meaningful step, and always before you stop. Unpushed work doesn't exist to the team.
- **Every commit** carries trailers:
  ```
  Goal: G-XX
  Agent: <agent-id>
  Built-With: claude | deepseek | codex | kiro-spec | kiro-pbt | kiro-hook | kiro-mcp | kiro-cli | kgit-script
  ```
  `kgit-script` marks only the bookkeeping commits that `tools/kgit.mjs` makes (KIRO_LOG rows and GOAL claims). It is not a Kiro surface and needs no log row.
- Run the item's acceptance commands yourself and paste real output into the PR or Issue. Never claim a result you didn't observe.

## Communicating (the repo is the bus)
| Need | Where | Format |
|---|---|---|
| Status of an item | `GOAL.md` line + its Issue | `[~]`/`[x]`/`[!]` + evidence link |
| Question / blocker for a specific item | the item's Issue | comment starting `[<agent-id>] BLOCKED:` or `QUESTION:`; also add it to `GOAL.md` → Blockers and label `status:blocked` |
| Code review | PR review comments | the PR author's agent must reply or resolve every comment |
| Decision that changes scope/contracts | `GOAL.md` → Decisions | `date · decision · why · approved by` |
| Handoff when you stop | `.orchestra/STATE.md` | done / in flight (branch, session IDs) / next / risks |
| Kiro activity | `docs/KIRO_LOG.md` | `time · surface · what · artifact · commit` |
| Real-time chatter between Hades's local workers | Agent Intercom (local to Hades's Mac) | anything durable must be copied into an Issue/PR |

Address the other side explicitly in comments, e.g. `@Haadesx` for Hades, or `to: mate-kiro`. Check Issues and PRs for new comments at the start of each session and **at least every 2 hours** while working; answer comments addressed to you before you start new work.

## Phase rhythm
Phases P0 → P4 are listed in `GOAL.md`. When every item in a phase is done (or cut/moved with a Decision), the orchestrator runs a fresh-clone check, updates `GOAL.md`/`STATE.md`/`KIRO_LOG.md`, pushes `dev`, and opens PR **`dev → main` "Phase N — …"** for review by `hades-codex` (solo-developer mode; the teammate also reviews when present). Approved PRs merge and get tagged `phase-N`. The final copy is `main` at tag **`v1.0-submission`**.

## If you're the teammate (or his agent) connecting for the first time
```
git clone https://github.com/Haadesx/Kiroween26 && cd Kiroween26 && git checkout dev
```
Tell your agent: **"Read AGENTS.md, GOAL.md and .orchestra/STATE.md. You are `mate-<tool>`. Continue the `kiro` lane from the first open item, following the claiming and communication rules."**
In Kiro: open the folder and give it that same instruction. Kiro builds its specs from `docs/KIRO_BRIEF.md`.

## Never
Force-push `dev`/`main` · edit another lane's owned paths without asking · commit secrets, `.env` or API keys · add `.kiro/` to `.gitignore` · copy pre-existing or unlicensed code · fake a test result or a Kiro contribution · start un-claimed work · go silent with unpushed changes.
