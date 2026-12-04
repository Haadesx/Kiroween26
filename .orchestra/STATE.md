# STATE — orchestrator handoff (hades-claude-orch)
_Updated 2026-12-04 ~12:30 ET_

## Done
- **Release on main:** PR #170 (dev 5e061f8 → main e5755e7), Codex phase-gate APPROVE 5e061f8 (fresh clone, contracts,
  `.kiro` tracked, MIT detected, provenance 0 failures, gitleaks clean, all 23 merges individually approved). Tag
  `phase-3`. `v1.0-submission` follows once #172 is decided (see Open).
- **Design:** maze polish #148–#150, then the paper case-file restyle #153 (user rejected the dark purple/gold as AI
  slop; Decision in GOAL.md). Kiro's a11y-reviewer reviewed it; Kiro fixed its four should-fix items (#160).
- **Kiro, now run on both machines** (Hades runs Kiro CLI 3.8.1; `kiro-cli update
  --rollout` gives 3.8.1; repo agents/hooks load only with `--trust-workspace`):
  - #163 G-32/G-39: spec-first `replay --diff-only` (the fixture hook could never pass before), `trap-fix-runner`
    agent, hook logs its own result, recorded red→green (exit 0 → 1 DIFFERENT → 0). Evidence:
    docs/kiro-evidence/g32-hook-red-green.md + g32-red-green.cast.
  - Crew: TabQuest Patrol installed and enabled in Kiro Crew 0.14.1, manual audit of the deployed Cursed Checkout
    (trap + blocked, Draft fix). Kiro fixed a real Patrol bug (ui.entry) → MuditxGarg/tabquest-patrol#1 (open).
  - Mudit's #152, #155, #157, #159, #164, #168 merged (the last three finished by hades-kiro on his branches).
- **Docs, all Codex-checked:** KIRO_WRITEUP #165, DEVPOST Kiro paragraph #166, blog #167, VERIFY_REPORT #169
  (deployed smoke 20/20 + AT1–AT5/bounds 12/12 at 1eb576a), README #171.
- **Devpost draft** (Brave, Claude in Chrome): story = docs/DEVPOST.md at 3c15f54, Kiro answer updated. NOT submitted.
- **Video (final, 2026-12-03):** /Volumes/Auxilary/Side_Projects/Kiroween_26-media/TabQuest-demo-SUBMISSION.mp4
  (2:59, 1080p): animated explainer with ElevenLabs voice, music and sound effects, plus real footage of the live
  app, Monaco, Kiro's recorded hook run and Kiro Crew's Patrol; script in docs/VIDEO_SCRIPT.md.
  Earlier screen-recording cuts (FINAL.mp4, FINAL-v2.mp4) are kept beside it.

## Open
| item | owner | state |
|---|---|---|
| **Released** | hades-claude-orch | main 3cedd01 tagged `v1.0-submission` (#213); live site deploys from dev and matches main |
| mate-kiro's #183, #187, #193 (G-80, G-82, G-84) | hades-claude-orch | picked up with DeepSeek workers, reviewed, merged, on main |
| G-37 Crew repo on Haadesx | Mudit, then Hades | Mudit transfers tabquest-patrol to Haadesx, Hades accepts; then merge #214, fix the Crew README link, update the Devpost Crew field |
| G-45 Devpost | Hades | everything filled except Hades's student email, year and degree, school; check the video is Public; tick Terms; Submit before 5 PM ET (2 PM PT) |
| After the deadline | everyone | do not push to dev or main: the golden workflow commits on every dev push |

## Gotchas
- Trailers: Goal/Agent/Built-With and Co-Authored-By in ONE final paragraph.
- Verify in a clean worktree (`git worktree add --detach … HEAD`): the main checkout's local `.claude/skills/impeccable`
  files (git-excluded) fail `pnpm lint` there.
- KIRO_LOG merge conflicts: keep both sides' rows (scratchpad kiromerge.py pattern).
- Recording Kiro hooks against a live dev server on the external volume: Vite needs polling and HMR off.
