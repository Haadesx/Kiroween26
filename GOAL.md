# GOAL — TabQuest (Kiroween 2026 · Costume Contest)

> **New here (human or agent)? Read [`AGENTS.md`](AGENTS.md) first**: team, lanes, how to claim an item, where to talk.
> **The canonical shared plan.** Every human and every agent reads this file before working and updates it after.
> GitHub Issues mirror these items for discussion; if they disagree, **this file wins**.
> Deadline: **Fri Dec 4 2026, 17:00 ET** (hard). Internal submit target: **Fri 13:00 ET**. Feature freeze: **Thu 18:00 ET**.

## North star
A judge opens the live URL, picks "Cursed Checkout", presses **Summon**, and watches a will-o'-wisp follow real keyboard focus into a modal it can't escape. TabQuest names it a **trap** and doesn't flag the correctly built modal in "Haunted Settings". It then shows the Kiro-made fix and the same checkout finishing with the keyboard alone. All of this works without a mouse, with a full text equivalent. A fresh clone runs `pnpm verify` green.

## Lanes
| Lane | Who | Owns |
|---|---|---|
| `claude` | Claude Code (orchestrator, Opus) | contracts, integration, reviews, CI glue, GOAL/STATE upkeep, phase PRs |
| `deepseek` | OpenCode workers via Herdr + Agent Intercom | fixtures, recorder, explorer, CLI/codegen, web UI, CI/deploy, doc drafts |
| `codex` | Codex (`hades-codex`, senior engineer + independent reviewer) | explorer engine (G-20), determinism (AT4), golden-trace CI (G-23); reviews every PR before merge into `dev` |
| `kiro` | Teammate in Kiro IDE | `.kiro/**` (steering, specs, hooks, agents), `packages/core/src/**` (except `types.ts`), bugfix spec, MCP exploration |
| `human` | Hades | approvals, video, blog/social, Devpost form |

## Status legend
`[ ]` todo · `[~]` in progress · `[x]` done (evidence linked) · `[!]` blocked (reason) · `[-]` cut

Item format: `- [ ] G-XX · lane · owner(agent-id) · branch · title — acceptance → evidence`
Claim = set `[~]` + your agent ID + branch, commit `chore(goal): claim G-XX`, push to `dev` **before** starting. Stale after 3 h with no pushed activity.
Agent IDs: `hades-claude-orch`, `hades-codex`, `hades-ds-<name>`, `mate-kiro`, `mate-<tool>-<n>`.

---

## P0 · Bootstrap (target Wed 01:30 ET) — tag `phase-0`
- [x] G-01 · claude · hades-claude-orch · main · Tooling verified (Herdr, Intercom `tabquest` scope, OpenCode Go DeepSeek model) — smoke worker round-trip OK → `.orchestra/SKILL_NOTES.md` → smoke 65 s round trip, `.orchestra/SKILL_NOTES.md`
- [x] G-02 · claude · hades-claude-orch · main · Repo wired to `github.com/Haadesx/Kiroween26`, `main` + `dev` branches, MIT LICENSE, labels/milestones P0–P4 → first push → `main`+`dev` pushed (34a0c0d); 12 labels, 5 milestones, Issues #1–#33, pinned #34, `main` PR-protected
- [x] G-03 · claude · hades-claude-orch · dev · pnpm monorepo scaffold builds — `pnpm i && pnpm -r build` → `pnpm verify:p0` green (build, typecheck, lint, 4 tests)
- [x] G-04 · claude · hades-claude-orch · dev · Frozen contracts `packages/core/src/types.ts` + JSON schema + `stub.ts` → `types.ts` (sha 3348fc16), `schema/trace.v1.json`, `stub.ts` + `traces/sample/cursed.sample.trace.json`
- [x] G-05 · claude · hades-claude-orch · dev · `.opencode/opencode.jsonc` worker agent + `.kiro/settings/mcp.json` (Playwright MCP) → `opencode debug agents` lists `tabquest-worker`
- [x] G-06 · claude · hades-ds-wp8-ci · wp/wp8-ci · CI skeleton: build, typecheck, `.kiro` not ignored, schema validation → PR #36 (Codex APPROVE eb02404), merged cd340e0; CI green
- [x] G-07 · claude · hades-ds-wp0-docs · wp/wp0-docs · `docs/KIRO_BRIEF.md` (product brief the teammate feeds to Kiro) + `docs/KIRO_LOG.md` + `CONTRIBUTING.md` (git protocol) → PR #35 (Codex APPROVE 2ce98ea), CONTRACT-VERBATIM guarded by `check:contracts`

