# STATE — orchestrator handoff (hades-claude-orch)
_Updated 2026-12-02 ~02:20 ET_

## Done
- P0 closed; Phase 0 PR #37 awaits re-review (Codex offline). Fixes for its 5 findings are on dev.
- **P1 integrated on dev 96b5585:** fixtures (#39), fixture e2e (#40), a11y suite (#41), recorder (#42), core + PBT (#43), steering + specs (#44), UI shell (#45), maze (#46), CLI + codegen (#47), explorer (#38). Integrated verify:p1 green (fixture e2e 11/11, web e2e 12/12).
- Decisions: solo-developer mode; Kiro lane open to all; while Codex is offline, merge on ds-review PASS + green integrated verify (label codex-review-pending).

## In flight (Herdr `tabquest`)
| worker | task |
|---|---|
| core | G-16: switch index.ts to kiroCore, pin parity fixtures, delete stub |
| wp1-fixtures | remove cross-fixture links (issue #10), so the explorer stops wandering |
| wp6-ui-shell | MazeSlot → real Maze swap |
| wp5-cli | goal-test decision, real engine wiring, AT5 |
| explorer-at | AT1–AT4 on real fixtures (stand-in for Codex), then G-23 golden CI |
| kiro-extras | G-24 hooks (.kiro/hooks/*.json v1), G-32 bugfix spec, G-34 trap-hunter agent |
| a11y-audit, wp7-maze | idle, available for P3 (dogfood/polish) |
| ds-review | first-pass review |

## Overnight plan (Hades asleep; product must be done by morning)
- hades-codex respawned via Herdr (codex harness, pane wT, worktree Kiroween26-wt/hades-codex, branch codex/review; sandbox workspace-write + network). Owns AT1–AT4 root cause with explorer-at + core, post-merge reviews, gate reviews.
- Reassigned idle workers: wp7-maze → G-30 polish (wp/wp10-polish), a11y-audit → G-31 dogfood (wp/wp11-dogfood), wp6-ui-shell → export download + judge tour (wp/wp6-p3), wp1-fixtures → G-42 docs + README draft (wp/wp9-docs).
- Codex hooks-trust dialog on start: closed with Esc (hooks left untrusted); re-prompt after.

## Teammate (MuditxGarg / mate-kiro) is active
- Claimed G-14 (PR #69, real kiro-cli + Playwright MCP evidence; needs commit trailers), G-37 (separate repo), G-38 backwards-wisp (Kiro spec mode, maze/rect), G-39 (real Kiro session over #63's hooks/agent/bugfix spec), G-41 write-up. Merge #63 ASAP for G-39.

## Gotchas
- Commit trailers: Goal/Agent/Built-With MUST be in the final paragraph together with Co-Authored-By (no blank line between); put any 'Approved:' or notes paragraph BEFORE them. 64 early orchestrator commits are unparseable (check-provenance warns); can't rewrite history.
- E2E ports collide between agents: orchestrator verifies with `E2E_FIXTURES_PORT=47273 E2E_WEB_PORT=47274 pnpm verify:p1`.
- `agentintercom inbox` returns max 100 and defaults to 20: use `--limit 100` (watch.sh does).
- Playwright e2e: always start its own server (root test:e2e sets CI=1); other workers' preview servers sit on 4173/4174.
- Kiro hook format: `.kiro/hooks/<name>.json`, `{"version":"v1","hooks":[{name,trigger:"PostFileSave",matcher(regex),action:{type:"command",command}}]}`.

## Next
P2 exit once AT1–AT5 are green and golden traces are bundled → Phase 2 PR. Then P3: wp10-polish, wp11-dogfood, deployed-URL ATs.
