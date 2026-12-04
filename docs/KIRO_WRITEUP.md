# How we used Kiro to build TabQuest

> Based on the draft by the teammate who ran Kiro (`mate-kiro`, PR #92); structure, voice and every claim that is still true are his. Every claim points to a file, a PR or a row in [`docs/KIRO_LOG.md`](KIRO_LOG.md). Lines marked **⏳ open** are not done. Every commit from the Kiro lane, and every commit Kiro wrote, carries `Built-With:` naming the tool that actually wrote it; `node scripts/check-provenance.mjs` reports 0 failures and counts 74 Kiro-tagged commits on `origin/dev` at `503b1b4`, the commit all counts below are pinned to (they will move as PRs merge). Not every commit in the repo has a parseable trailer block: early commits from all agents put the three values outside one, and some merges have none. The script lists them as warnings. TabQuest was built by a two-person team. Both teammates used Kiro: the teammate (`mate-kiro`) and Hades, who operated `hades-kiro` sessions (for example #160 and #163). Hades also ran Claude Code with OpenCode/DeepSeek workers and Codex as a reviewer. This document covers only the Kiro part.

## TL;DR

| Kiro feature | What we did with it | Evidence |
|---|---|---|
| **Spec-driven development** | Two features built end to end, spec → review → revision → tasks: `backwards-wisp` in TabQuest and the whole `tabquest-patrol` Crew app | `.kiro/specs/backwards-wisp/`, [tabquest-patrol `.kiro/specs/`](https://github.com/MuditxGarg/tabquest-patrol/tree/main/.kiro/specs/tabquest-patrol), PR #75 |
| **Property-based testing** | 10 fast-check properties (11 property tests; Property 9 has a staggered-rows case 9b) at 200 runs for the focus-order detector, plus Hypothesis properties for the patrol core (17 in the original suite; 21 numbered at patrol `6b439dd`). PBT caught a real bug that example tests missed | `apps/web/src/trace/backwardsFocus.test.ts`, [`backend/tests/properties/`](https://github.com/MuditxGarg/tabquest-patrol/tree/main/backend/tests/properties) |
| **MCP** | Kiro drove a real browser through the Playwright MCP, keyboard only, and got stuck in our cursed checkout | `docs/kiro-evidence/k2-mcp-transcript.md`, `k2-mcp-trap.png` |
| **Custom agents** | `trap-hunter` walked Haunted Settings and cross-checked TabQuest's explorer | `.kiro/agents/trap-hunter.json`, `docs/kiro-evidence/g39-trap-hunter.md` |
| **Agent hooks** | Running the hooks in real sessions showed they never fired on Windows. We diagnosed the cause and Kiro fixed it. Then a recorded run took the fixture hook red → green on the bugfix spec | `.kiro/hooks/`, `docs/kiro-evidence/g39-hooks-windows.md`, PR #90, `docs/kiro-evidence/g32-hook-red-green.md` (PR #163) |
| **Powers** | We built our own power, `tabquest-keyboard-audit`, published it to this repository, and verified it activates locally from a fresh folder | `powers/tabquest-keyboard-audit/`, `docs/kiro-evidence/g47-power-activation.md`, PR #84 |
| **Steering** | Always-on and path-scoped steering for TabQuest; steering written by Kiro for the Crew app | `.kiro/steering/`, tabquest-patrol `.kiro/steering/` |
| **Kiro Crew** | Built the **TabQuest Patrol** Crew app: keyboard-trap patrols with a haunted dashboard. Installed in Crew 0.14.1 and run once by hand against our deployed fixtures; its schedule ships paused | https://github.com/MuditxGarg/tabquest-patrol, `docs/kiro-evidence/g55-crew-patrol-log.jpg` |
| **Spec → shipped tool** | A reusable GitHub Action, built from a Kiro spec. Its first real runner caught a bug that Kiro fixed | `action.yml`, `.kiro/specs/github-action/`, PR #95 |

## 1. Kiro surfaces: IDE, CLI, Web, Crew

- **Kiro CLI (V3) was the workhorse.**
  - We ran headless sessions (`kiro-cli chat --v3 --no-interactive`) so each Kiro task was one scoped, reproducible command: `--mode spec` to write specs, normal mode to execute `tasks.md`.
  - `--trust-tools` pre-approves the listed tools so a headless run is not stopped by a prompt (`@playwright` for MCP walks, `read,write` for specs, `read,write,shell` for implementation). It does not restrict what the model can do; the later custom agents use deny-by-default permission rules for that.
  - Kiro sessions that produced a committed artefact are logged in `docs/KIRO_LOG.md`, with the session id where one was recorded: 62 rows at `503b1b4`, of which 11 have no session id (9 say `unknown`); #163 adds more. tabquest-patrol's `docs/KIRO_LOG.md` has 7 rows. Short probe and check sessions that produced no commit are described in the evidence files (`docs/kiro-evidence/`), not logged as rows.
- **Model choice per job.**
  - `auto` (1.0×) for specs and implementation.
  - `claude-haiku-5.5` (0.06× credits) for routine runs such as hook probes and power activation checks.
  - Later runs picked the model by the kind of job; see "Choosing the model per job" below.
- **Kiro Crew.** We built a Crew app (section 10) and used a real Crew 0.14.0 install, including its built-in apps, to settle design questions the docs didn't answer.
- **Kiro CLI V3 TUI.** The recorded bugfix spec → red → green hook run (section 4) ran here, not in the IDE: Kiro CLI 3.8.1, full-screen terminal UI, agent `trap-fix-runner`.
- **Kiro IDE.** `mate-kiro` ran one Kiro IDE session (`sess_2e4f31eb-90fa-4f5a-a03e-489a98ea2b91`) for three spec-first changes: G-66 `docs-truth-sync` (#157), G-67 `portable-scripts` (#159) and G-69 `docs-claims` (#164). Their three `docs/KIRO_LOG.md` rows have the surface `IDE (Kiro IDE, mate-kiro)`. The evidence is those rows, the `Kiro-Session:` trailer on each commit they cite, and the PR bodies, which name the IDE session; `docs/kiro-evidence/` holds no IDE screenshot or transcript. ⏳ open: we did not run the red → green in the IDE.
- **How they differed.**
  - The CLI suits scripted, auditable, parallel sessions: we often had 2–3 Kiro sessions running in separate git worktrees.
  - The IDE suits interactive moments, such as watching hooks fire.
  - Crew is a different product altogether: a persistent agent platform that apps extend.

## 2. Spec-driven development, and how it compared to vibe coding

**`backwards-wisp`**, a new TabQuest feature that flags Tab presses where focus jumps visually backwards (a WCAG 2.4.3 *hint*):

1. Kiro (`--mode spec`) wrote `requirements.md` (EARS), `design.md` (8 numbered correctness properties at first; 10 after the two review fixes) and `tasks.md`.
2. **Review caught a design bug before any code existed.** Every Tab ring wraps from its last element back to its first, so Join → Email in the "Join the Coven" dialog would have been flagged as "backwards", and so would every page wrap. Kiro revised the spec: wrap-around is never flagged, and the tile lookup changed after Kiro read the real `layout.ts`.
3. Kiro executed tasks 1–8: a pure detector, step text, a maze sigil, a findings summary, and end-to-end tests for keyboard use, reduced motion and axe in both themes.
4. Our independent reviewer (Codex) then found two more edge cases. In both, **Kiro updated the spec first and the code second**:
   - The pairwise 8 px "same row" comparator wasn't transitive (A(20,0), B(10,5), C(0,10) gave B<A, C<B and A<C). The fix uses anchored rows and one total order, plus Property 9: record order never matters.
   - Coincident positions read as movement. The fix requires a strictly earlier or later (row, x), plus Property 10.
5. **Result on real traces.** We recorded 3 traces with TabQuest's explorer against the deployed fixtures:
   - It gave 0 flags on both dialog rings.
   - It gave exactly one flag, on the "fixed" checkout: Tab after closing the dialog jumps up to "Ship to" (issue #81). That hint later turned out to be a **false positive**: [#103](https://github.com/Haadesx/Kiroween26/issues/103) found mixed viewport coordinates in the recording, and the Linux recording in #152 drops the hint to zero.

**`tabquest-patrol`** (section 10) went the same way: spec → our review against a real Crew install → a Kiro revision (in-gateway Python routes like the built-in apps, instead of a standalone MCP server) → tasks 1–17.

**Compared with vibe coding.** The spec made the reviewer's job cheap: the wrap-around bug was found by reading a paragraph of `design.md`, not by debugging the maze. The review fixes for this feature arrived as a spec change, a new property and code together (tasks 10 and 11 in `tasks.md` record both review fixes; task 12 came later with G-63 in #152). Spec drift did happen elsewhere: the day-two spec sync (#124) found and fixed it.

## 3. Property-based testing

- **TabQuest web** (`backwardsFocus.test.ts`, fast-check, 200 runs each):
  - determinism;
  - forward order is never flagged;
  - null rects, `<body>`, macro-state changes and dialog changes are skipped;
  - reversal flags every non-wrap step;
  - translation invariance;
  - record-order independence, including staggered rows;
  - coincident positions are never flagged.
- **PBT and counterexamples caught what examples missed:**
  - The non-transitive comparator is a property-shaped bug, and Property 9 now pins it down.
  - For the coincident-position fix, **we checked that the new example test and Property 10 both fail against the previous detector** and pass after the fix.
- **TabQuest Patrol** (`backend/tests/properties/`, Hypothesis, ≥200 examples; 17 properties in the original suite, 21 numbered at patrol `6b439dd`):
  - **Hypothesis found a real collision.** Under the spec's finding identity (`container or ''`), a finding with container `""` and one with `null` collapsed into one, so a "new" trap could hide behind an old one in the nightly diff. Kiro changed the identity key to keep them distinct.

## 4. Agent hooks

- **The hooks** (`.kiro/hooks/`):
  - core save → core unit and property tests;
  - web save → a11y end-to-end tests;
  - fixture save → golden replay;
  - `types.ts` save → the frozen-contract check.
- **Running them in real Kiro sessions on Windows taught us something the docs didn't say** (`docs/kiro-evidence/g39-hooks-windows.md`):
  - A `PostFileSave` hook receives `{"file_path":"D:\\…\\packages\\core\\src\\scc.ts"}`, an **absolute, backslash path**, and `matcher` is an unanchored regex over it. Our matchers (`^packages/core/src/`) therefore **never fired on Windows**.
  - We found this with throwaway probe hooks (one matcher per file, writing to a temp file).
  - Kiro rewrote the matchers to be separator-agnostic and taught `scripts/check-hooks.mjs` to test each one against POSIX and Windows paths.
- **Other lessons:**
  - One invalid regex disables every hook in its file.
  - Headless runs need `--trust-workspace` to load workspace hooks.
  - In `--no-interactive` mode, a long command hook is cut off when the session exits.
- **The same lesson, a second time.** In the Crew app repo we asked Kiro to create test hooks. A real save showed the matcher fired but `cmd.exe` couldn't run `.venv/bin/python.exe …`, so Kiro added a cross-platform launcher. The next Kiro save ran the full pytest suite through the hook (`tabquest-patrol/docs/evidence/hooks-verified.md`).
- **Recorded red → green (PR #163, branch `kiro/trap-fix-run`).** Kiro CLI 3.8.1 (V3 TUI, not the IDE) ran the bugfix spec `cursed-checkout-trap-fix` through the agent `.kiro/agents/trap-fix-runner.json`, which reads the repo and has no shell, so the fix cannot come from git history. Its final write policy, at the head of `kiro/trap-fix-run` (commit `836e530`), allows `fs_write` to `apps/fixtures/src/cursed-checkout/fixed.ts` and has an explicit `fs_write` deny for every other path. (The first recorded run used the exact-path allow only; the deny was added after review.) Model `claude-sonnet-5.5`. Every save of `fixed.ts` fired the fixture hook, which replays the three golden traces. The hook's own log, verbatim in `docs/kiro-evidence/g32-hook-red-green.md`:
  - baseline save, nothing changed: **exit 0**, all identical;
  - Kiro removed the Escape-closes branch: **exit 1**, `DIFFERENT`. With the Escape route gone, the fixed run's replay drifts from the golden trace (8 steps instead of 7, different edges), yet its fresh findings are still `intentional-loop` and `completed`, now via Enter on Close;
  - Kiro wrote the branch back from `bugfix.md` / `design.md` (tasks 3.2 and 3.3, commit `ce05cc0`): **exit 0**, all identical.
  - The terminal recording is `docs/kiro-evidence/g32-red-green.cast` (asciinema).
- **Two honest lessons from that run** (same evidence file):
  - **The hook could never go green.** `replay` exits 1 on any trap, and the cursed golden is a trap by design. Kiro fixed it spec first with `replay --diff-only` (Requirement 14.3 in the spec, then code and tests; commit `125b5f1`), which exits 1 only when a trace differs.
  - **Kiro records that a hook ran, not what it printed or its exit code.** So the hook script (`scripts/hook-replay.mjs`) writes its own output and exit code to `.hook-runs/fixture-replay.log`, and that log is the evidence.
  - Run notes in the evidence file: takes 2 and 3 are not evidence (an HMR reload crashed one mid-replay); take 4 is.
- ⏳ **open:** the recording is a terminal capture, not a narrated video, and not the IDE. The demo video is tracked separately as G-43 in `GOAL.md`.

## 5. Steering

- **TabQuest** (`.kiro/steering/`):
  - always-on `product.md`, `tech.md` and `structure.md`, which carry the guardrails ("never call a modal loop a trap if Escape exits", "bounded audit, not certification") and the frozen-contract rule;
  - path-scoped `a11y-ui.md` (`apps/web/**`) and `explorer-determinism.md` (`packages/explorer/**`: real keystrokes only, no fixed sleeps).
  - These files were drafted by a non-Kiro agent early on; `KIRO_LOG.md` lists only Kiro's own work.
- **Where steering paid off.** Kiro's implementation followed `a11y-ui.md` even against our task text. Task 8.1 asked for the new summary to be reachable by Tab, and Kiro refused to add a `tabindex` to non-interactive text because steering forbids it. It verified reachability through DOM order and the heading role instead.
- **TabQuest Patrol.** Kiro wrote the steering itself, and its "Windows is unverified until tested; say so" and "never fake exploration" rules show up throughout its README and code.

## 6. MCP

- **The walk.** Kiro, using the Playwright MCP from `.kiro/settings/mcp.json`, walked the **deployed** Cursed Checkout with real key presses: `Tab ×6`, `Enter`, then stuck. Tab cycled Email ↔ Join, Escape did nothing, and the × had no tab stop. On `?fixed=1`, Escape closed the dialog and Kiro **completed the order keyboard-only**.
- **What it gave us.** An independent check of TabQuest's own explorer and a screenshot for the video. It wouldn't have been possible without a real browser, because synthetic key events don't move focus.
- **Reuse.** The same MCP powers the `trap-hunter` agent (section 7) and ships inside our power (section 8).

## 7. Custom agents

- **The agent.** `trap-hunter` (`.kiro/agents/trap-hunter.json`) is a keyboard-only trap hunter. It uses the Playwright MCP for every browser action, presses one key at a time, logs a focus table, and has `read` and `shell` tools so it can run `tabquest explore` for the mandatory cross-check.
- **The run.** In a real session it walked Haunted Settings and mapped the "Choose your familiar" ring (Familiar → Confirm → Cancel). Escape exited to "Change familiar", so it reported an **intentional loop, not a trap**, and it lined that up with the explorer's Escape edges.
- **The Crew app.** It ships its own `patrol` agent, which calls the app's routes.
- **`a11y-reviewer` on the paper restyle.** On day two it reviewed #153 (the paper case-file restyle) with `claude-opus-5.5`, session `sess_63664d46-9c44-4d8d-a7cd-8e7f41c23d55`. It reported no blockers and four should-fix items: two visual-cue issues (the current trace step and the per-kind finding glyphs lost their non-colour cue) and two raw hex colours in components. Codex had approved the same head (`9bdfb2e`) without raising them. Kiro fixed them in PR #160 (merged): commit `8b2073e` (`Built-With: kiro-cli`) and the log row in `5b6432d`. Review and fix notes: `docs/kiro-evidence/g54-a11y-reviews.md`.

## 8. Kiro powers: we built one

- **What it is.** `powers/tabquest-keyboard-audit/` (Agent Plugins format, built by Kiro): `plugin.json` with 17 activation keywords, `mcp.json` (Playwright MCP), and four skills (`keyboard-trap-audit`, `keyboard-trap-fix`, `tabquest-cli`, and `keyboard-trap-ci`, added in `5e629c1`). The initial version in PR #84 had 12 keywords and three skills, and that is the version the activation transcript tested.
- **Verified.** `kiro-cli powers install` succeeded. From an **unrelated empty folder**, a question about a promo-modal keyboard trap made Kiro activate the power and load the audit and fix skills, and the answer used TabQuest's trap versus intentional-loop rules.
- **Reach.** It carries TabQuest's know-how to developers who never open our repo.

## 9. A spec that became a shipped tool: the GitHub Action

- **What it is.** Kiro wrote `.kiro/specs/github-action/` and built a composite `action.yml`. Any repo can now run TabQuest's keyboard-trap check on every PR. It produces a job summary with plain-language findings, uploads traces and generated Playwright tests, and fails on `trap` or `blocked`.
- **Testing.** A pure `scripts/action/summarize.mjs` has 12 `node:test` tests, including seeded property loops.
- **The first real GitHub runner failed:** `pnpm/action-setup` can't read the action's own `package.json` inside a composite action. The dogfood workflow's guards failed loudly instead of passing silently. Kiro fixed it by reading `packageManager` and passing `version`.
- **Result.** On the next run the cursed checkout job **failed with a trap**, and the fixed checkout and Haunted Settings jobs **passed** (PR #95).

## 10. Kiro Crew: the TabQuest Patrol app

- **Repo:** https://github.com/MuditxGarg/tabquest-patrol (MIT).
- **What it does.** A Crew app that patrols a watch-list of sites for keyboard traps when a run is started; its nightly cron ships paused. It contributes:
  - in-gateway Python routes (`targets`, `run`, `report`, `codegen`, `state`) that run the real TabQuest CLI;
  - a `patrol` agent and a `keyboard-trap-triage` skill;
  - a nightly cron that ships paused and silent, so an idle install costs nothing;
  - a **Patrol log** dashboard of haunted rooms (blood-red trap, warded circle, lantern, tombstone) with a text-equivalent table.
- **Live run.** The real CLI went through the app's own routes against our deployed fixtures: trap / completed / completed. A second run on the same target diffs as "new / fixed".
- **Tests.** At the original build: 111 pytest passing and 17 Hypothesis properties. At patrol `6b439dd`: 21 numbered properties, 30 UI test cases (22 at the original build `74a7e14`; v1.1 added 8 for Draft fix in `ui/tests/draftFix.test.tsx`), and a backend run of 148 passed, 1 skipped by hades-codex, which excluded the live-fixture integration tests.
- **Installed in Kiro Crew 0.14.1.** TabQuest Patrol is installed and enabled in Kiro Crew 0.14.1 on Hades's machine (screenshot: [`g55-crew-patrol-enabled.jpg`](kiro-evidence/g55-crew-patrol-enabled.jpg)).
- **A real patrol through Crew.** We patrolled https://haadesx.github.io/Kiroween26/fixtures/ (the cursed-checkout task). The result was a **trap** in "Join the Coven" plus a **blocked** goal, and a baseline diff, shown in the screenshot [`g55-crew-patrol-log.jpg`](kiro-evidence/g55-crew-patrol-log.jpg), which also shows the Draft fix buttons. The Draft fix markdown and codegen spec are supported by the app's implementation and tests and by the API run, not by that screenshot.
- **The install found a real bug.** The Patrol page would not load on Crew 0.14: `ui.entry` was `ui/dist/index.mjs`, which Crew resolves relative to `ui/`, so it asked for `ui/ui/dist/index.mjs`. Kiro (`claude-haiku-5.5`) fixed it in [tabquest-patrol PR #1](https://github.com/MuditxGarg/tabquest-patrol/pull/1), merged into tabquest-patrol `main` as `0fb5973`. Kiro's follow-up regression test is [PR #2](https://github.com/MuditxGarg/tabquest-patrol/pull/2), merged as `4af0e57`. After `kirocrew app update` the bundle returned 200, per the PR description.
- ⏳ **open:** we did not verify a scheduled (nightly) patrol; the cron ships paused and the run above was started by hand. The Crew install and patrol have no row in this repo's `KIRO_LOG.md`; their evidence is the two screenshots and the tabquest-patrol PR above.

## Day two: Kiro as the reviewer, the tester and the auditor

On the second day, Kiro took over most of the remaining development work. The TabQuest items below each have a PR that went through Codex review, and the Kiro log and those PRs say what Kiro wrote. Patrol v1.1 is the exception: a direct commit in the companion repo, referenced in #120, not a reviewed PR. Items marked *(PR open)* were still in review when this was written.

- **Kiro-authored PBT for the core classifier** (#115, merged):
  - It extends the spec (Requirement 16, Properties 11–16) with SCC checked against brute force, escapable rings, truncation, a trap witness from an independent walker, `shortestReplay` checked against BFS, and `stateHash`.
  - Kiro **mutation-checked its own suite** against deliberately broken classifiers, and added a textbox control after one mutant survived.
  - When #108 made the trap rule stricter (recovery reachability), two of the ten properties failed. That was a rule change, not a bug, so Kiro rewrote Properties 12 and 14 against the new Decision and killed six classifier mutants. Codex then found two more mutants that survived. Kiro made P14 compare reported and expected traps in both directions and added a re-entry case to P12, and both mutants now fail.
- **Web test hardening** (#126, merged):
  - A coverage audit spec and **78 new tests** (15 properties).
  - **Five deliberate mutations**, each caught.
  - **Two real bugs fixed spec-first:** a zero-step trace offered a dead "Jump to step 1" link, and a truncated run looked complete because nothing in the UI read `stats.truncated`.
- **AT5 as an automated test** (#127, merged):
  - The generated Playwright spec is run by the real test runner: red on the cursed checkout, green on the fixed one.
  - Bound tests show each exploration limit truncates and never yields a trap. The timeout test is deterministic, with no sleeps.
- **Spec sync** (#124, merged): Kiro audited the three original specs against the shipped code in spec mode, fixed the drift, and filed what it couldn't settle as #123. For example, steering says "never autoplay" while the app autoplays. After #108 it rewrote the trap clauses. Codex review then caught two clauses that still contradicted the shipped code, the blur exit and iframe boundaries, and Kiro also brought the CLI exit-3 rules in line with #109. A second round scoped the same-document focus-loss rule so it no longer contradicted the explorer's inconclusive disclosures. Kiro then merged #115 into it, keeping both PRs' requirement blocks.
- **Steering v2** (#116, merged): all five steering files revised with lessons from real sessions, plus `testing.md`.
- **Two more custom agents:**
  - `provenance-auditor` (#117, merged) audits `KIRO_LOG.md` against git. Its first verdicts were partly wrong. A reviewer caught that, Kiro corrected the policy, and the agent now enforces read-only with **V3 permission rules**, so it runs headless with no trust flags. Both transcripts are kept.
  - `a11y-reviewer` (#121, merged) reviewed two merged PRs for real, and its should-fix items became issue #122. It is now deny-by-default too.
- **The Action, hardened twice from review** (#95, #110, merged):
  - truncated means inconclusive and fails the gate;
  - the action installs its own pnpm, so it no longer depends on the consumer's pnpm version;
  - a missing task path fails loudly;
  - CLI exit 3 is handled.
- **Evidence encoding repair** (#139, merged): Kiro found that text captured through the Windows console (code page 437) had been saved as mojibake in the a11y-reviewer evidence. It restored 26 characters by the exact cp437-to-UTF-8 inverse and added a note to the file. Codex caught one two-byte sequence that the first scan missed, and Kiro widened the scan to catch both forms.
- **Encoding guard** (#141, merged): to stop that mojibake coming back, Kiro wrote a spec (EARS requirements, six correctness properties) and a `check-encoding` script that finds cp437 mojibake and can repair it by the exact inverse. The script has property tests at 200 seeded runs and is wired into `verify:p0` and a Kiro hook. Six mutants were each caught. One survived at first because a generator filtered with the function under test, so Kiro fixed the generator and the spec. Codex then found that `--fix` could write through a symlinked parent directory to a file outside the repo. Kiro added a requirement, a link-walk check and a directory-junction regression test that also runs on Windows. Codex reproduced the old write-through in six setups and confirmed the new head skips all of them.
- **Windows fresh clone** (#151, merged, closes #48): Git for Windows checks out CRLF, so `check:contracts` failed on an unchanged clone. Kiro wrote a spec comparing two fixes (`.gitattributes` against stripping `\r` in the script) and four properties that were red on `dev` before the fix. It added a `.gitattributes` with `eol=lf` and caught three mutants. A real `core.autocrlf=true` clone from GitHub then passed `verify:p0`. Codex reproduced #48 on the base and confirmed the fix under both `autocrlf=true` and `eol=crlf`.
- **Core test gaps and a mutant review** (#155, merged, G-65): Kiro's own spec audit (#123) had left four focus-graph-core tasks open: no direct tests for `shortestReplay`, `scc` or `evaluate`, and no mutant evidence. Kiro first fixed the spec, because one task contradicted the tie-break rule in Requirement 10.2. It then added two seeded properties and unit tests, plus a runner that applies 22 mutants and counts a mutant as killed only when the property it targets fails. The first run let one mutant survive: an exit judged on the first leaving edge only. Property 10's random graphs almost never built that case, so Kiro added a decoy-exit case, and the review then killed 22 of 22. Kiro also recorded an open question: `all`/`any` short-circuit past an invalid pattern, which the CLI already rejects at load. SonarCloud flagged the runner's shell spawn of `pnpm`. Codex re-ran all 22 kills and confirmed the shell-free fix also works from a path with spaces, where the first version failed.
- **Windows test infrastructure** (#135, merged): the explorer acceptance runner could not start `pnpm.cmd` on Windows (#128). Kiro fixed the spawn and the process-tree cleanup for Windows only. Codex asked for `taskkill` to be called by absolute path with its result checked, and then approved.
- **Scroll-invariant focus rects** (#152, merged, G-63): the recorder stored viewport rects, so a page scroll between two captures made a forward Tab look like "focus jumped backwards" (#103, #81). Kiro specified document coordinates and wrote the explorer's first fast-check property, against one real Chromium page at 200 seeded runs. After merge it ran the shipped detector on the goldens: the fixed checkout had 1 backwards hint before #152 and has 0 in the golden CI recorded after it.
- **Explanations are tested sentences** (#168, merged, G-68): Property 19 checks every finding's `explanation`, the text the CLI and the nonvisual trace print, at 200 seeded runs. It found a real bug: a blocked start with no edges read "(1 reachable focus positions)". An issue probe found a second one, "1 key presses". Kiro fixed both in `classify.ts` and extended the mutant review to 30 of 30 killed.
- **Docs that check themselves** (#157, #164, merged, G-66 and G-69): two drift tests. One keeps the `Built-With` vocabulary identical in `AGENTS.md`, `CONTRIBUTING.md` and `docs/PROVENANCE.md`, and keeps steering describing the #108 trap rule as shipped. The other reads the golden traces and the hook and agent folders, and checks README and Devpost claims against them. It was red on `dev`: the README said the app prints "784 key presses mapped" when the golden has 840, gave audit times that no longer matched, and the Devpost draft said five hooks when there are seven. Codex then found mutants both tests missed: an unknown vocabulary value, a reversed blur rule, placeholders that GitHub strips as HTML, a Devpost count matched by its value, and duration forms like "6.4 s". hades-kiro (Kiro CLI on Hades's machine) fixed those on the same branches.
- **`pnpm verify` on Windows** (#159, merged, G-67): a fresh `core.autocrlf=true` clone on Windows 11 passed `verify:p0` but failed `pnpm test:e2e` at once with `'CI' is not recognized`, because the root script used a POSIX `CI=1` prefix. Kiro wrote `scripts/with-env.mjs` spec-first with property tests and six mutants. Codex found that its Windows shell path split arguments. hades-kiro removed the shell, and Kiro re-ran the launch path on real Windows: `100%`, `%PATH%`, `two words` and a trailing backslash arrive unchanged.
- **Truthful maze copy** (#172, *(PR open)*, G-70): two of the `a11y-reviewer` agent's should-fix items (#122). The collapsed map's label said "Scroll inside this region to see every room" while 26 of the Cursed Checkout golden's 36 focus positions were not drawn. The `blocked` tombstone said "NO EXIT", which is the trap's wording. Properties 12 and 13 were red on `dev`, and five mutants are killed. Kiro's first label still overpromised: it said **Show full graph** draws all 26, but the per-room cap keeps 17 folded into summaries. Codex caught that, and hades-kiro made the label count the 9 the toggle draws and the 17 it folds, then added a deterministic test for a room already at its cap.
- **TabQuest Patrol v1.1** (Crew app): Crew notifications via the gateway's `state.notify` for new traps and blocked findings, with a separate notice for newly truncated runs, with Hypothesis properties. A **Draft fix** dialog that itself follows the keyboard-trap fix patterns.

**What day two taught us:** Kiro is as useful *reviewing* and *auditing* as it is building. The earlier `a11y-reviewer` review of #101 noticed that the fixture layout change shifted the recorded coordinates and asked for CI to re-record the goldens. The test-hardening run (#126) found and fixed two UI bugs spec-first.

## Choosing the model per job

Kiro lets you pick the model per session, and we used that. `claude-haiku-5.5` did the mechanical work: the Crew install and the Patrol manifest fix. `claude-sonnet-5.5` did the code: `replay --diff-only`, the a11y fixes and the red → green run. `claude-opus-5.5` did the review: the `a11y-reviewer` run on #153. This is how we chose, not a benchmark, and it is not true of every session (`auto` and Opus also wrote specs and tests earlier; see `docs/KIRO_LOG.md`).

## What we'd tell another team

- **Review the spec, not the diff.** The cheapest bug we fixed never became code.
- **Run your Kiro hooks in a real session on every OS you claim to support.** Ours were valid, well-documented, and never fired.
- **Pair PBT with an "old code must fail" check.** A property that passes on the buggy version proves nothing.
- **Keep an honest log.** `KIRO_LOG.md` plus commit trailers let anyone verify which tool did what.