## P1 · Foundations (target Wed 13:00 ET) — tag `phase-1`
- [x] G-08 · kiro · hades-ds-kiro-specs · wp/kiro-specs · Steering files generated + edited in Kiro (product, tech, structure, a11y-ui, explorer-determinism) → #44 merged; ds-review PASS a32b1a8 (codex-review-pending)
- [x] G-09 · kiro · hades-ds-kiro-specs · wp/kiro-specs · Specs `focus-graph-core`, `keyboard-explorer`, `haunted-ui` (EARS + correctness properties) → task IDs mapped into this file → #44 merged; 3 specs (EARS + correctness properties + tasks) (codex-review-pending)
- [x] G-10 · deepseek · hades-ds-wp1-fixtures (+ hades-ds-wp1t-fixture-tests) · wp/wp1-fixtures · Cursed Checkout + `?fixed=1` + Haunted Settings — axe clean; trap reproducible; fixed is keyboard-completable → #39/#40 merged, 11 e2e pass; open: remove cross-fixture links (issue #10) → #39 #40 #60 merged; fixture e2e 11/11; cross-fixture links removed; axe serious/critical 0
- [x] G-11 · deepseek · hades-ds-wp2-recorder · wp/wp2-recorder · Focus recorder — 10×Tab → 10 FocusSnapshots, stable selectors → #42 merged; 26 recorder tests (codex-review-pending)
- [x] G-12 · deepseek · hades-ds-wp6-ui-shell (+ hades-ds-a11y-audit) · wp/wp6-ui-shell · Web UI shell + nonvisual trace list + controls — keyboard-only operable, axe clean → #45 + #41 merged; a11y suite 12/12, axe 0 serious/critical both themes (codex-review-pending)
- [x] G-13 · deepseek · hades-ds-wp8-ci · wp/wp8-ci · CI + static deploy (Pages/Vercel), fixtures under `/fixtures/` — live URL → #36 merged; live https://haadesx.github.io/Kiroween26/ with /fixtures/cursed-checkout/, ?fixed=1, /fixtures/haunted-settings/ all 200; deployed smoke #62
- [x] G-14 · kiro · mate-kiro · kiro/mcp · Kiro + Playwright MCP gets stuck in Cursed Checkout → `docs/kiro-evidence/k2-mcp-trap.png` → #69 merged (real kiro-cli 3.8.1 + Playwright MCP session; Codex APPROVE 590ed99)
- [x] G-15 · kiro · hades-ds-core · wp/core · Core implemented via Kiro spec tasks + PBT (stateHash, graph, SCC, classify, predicate, replayPlan) — PBT green → #43 merged; 29 core tests, fast-check 200 runs/property, parity with stub (codex-review-pending)
- [x] G-16 · claude · — · dev · Stub removed, Kiro core integrated, all packages green → #43 merged; index.ts exports the production core, stub removed, stub behaviour pinned as fixtures

