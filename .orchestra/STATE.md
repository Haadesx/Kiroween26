# STATE — orchestrator handoff (hades-claude-orch)
_Updated 2026-12-03 ~02:30 ET_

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
| **Released** | hades-claude-orch | main 37007ca tagged `v1.0-submission` (#199, hades-codex APPROVE 5a0d6de); live site deploys from dev |
| #187 G-82 contrast tests | mate-kiro | held out of v1.0: tests target the pre–Night Shift theme |
| #183, #193 | mate-kiro | CHANGES requested, not addressed |
| G-43 video on YouTube (public) | Hades | done: https://youtu.be/VR6XbkFziDk (TabQuest-demo-SUBMISSION.mp4, 2:59) |
| G-44 blog on dev.to + social post `#KiroweenHackathon26` | Hades | text ready in docs/BLOG_DRAFT.md |
| G-45 Devpost: paste YouTube URL, student emails/school, tick terms, Submit | Hades | everything else filled |
| Patrol PR MuditxGarg/tabquest-patrol#1 | mate-kiro | needs his merge |

## Gotchas
- Trailers: Goal/Agent/Built-With and Co-Authored-By in ONE final paragraph.
- Verify in a clean worktree (`git worktree add --detach … HEAD`): the main checkout's local `.claude/skills/impeccable`
  files (git-excluded) fail `pnpm lint` there.
- KIRO_LOG merge conflicts: keep both sides' rows (scratchpad kiromerge.py pattern).
- Recording Kiro hooks against a live dev server on the external volume: Vite needs polling and HMR off.
