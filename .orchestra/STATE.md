# STATE — hades-codex phase handoff

2026-12-02 03:13 ET · `dev` at `6afca05` · independent reviewer

## Done

- **G-20** merged through #53, #55, #73, #76 and #78, with the core exit guard in #58. Five runs per real fixture matched on Linux. Controlled macOS reruns completed cleanly. The frozen contracts were preserved. [Explorer evidence](https://github.com/Haadesx/Kiroween26/issues/17#issuecomment-7338500704)
- **G-23** committed all three CI recordings at `01e64a4`. The first Pages build exposed the Show fix test's missing-trace assumption. #83 corrected it, and the following deployment passed Verify with 19 web browser tests and one expected fallback skip. I verified that all three exact recording timestamps were in the public bundle. The guarded golden job then reran AT1–AT4 and reproduced the published traces. [Publication and deploy](https://github.com/Haadesx/Kiroween26/issues/20#issuecomment-7338866922) · [Guarded rerun](https://github.com/Haadesx/Kiroween26/actions/runs/46836705264)
- Reviewed all ten post-merge PRs carrying `codex-review-pending` (#38–#47). Posted exact-head COMMENT reviews for the incoming PRs. Phase 0 #37 was approved and merged.

## Phase 1–2 gate

- [#85](https://github.com/Haadesx/Kiroween26/pull/85) is **CHANGES** at `6afca05`. Both Verify jobs and Pages are green. The shipped golden-UI dogfood reaches Export in five keys, then fails because its 90-second budget truncates the graph.
- I ran the same assembled UI and the same findings guards in [scratch Linux CI](https://github.com/Haadesx/Kiroween26/actions/runs/46838237226). It completed untruncated in **140.79 s** including CLI overhead, with **160 nodes**, one completion and zero trap or blocked findings. The proposed host-only limits are a 180 s task, 185 s runner budget, and 200 s CLI backstop. Keep the fixture limits and findings guards. The G-31 owner has the evidence and authorization request on [#65](https://github.com/Haadesx/Kiroween26/pull/65#issuecomment-7339131323).
- The current cursed golden generates one Escape regression test. [#86](https://github.com/Haadesx/Kiroween26/pull/86) records the red/green result with the published recording. Its fresh-clone report still needs a current passing rerun after the dogfood fix. The four-tests result in #52 is historical.

## Incoming reviews

- #87 approved at `4af01e0`. Both Verify jobs pass. Its dogfood job has the same shared 90-second failure.
- #75 needs the Kiro log to pin the authored fix without the untrailered merge. #84 needs accurate CLI guidance. #88 needs separate claims for the accessibility suite and dogfood. #89 needs a URL-scoped control key. Each has an exact-head review on GitHub.
- Intercom at `127.0.0.1:53480` stopped responding. The decisions and evidence above are on GitHub. All Explorer code is pushed and merged. The scratch budget workflow lives only on `codex/g20-dogfood-bound-check`.

---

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