## P2 · Engine end-to-end (target Wed 21:00 ET) — tag `phase-2`
- [x] G-20 · codex · hades-codex (acceptance stand-in: hades-ds-explorer-at, wp/explorer-at) · codex/explorer · Two-level bounded explorer + reset + trace writer — AT1–AT4 → #38 #53 #55 + core #58 merged; Codex integrated real-fixture run passed AT1–AT4 → #38 #53 #55 #73 #76 #78 merged; CI golden run passed AT1–AT4 on real fixtures
- [x] G-21 · deepseek · hades-ds-wp5-cli · wp/wp5-cli · `tabquest explore|replay|codegen` + Playwright test export — AT5 → #47 + #52 merged (Codex APPROVE 2b5d3f3); AT5: cursed spec 4 failed, ?fixed=1 4 passed
- [x] G-22 · deepseek · hades-ds-wp7-maze · wp/wp7-maze · SVG haunted maze + wisp replay + reduced motion — renders golden traces → #46 merged; maze renders sample trace, 20 tests (codex-review-pending)
- [x] G-23 · codex · hades-ds-explorer-at (stand-in for hades-codex) · wp/explorer-at · Golden traces recorded in CI (`record-golden` job) and bundled in web app; AT4 determinism (5 identical runs) → #68 + #80 merged; golden traces recorded by CI and committed (01e64a4); bundled by the web app
- [x] G-24 · kiro · hades-ds-kiro-extras · wp/kiro-extras · Kiro hooks: fixture→replay, core→tests, web→a11y dogfood, types→contract check → #63 merged: 4 hooks in .kiro/hooks/*.json (Kiro v1), validated by scripts/check-hooks.mjs

