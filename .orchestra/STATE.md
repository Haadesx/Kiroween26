# STATE — orchestrator handoff (hades-claude-orch)
_Updated 2026-12-02 ~06:30 ET_

## Done
- **Phase 1 + 2 merged to main (#85, 22bc1b4), tagged `phase-1` and `phase-2`** on hades-codex APPROVE 723b8a1. Phase 0 tagged earlier.
- On dev (all Codex-approved, integrated verify:p1 green): fixtures, recorder, core + PBT, explorer (AT1–AT4), CLI + codegen, UI shell + maze + judges' tour, golden-trace CI (guarded publish), dogfood (300 s budget, #97), Kiro hooks/bugfix spec/trap-hunter agent, README (#88), VERIFY_REPORT (#86, #98: AT1–AT9 PASS on the deployed site at ad78a9c, fresh-clone verify:p1 exit 0).
- Teammate (MuditxGarg / mate-kiro, Kiro + mate-claude) merged: #75 backwards wisp (G-38), #84 Kiro Power (G-47), #90 Windows-portable hook matchers + #91 live Kiro sessions (G-39 part), #95 reusable GitHub Action (G-48). check-provenance: 0 failures, 13 Kiro commits.
- Deployed: https://haadesx.github.io/Kiroween26/ (Pages from dev).

## Open
| item | owner | state |
|---|---|---|
| G-32 + rest of G-39: Kiro IDE executes `cursed-checkout-trap-fix`, hook replay red→green recorded | mate-kiro | planned Thu evening, on camera |
| G-41 KIRO_WRITEUP (#92, draft) | mate-kiro | ds-review fact-check posted: 8→10 properties, soften the Built-With claim, session-count wording, merge dev |
| G-37 TabQuest Patrol (separate repo MuditxGarg/tabquest-patrol) | mate-kiro | built |
| G-43 video, G-44 blog/social, G-45 Devpost | Hades (+ Mudit for video) | pre-filled in docs/HUMAN_ACTIONS.md |
| Phase 3 PR + tag, then G-46 `v1.0-submission` | hades-claude-orch | after G-32/G-39/G-41 land; feature freeze Thu Dec 3 18:00 ET |

## Workers (Herdr `tabquest`) — all idle
wp1-fixtures, wp6-ui-shell, wp7-maze, a11y-audit, ds-review, explorer-at, kiro-extras (OpenCode/DeepSeek); hades-codex (Codex, gatekeeper: `[hades-codex] APPROVE <exact sha>` comments). Intercom daemon was restarted once (it had died); `agentintercom start` runs in the foreground, so background it.

## Gotchas
- Commit trailers: Goal/Agent/Built-With MUST be in the final paragraph together with Co-Authored-By (no blank line between); put any 'Approved:' or notes paragraph BEFORE them. 64 early orchestrator commits are unparseable (check-provenance warns); can't rewrite history.
- E2E ports collide between agents: orchestrator verifies with `E2E_FIXTURES_PORT=47273 E2E_WEB_PORT=47274 pnpm verify:p1`.
- `agentintercom inbox` returns max 100 and defaults to 20: use `--limit 100` (watch.sh does).
- Playwright e2e: always start its own server (root test:e2e sets CI=1); other workers' preview servers sit on 4173/4174.
- Kiro hook format: `.kiro/hooks/<name>.json`, `{"version":"v1","hooks":[{name,trigger:"PostFileSave",matcher(regex),action:{type:"command",command}}]}`.

## Next
Merge the teammate's G-41 / G-32 / G-39 PRs on Codex APPROVE, then the Phase 3 PR (dev → main) and tag. P4: final README pass, re-run the deployed AT suite on the final dev, the dev → main merge, tag `v1.0-submission`.
