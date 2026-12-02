# STATE — orchestrator handoff (hades-claude-orch)
_Updated 2026-12-02 ~16:00 ET_

## Done
- **Phase 1 + 2 on main**, tagged `phase-1` and `phase-2` (22bc1b4). dev is ahead with everything below. Integrated verify:p1 is green at fb2af64+ (core 52, explorer 91, web 254, cli 49, fixtures e2e 12, web e2e 45).
- **Adversarial round (critique + engineering review), all merged:**
  - Judge UX: #100 (hero strip, autoplay, tour), #101 (fixtures), #102 (README/DEVPOST/VIDEO_SCRIPT), #105, #106 (maze legibility).
  - Correctness: #107 (codegen guard), #108 (**trap classifier rewrite**, reachability rule, GOAL Decision c559718; 4 independent verification rounds), #109 (exit 3 = inconclusive, task validation, shadow/iframe boundaries), #136 (restored "a focus loop isn't a trap if you can leave").
  - Dogfood (#96, closed): #134 (reduced motion + scope out the embedded fixture iframe; about 110–150 s of 300 s). Lint follow-up fb2af64.
- **Teammate (mate-kiro), merged:** #110, #115, #116, #117, #121, #124, #126, #127, #131, #132, #133, #135, #139. check-provenance: 0 failures, 53 Kiro commits.
- **Video b-roll:** 8 silent clips in /Volumes/Auxilary/Side_Projects/Kiroween_26-media/broll/ (README.txt there). Recorded before #108/#134; the UI is unchanged visually.

## Open
| item | owner | state |
|---|---|---|
| G-32 + G-39: Kiro IDE red→green hook run of cursed-checkout-trap-fix (brief: issue #99) | mate-kiro | not done yet; the on-camera Kiro moment |
| G-41 KIRO_WRITEUP (#92) | mate-kiro | draft; updated after each merge |
| G-37/G-55 TabQuest Patrol (separate repo) | mate-kiro | built / v1.1 in progress |
| #103 backwards-wisp false hint on scroll | open | not fixed; documented workaround in fixtures |
| G-43 video, G-44 blog/social, G-45 Devpost | Hades | pre-filled in docs/HUMAN_ACTIONS.md, docs/VIDEO_SCRIPT.md |
| Phase 3 PR + tag, then G-46 `v1.0-submission` | hades-claude-orch | after G-32/G-41; re-run the deployed AT suite on the final dev first. Freeze Thu Dec 3 18:00 ET |

## Workers (Herdr `tabquest`)
OpenCode/DeepSeek: wp1-fixtures, wp6-ui-shell, wp7-maze, a11y-audit, ds-review, explorer-at, kiro-extras (all idle). hades-codex = the gate (`[hades-codex] APPROVE <sha>`). Codex can't approve its own PRs: use an independent Opus adversarial verifier plus an integration run.

## Gotchas
- Commit trailers: Goal/Agent/Built-With MUST be in the final paragraph together with Co-Authored-By (no blank line between); put any 'Approved:' or notes paragraph BEFORE them. 64 early orchestrator commits are unparseable (check-provenance warns); can't rewrite history.
- E2E ports collide between agents: orchestrator verifies with `E2E_FIXTURES_PORT=47273 E2E_WEB_PORT=47274 pnpm verify:p1`.
- `agentintercom inbox` returns max 100 and defaults to 20: use `--limit 100` (watch.sh does).
- Playwright e2e: always start its own server (root test:e2e sets CI=1); other workers' preview servers sit on 4173/4174.
- Kiro hook format: `.kiro/hooks/<name>.json`, `{"version":"v1","hooks":[{name,trigger:"PostFileSave",matcher(regex),action:{type:"command",command}}]}`.

## Next
Merge the teammate's G-41 / G-32 / G-39 PRs on Codex APPROVE, then the Phase 3 PR (dev → main) and tag. P4: final README pass, re-run the deployed AT suite on the final dev, the dev → main merge, tag `v1.0-submission`.