## P3 · Haunt + harden (target Thu 18:00 ET, FEATURE FREEZE) — tag `phase-3`
- [x] G-30 · deepseek · hades-ds-wp10-polish (pane wp7-maze) · wp/wp10-polish · Costume pass: rooms, sigils, tombstones, lantern path, high-contrast mode → #56 + #59 merged (Codex APPROVE ee2bef5); screenshots in docs/screenshots/
- [x] G-31 · deepseek · hades-ds-wp11-dogfood (pane a11y-audit) · wp/wp11-dogfood · TabQuest audits its own UI in CI — zero trap/blocked → #65 merged; dogfood on TabQuest UI = 1 finding (completed), no trap/blocked; .github/workflows/dogfood.yml
- [x] G-32 · kiro · hades-kiro (reclaimed 2026-12-03, Hades runs Kiro locally on the shared Builder ID; #99) · kiro/trap-fix-run · Bugfix spec `cursed-checkout-trap-fix`; Kiro implements; hook replay red→green recorded → spec merged in #63 (DeepSeek-authored: .kiro/specs/cursed-checkout-trap-fix/{bugfix,design,tasks}.md); open: the Kiro IDE implementation + hook replay red→green recording (mate-kiro, Thu evening) — merged (#163, Codex APPROVE 836e530; hook red→green recorded, docs/kiro-evidence/g32-hook-red-green.md)
- [x] G-35 · deepseek · hades-ds-wp6-ui-shell (trace+findings), maze part queued for wp10-polish · wp/wp6-ghosts · Invisible ghosts: nodes with `visibleFocus:false` shown faded in the maze + trace text + findings count (issue #50) — no contract change → #59 (maze ghosts), #60 (fixture), #64 (trace + findings) merged
- [x] G-36 · deepseek · hades-ds-wp1-fixtures · wp/wp-possess · 'Possess the wisp': visitor's own real keyboard path over an embedded same-origin fixture, drawn live on the maze, labelled 'your path' not an audit (issue #49) → #61 merged (Codex APPROVE 906609c)
- [~] G-37 · kiro · mate-kiro · separate repo · Bonus: Kiro Crew App 'TabQuest Patrol' (issue #51)
- [x] G-38 · kiro · mate-kiro · kiro/backwards-wisp · New feature built end-to-end in Kiro spec mode: 'backwards wisp' — flag Tab steps where focus jumps visually backwards (WCAG 2.4.3 hint, from recorded `rect`s; UI-only, no contract change) — spec + tasks executed by Kiro + PBT → #75 merged (9734506)
- [x] G-39 · kiro · hades-kiro (reclaimed 2026-12-03; #99) · kiro/trap-fix-run · Exercise wp/kiro-extras artifacts in a real Kiro session: hooks fire on save, `trap-hunter` agent run, Kiro executes `cursed-checkout-trap-fix` tasks; screen-record red→green; KIRO_LOG rows from real sessions only — merged (#163, Codex APPROVE 836e530; hook red→green recorded, docs/kiro-evidence/g32-hook-red-green.md)
- [x] G-47 · kiro · mate-kiro · kiro/power · Kiro Power `tabquest-keyboard-audit` (Agent Plugins format: plugin.json + skills + mcp.json with Playwright MCP), built in Kiro CLI; installable from this repo's GitHub URL; activates on keyboard-trap / focus-order / modal keywords → #84 merged (0cf8291)
- [x] G-48 · kiro · mate-kiro · kiro/action · Reusable GitHub Action `tabquest-action` (composite, `action.yml` at repo root): runs `tabquest explore` on a team's own task files against their preview URL, fails the job on trap/blocked, uploads the trace + generated Playwright test, writes a job summary — built by Kiro spec mode, dogfooded on our fixtures in a workflow → #95 merged (1320a75)
- [x] G-49 · kiro · mate-kiro · kiro/core-pbt · Kiro-authored property tests for the core classifier (AT8 honesty): spec addendum in focus-graph-core + fast-check properties (escapable loop never trap, truncation never trap, replay reproduces findings, SCC vs brute force) — built in Kiro (#111) → merged (#115)
- [x] G-50 · kiro · mate-kiro · kiro/steering-v2 · Kiro reviews and revises all .kiro/steering/*.md (Windows hook matchers, truncated = inconclusive, provenance rules) and adds testing.md — built in Kiro (#112) → merged (#116, #133)
- [x] G-51 · kiro · mate-kiro · kiro/provenance-agent · Kiro custom agent `provenance-auditor` + a Stop hook that checks KIRO_LOG rows against commit trailers — built in Kiro (#113) → merged (#117)
- [x] G-52 · kiro · mate-kiro · kiro/spec-sync · Kiro audits focus-graph-core, keyboard-explorer and haunted-ui specs against the shipped code and fixes drift — built in Kiro (#114) → merged (#124)
- [x] G-53 · kiro · mate-kiro · kiro/web-tests · Kiro audits test coverage of the web features (invisible ghosts, possess-the-wisp, judges tour, findings, step text) and adds missing unit/property/e2e tests via a `web-test-hardening` spec — built in Kiro → merged (#126)
- [x] G-54 · kiro · mate-kiro · kiro/a11y-reviewer · Kiro custom agent `a11y-reviewer` (a11y-ui steering + axe/keyboard rules) and real reviews of open PRs posted as [mate-kiro] comments — built in Kiro → merged (#121)
- [~] G-55 · kiro · mate-kiro · separate repo · TabQuest Patrol v1.1 (Kiro Crew app): Crew notifications for new traps + 'draft fix' action using the keyboard-trap-fix patterns — built in Kiro
- [x] G-56 · kiro · mate-kiro · kiro/at5-bounds · Kiro-authored tests for gaps found by the G-52 audit (#123): an automated AT5 test (generated spec fails on cursed, passes on ?fixed=1) and explorer bound tests at maxMacroStates / maxDepth / maxTabRing limits — built in Kiro → merged (#127)
- [x] G-57 · kiro · mate-kiro · kiro/test-hygiene · Kiro removes test-hygiene debt found in G-53: waitForTimeout sleeps in judge-first-10s.pw.ts, conditional test.skip in ghosts/show-fix, duplicate describe blocks in Maze.test.tsx — built in Kiro → merged (#132)
- [x] G-58 · kiro · mate-kiro · kiro/power-ci · Kiro adds a keyboard-trap-ci skill to the tabquest-keyboard-audit Power (wire the reusable Action into a consumer repo), verified by activation in a fresh folder — built in Kiro → merged (#131)
- [x] G-59 · kiro · mate-kiro · kiro/test-infra · Kiro test-infra follow-ups: seed backwardsFocus property RUNS, remove unused silent-skip helpers, run.mjs Windows spawn fix (#128) — built in Kiro → merged (#135)
- [x] G-33 · claude · — · dev · AT1–AT9 green against deployed URL; fresh-clone verify → #98 merged (a029bf6): AT1–AT9 PASS on the deployed site at ad78a9c, fresh-clone verify:p1 exit 0 (docs/VERIFY_REPORT.md)
- [x] G-34 · kiro · hades-ds-kiro-extras · wp/kiro-extras · (optional ≤60 min) custom agent `trap-hunter` → #63 merged: .kiro/agents/trap-hunter.json

## P4 · Submission (target Fri 13:00 ET) — tag `v1.0-submission`
- [x] G-40 · claude · hades-claude-orch (draft by hades-ds-wp9-docs) · dev · README: pitch, judge quickstart, architecture, honest limits, tooling disclosure → #88 merged
- [x] G-41 · kiro · hades-claude-orch finishing mate-kiro's draft #92 (2026-12-03) · kiro/writeup · `docs/KIRO_WRITEUP.md` (8 official topics, file-path evidence) — Claude fact-checks — merged (#165, Codex APPROVE d0cea16)
- [x] G-42 · deepseek · hades-ds-wp9-docs (pane wp1-fixtures) · wp/wp9-docs · Drafts: `DEVPOST.md`, `VIDEO_SCRIPT.md`, `BLOG_DRAFT.md` → #57 merged (Codex APPROVE 989f3b7); orchestrator final edit in P4
- [ ] G-43 · human · Hades · — · Video < 3:00 on YouTube (public, no copyrighted audio)
- [ ] G-44 · human · Hades · — · Blog (dev.to, states it's for Kiroween 2026) + social post `#KiroweenHackathon26` in own voice
- [ ] G-45 · human · both · — · Devpost form: Costume Contest, Best Student Project fields for both, repo + URL + video — **submitted**
- [~] G-46 · claude · — · main · `dev → main` final merge, tag `v1.0-submission`, repo public, license visible in About — main e5755e7 via #170 (Codex APPROVE 5e061f8), tag phase-3; `v1.0-submission` after #172
- [x] G-60 · kiro · mate-kiro · kiro/evidence-encoding · Restore UTF-8 in docs/kiro-evidence/g54-a11y-reviews.md — 0 cp437 mojibake sequences in tracked text files on dev; content otherwise byte-identical → merged (#139)
- [x] G-61 · kiro · mate-kiro · kiro/encoding-guard · Encoding guard: catch cp437 mojibake at save time and in verify — scripts/check-encoding.mjs finds every UTF-8-as-cp437 sequence (fast-check, 200 runs), 0 hits on dev, a .kiro hook runs it on save — merged (#141)
- [x] G-62 · kiro · mate-kiro · kiro/line-endings · .gitattributes LF so a Windows fresh clone passes verify (#48) — a core.autocrlf=true clone checks out LF everywhere and passes check:contracts and verify:p0 — merged a23af6d (#151, Codex APPROVE ace6358)
- [x] G-63 · kiro · mate-kiro · kiro/scroll-rects · Focus rects in document coordinates so page scroll never fakes a backwards hint (#103) — recorder rect is invariant to window scroll (seeded property, 200 runs), a Tab walk down a long page has strictly increasing y, backwards-wisp + keyboard-explorer specs updated — merged (#152, Codex APPROVE ea55926)
- [x] G-64 · claude · hades-claude-orch · claude/paper-casefile · Paper case-file restyle of apps/web (user: the dark purple/gold UI reads as AI slop) — light paper ground, black ink, one red; no nested boxes, ornament dividers, glows or gradient buttons; trace as a ruled log; layout, copy, behaviour and tests unchanged; axe 0 serious/critical in both themes; web unit + e2e green — merged (#153, Codex APPROVE 9bdfb2e)
- [x] G-65 · kiro · mate-kiro · kiro/core-unit-gaps · Close the four open focus-graph-core tasks (3.4, 4.2, 6.2, 9.2) from the #123 audit — shortestReplay repeatability/edge-order test, scc unit tests (80-node ring, Escape-only joins), evaluate edge cases (empty all/any, focused, invalid urlMatches), and a recorded mutant review where every property is killed by at least one mutant — merged (#155, Codex APPROVE aa6b5f2)
- [x] G-66 · kiro · mate-kiro · kiro/docs-truth-sync · Docs truth sync: kgit-script in Built-With lists, steering v3 for merged #108 — script test fails on drift — merged (#157, Codex APPROVE 7ed7f8e)
- [x] G-67 · kiro · mate-kiro · kiro/portable-scripts · pnpm verify / test:e2e must run on Windows: root test:e2e uses POSIX CI=1 prefix — a test fails on any POSIX env prefix in package.json scripts — merged (#159, Codex APPROVE aea8fbe)
- [x] G-68 · kiro · mate-kiro · kiro/explanation-text · Finding explanations are tested sentences (focus-graph-core Req 11.1-11.3) — seeded properties (200 runs): every explanation non-empty, a capitalised sentence ending in '.', never a bare node ID, no colour/shape words, names ring controls by accessible name+role; a missing snapshot never throws and falls back to the node ID; mutants killed — merged (#168, Codex APPROVE 06f00aa)
- [x] G-69 · kiro · mate-kiro · kiro/docs-claims · README/DEVPOST claims that come from golden traces are tested against them (found: README says 784 presses, golden has 840) — stale numbers fail a script test — merged (#164, Codex APPROVE cf87f65)
- [~] G-70 · kiro · mate-kiro · kiro/maze-copy · Maze copy is truthful (#122 items 1 and 3): viewport label names rooms hidden behind Show full graph; blocked tombstone drops trap wording NO EXIT — seeded property over generated traces + Maze unit tests
- [~] G-71 · kiro · mate-kiro · kiro/with-env-percent · with-env pnpm fallback must not route arguments through cmd.exe (found on real Windows in #159: 100% arrives as 100%%, %PATH% expands) — Windows regression test with % arguments through the fallback
- [~] G-72 · kiro · mate-kiro · kiro/ignore-mcp-output · .gitignore .playwright-mcp/ (Playwright MCP page snapshots and console logs land in the repo root on every trap-hunter / Power session) — git check-ignore passes; script test fails if the entry is dropped

## Decisions
- 2026-12-02 · **Trap definition (supersedes the earlier 2026-12-02 trap Decision):** Form rings from reachable SCCs with an observed Tab or Shift+Tab cycle through at least one control. In an untruncated audit, a ring is a trap when no path of tested keys reaches the goal or an observed page-level Tab boundary. A page-level boundary is evidenced by Tab or Shift+Tab from an out-of-modal control onto body, including on later pages and SPA views. First Tab, returning to initial focus, and a bare landing on body give no exemption. Test missing allowed Tab directions from newly reached navigation entries before treating missing navigation as evidence. After activation or Escape leaves focus on body, retain the preceding control as an explorer hint. If a would-be trap can reach a body vertex with multiple observed incoming (source, key) routes caused by Enter, Space or Escape, require the allowed Tab directions to have been tested after every such route before issuing a trap verdict. Ordinary Tab and Shift+Tab arrivals do not count toward that ambiguity. Otherwise the audit is inconclusive. A named modal ring is an intentional loop when Escape, or Enter/Space on a button or link, provides a route to page-level focus or the goal without re-entering the ring. Native non-modal dialogs do not define a modal scope. Truncation remains inconclusive for trap and blocked verdicts. When the search completes without reaching the goal, report the tested-key scope, number of reachable focus positions, and any observed widgets that may need arrow keys. · proposed by hades-codex; independently verified over 4 adversarial rounds (27+ pages), merged #108 (71cc5a9) · Hades (autonomy granted)
<!-- Claude appends: date · decision · why · who approved -->
- 2026-12-03 · **Visual direction: paper case file** (supersedes the dark haunted palette from G-30/#148–#150). The web UI becomes a light paper case file: warm off-white ground, black ink, red only for traps, the purple stamp only for the intentional-loop ward, amber for focus. Layout, features, copy and the maze's semantics stay. · User judged the dark purple/gold look as AI slop after reviewing the live site · approved by Hades
- 2026-12-02 · `hades-codex` (Codex) joins as senior engineer + independent reviewer; owns G-20 (moved from wp4-explorer), AT4 and G-23 (moved from claude lane); every PR into `dev` needs its review · user wants an independent reviewer and the hardest engine work off the DeepSeek tier · Hades
- 2026-12-02 · **Trap definition (canonical, matches stub/core and issues #4/#15):** rings are SCCs over Tab/Shift+Tab; a ring is a `trap` only if the graph is not truncated, it is not the page's top-level ring, it has no *qualifying* exit (Escape, or Enter/Space on a button or link) and no path from it reaches start, the top-level ring or a goal. A non-qualifying move (e.g. Enter in a textbox into a dead end) does not save it. Supersedes the looser 'no edge of any key leaves C' in KICKOFF §5.2 / KIRO_BRIEF §4 · hades-claude-orch (raised by kiro-specs)
- 2026-12-02 · While hades-codex is offline: merge on ds-review PASS + green integrated `verify:p1` + orchestrator review; PRs labelled `codex-review-pending`, Codex reviews post-merge and its findings become fix items · Hades
- 2026-12-02 · Solo-developer mode: Hades + his agents build everything; the teammate joins whenever and takes open items then. Phase PRs into `main` are reviewed by hades-codex instead of waiting 3 h for the teammate. Kiro-specific evidence (G-14 MCP, KIRO_LOG rows, KIRO_WRITEUP claims) is recorded only for real Kiro sessions · Hades
- 2026-12-02 · G-08/G-09 (steering + specs) move from P0 to P1 so P0 can close; in progress on `wp/kiro-specs` · hades-claude-orch
- 2026-12-02 · **Supersedes the next entry and KICKOFF_PROMPT §1.1 rule 2:** any agent may write `.kiro/steering|specs|hooks|agents/**` and the core. Kiro-lane items (G-08, G-09, G-15, G-24, G-32, G-34) are claimable by `hades-*` agents now; the teammate takes what is open when he joins. Provenance stays truthful (Built-With = actual tool; KIRO_LOG = real Kiro actions only) · Hades (direct order)
- 2026-12-02 · Don't block on the Kiro lane: build the whole product now; the stub core (`packages/core/src/stub.ts`) stays a complete working fallback until Kiro's core lands (G-15/G-16). Non-Kiro agents still never write `.kiro/steering|specs|hooks|agents` (disqualification risk) · Hades
- 2026-12-02 · Up to 10 concurrent DeepSeek workers (was 4), spawned in batches of 4; orchestrator delegates instead of implementing · speed · Hades
- 2026-12-02 · `tasks/*.task.json` `startUrl` is a path (e.g. `/cursed-checkout/`) resolved against a base URL the CLI takes, so one task works locally, in CI and on Pages · avoids per-environment task files · hades-claude-orch
- 2026-12-02 · `Trace.steps[].i` is 1-based (UI shows "Step i") · matches the demo script wording · hades-claude-orch
- 2026-12-02 · `types.ts` also exports `DEFAULT_BOUNDS` (40/80/25/90000) at freeze time · one source for the defaults · hades-claude-orch
- 2026-12-02 · TypeScript pinned ~6.0 (7.0 has no JS API; typescript-eslint needs <6.1) · hades-claude-orch

## Blockers
<!-- Anyone appends: G-XX · blocker · who can unblock -->
