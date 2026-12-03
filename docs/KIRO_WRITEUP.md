# How we used Kiro to build TabQuest

> **Draft (G-41).** Every claim points to a file, a PR or a row in [`docs/KIRO_LOG.md`](KIRO_LOG.md). Lines marked **⏳ pending** are planned but not done yet, and we will delete any of them that doesn't happen. Provenance is honest by design. Every commit from the Kiro lane, and every commit Kiro wrote, carries `Built-With:` naming the tool that actually wrote it; `node scripts/check-provenance.mjs` reports 0 failures and counts 14 Kiro-authored commits. Not every commit in the repo has a parseable trailer block: early commits from all agents put the three values outside one, and some merges have none. The script lists them as warnings. TabQuest was built by a two-person team. One person ran Kiro. The other ran Claude Code with OpenCode/DeepSeek workers and Codex as a reviewer. This document covers only the Kiro part.

## TL;DR

| Kiro feature | What we did with it | Evidence |
|---|---|---|
| **Spec-driven development** | Two features built end to end, spec → review → revision → tasks: `backwards-wisp` in TabQuest and the whole `tabquest-patrol` Crew app | `.kiro/specs/backwards-wisp/`, [tabquest-patrol `.kiro/specs/`](https://github.com/MuditxGarg/tabquest-patrol/tree/main/.kiro/specs/tabquest-patrol), PR #75 |
| **Property-based testing** | 10 fast-check properties (11 property tests; Property 9 has a staggered-rows case 9b) at 200 runs for the focus-order detector, plus 17 Hypothesis properties for the patrol core. PBT caught a real bug that example tests missed | `apps/web/src/trace/backwardsFocus.test.ts`, [`backend/tests/properties/`](https://github.com/MuditxGarg/tabquest-patrol/tree/main/backend/tests/properties) |
| **MCP** | Kiro drove a real browser through the Playwright MCP, keyboard only, and got stuck in our cursed checkout | `docs/kiro-evidence/k2-mcp-transcript.md`, `k2-mcp-trap.png` |
| **Custom agents** | `trap-hunter` walked Haunted Settings and cross-checked TabQuest's explorer | `.kiro/agents/trap-hunter.json`, `docs/kiro-evidence/g39-trap-hunter.md` |
| **Agent hooks** | Running the hooks in real sessions showed they never fired on Windows. We diagnosed the cause and Kiro fixed it | `.kiro/hooks/`, `docs/kiro-evidence/g39-hooks-windows.md`, PR #90 |
| **Powers** | We built and published our own power, `tabquest-keyboard-audit`, and verified it activates in a fresh folder | `powers/tabquest-keyboard-audit/`, `docs/kiro-evidence/g47-power-activation.md`, PR #84 |
| **Steering** | Always-on and path-scoped steering for TabQuest; steering written by Kiro for the Crew app | `.kiro/steering/`, tabquest-patrol `.kiro/steering/` |
| **Kiro Crew** | Built the **TabQuest Patrol** Crew app: nightly keyboard-trap patrols with a haunted dashboard | https://github.com/MuditxGarg/tabquest-patrol |
| **Spec → shipped tool** | A reusable GitHub Action, built from a Kiro spec. Its first real runner caught a bug that Kiro fixed | `action.yml`, `.kiro/specs/github-action/`, PR #95 |

## 1. Kiro surfaces: IDE, CLI, Web, Crew

- **Kiro CLI (V3) was the workhorse.**
  - We ran headless sessions (`kiro-cli chat --v3 --no-interactive`) so each Kiro task was one scoped, reproducible command: `--mode spec` to write specs, normal mode to execute `tasks.md`.
  - `--trust-tools` kept every run to the capabilities it needed (`@playwright` for MCP walks, `read,write` for specs, `read,write,shell` for implementation).
  - Every Kiro session that produced a committed artefact is logged with its session id: 14 in TabQuest's `docs/KIRO_LOG.md` and 7 in tabquest-patrol's `docs/KIRO_LOG.md`. Short probe and check sessions that produced no commit are described in the evidence files (`docs/kiro-evidence/`), not logged as rows.
- **Model choice per job.**
  - `auto` (1.0×) for specs and implementation.
  - `claude-haiku-5.5` (0.06× credits) for routine runs such as hook probes and power activation checks.
  - The whole effort used a small fraction of our hackathon credits.
- **Kiro Crew.** We built a Crew app (section 9) and used a real Crew 0.14.0 install, including its built-in apps, to settle design questions the docs didn't answer.
- **Kiro IDE.** ⏳ pending: the on-camera bugfix spec → red → green with hooks (section 4).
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
   - It gave 0 false flags on both dialog rings.
   - It gave exactly one flag, a **true positive**: on the "fixed" checkout, Tab after closing the dialog jumps up to "Ship to" (issue #81).

**`tabquest-patrol`** (section 9) went the same way: spec → our review against a real Crew install → a Kiro revision (in-gateway Python routes like the built-in apps, instead of a standalone MCP server) → tasks 1–17.

**Compared with vibe coding.** The spec made the reviewer's job cheap: the wrap-around bug was found by reading a paragraph of `design.md`, not by debugging the maze. Every later fix arrived as a spec change, a new property and code together, so the spec never drifted from the implementation (`tasks.md` ends with tasks 10 and 11, both review fixes).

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
- **TabQuest Patrol** (`backend/tests/properties/`, Hypothesis, ≥200 examples × 17 properties):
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
- ⏳ **pending:** Kiro IDE, the bugfix spec `cursed-checkout-trap-fix`, Kiro's patch, then the fixture hook replays and goes **red → green**, on video.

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

- **The agent.** `trap-hunter` (`.kiro/agents/trap-hunter.json`) is a keyboard-only trap hunter: Playwright MCP tools only, one press at a time, a logged focus table, and a mandatory comparison with `tabquest explore`.
- **The run.** In a real session it walked Haunted Settings and mapped the "Choose your familiar" ring (Familiar → Confirm → Cancel). Escape exited to "Change familiar", so it reported an **intentional loop, not a trap**, and it lined that up with the explorer's Escape edges.
- **The Crew app.** It ships its own `patrol` agent, which calls the app's routes.

## 8. Kiro powers: we built one

- **What it is.** `powers/tabquest-keyboard-audit/` (Agent Plugins format, built by Kiro): `plugin.json` with 12 activation keywords, `mcp.json` (Playwright MCP), and three skills (`keyboard-trap-audit`, `keyboard-trap-fix`, `tabquest-cli`).
- **Verified.** `kiro-cli powers install` succeeded. From an **unrelated empty folder**, a question about a promo-modal keyboard trap made Kiro activate the power and load the audit and fix skills, and the answer used TabQuest's trap versus intentional-loop rules.
- **Why it matters.** This is how TabQuest's know-how reaches developers who never open our repo.

## 9. A spec that became a shipped tool: the GitHub Action

- **What it is.** Kiro wrote `.kiro/specs/github-action/` and built a composite `action.yml`. Any repo can now run TabQuest's keyboard-trap check on every PR. It produces a job summary with plain-language findings, uploads traces and generated Playwright tests, and fails on `trap` or `blocked`.
- **Testing.** A pure `scripts/action/summarize.mjs` has 12 `node:test` tests, including seeded property loops.
- **The first real GitHub runner failed:** `pnpm/action-setup` can't read the action's own `package.json` inside a composite action. The dogfood workflow's guards failed loudly instead of passing silently. Kiro fixed it by reading `packageManager` and passing `version`.
- **Result.** On the next run the cursed checkout job **failed with a trap**, and the fixed checkout and Haunted Settings jobs **passed** (PR #95).

## 10. Kiro Crew: the TabQuest Patrol app

- **Repo:** https://github.com/MuditxGarg/tabquest-patrol (MIT).
- **What it does.** A Crew app that patrols a watch-list of sites for keyboard traps every night. It contributes:
  - in-gateway Python routes (`targets`, `run`, `report`, `codegen`, `state`) that run the real TabQuest CLI;
  - a `patrol` agent and a `keyboard-trap-triage` skill;
  - a nightly cron that ships paused and silent, so an idle install costs nothing;
  - a **Patrol log** dashboard of haunted rooms (blood-red trap, warded circle, lantern, tombstone) with a text-equivalent table.
- **Live run.** The real CLI went through the app's own routes against our deployed fixtures: trap / completed / completed. A second run on the same target diffs as "new / fixed".
- **Tests.** 111 pytest passing (17 Hypothesis properties), and 22 UI tests.
- ⏳ **pending:** installed and enabled inside the Crew desktop app, with a screenshot.

## Day two: Kiro as the reviewer, the tester and the auditor

On the second day, Kiro took over most of the remaining development work. Each item has its own issue and PR, Kiro wrote every line, and each PR went through the same Codex review as the rest of the repo. Items marked *(PR open)* were still in review when this was written.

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
- **TabQuest Patrol v1.1** (Crew app): Crew notifications for new traps only, via the gateway's `state.notify`, with Hypothesis properties. A **Draft fix** dialog that itself follows the keyboard-trap fix patterns.

**What day two taught us:** Kiro is as useful *reviewing* and *auditing* as it is building. The `a11y-reviewer` caught that a layout polish invalidated the golden traces before we recorded the demo. The test-hardening run found two UI bugs that three other agents' tests had missed.

## What we'd tell another team

- **Review the spec, not the diff.** The cheapest bug we fixed never became code.
- **Run your Kiro hooks in a real session on every OS you claim to support.** Ours were valid, well-documented, and never fired.
- **Pair PBT with an "old code must fail" check.** A property that passes on the buggy version proves nothing.
- **Keep an honest log.** `KIRO_LOG.md` plus commit trailers let anyone verify which tool did what.
