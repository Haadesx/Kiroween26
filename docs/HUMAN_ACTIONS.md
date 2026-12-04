# Morning handoff — the three things only Hades can do

> Written against `dev` @ `c17d34a` and re-measured on the **deployed** site on 2026-12-02. Every URL, key sequence,
> count and command below was executed on that tree or against Pages; the appendix lists what was run and what it
> printed. Two sources stay canonical if this file drifts: [`docs/DEVPOST.md`](DEVPOST.md) for the form text and
> the pre-final video script, `git show 0e7ec76:docs/VIDEO_SCRIPT.md`, for the nine-shot list and the voice-over
> (`docs/VIDEO_SCRIPT.md` in the tree is now the final animated script).
>
> Order matters: **form text first** (it does not depend on the video), then **record and upload**, then **blog +
> social**, then **press submit**. Total hands-on time is about 2 hours, mostly video.

---

## 0. Ten-minute pre-flight

Run these before touching Devpost or the recorder. If any fails, stop and ping the orchestrator.

```sh
git checkout dev && git pull
pnpm install
pnpm verify                       # expect: every suite green, provenance 0 failures
node scripts/smoke-deployed.mjs   # expect: 20/20 checks passed (live site)
ls traces/golden/                 # see "goldens" below
```

- **Live site:** <https://haadesx.github.io/Kiroween26/> — the app, the judges tour, the Export test download and the
  "Possess the wisp" panel are all deployed (checked today). AT1–AT9 **PASS** against the deployed site and a fresh
  clone at `ad78a9c` ([`docs/VERIFY_REPORT.md`](VERIFY_REPORT.md)), and the self-audit (dogfood) is **green** on `dev`:
  run [46870071882](https://github.com/Haadesx/Kiroween26/actions/runs/46870071882), one `completed`, zero
  trap/blocked, 8 macro states, ≈159 s.
- **Goldens are recorded:** `traces/golden/` now holds all three traces (Cursed Checkout 5 steps, fixed 7, Haunted
  Settings 2; recorded by the _Golden traces_ workflow, committed by the bot). The **deployed** app can lag a deploy behind
  `dev`: if a task still says "Not recorded yet", run `gh workflow run deploy.yml --ref dev` and wait for Pages, then
  confirm each task shows a trace before recording Shots 3 and 4.
- **Kiro evidence is real and recorded:** `docs/KIRO_LOG.md` has **fifteen rows**, each with a surface and a commit —
  from the `kiro-cli` + Playwright MCP walk that got trapped in "Join the Coven" (`docs/kiro-evidence/`), through the
  backwards-wisp spec and its property tests (#75), the Kiro Power (#84), the `trap-hunter` run (#91), the Windows hook
  fix (#90) and the reusable Action (#95). Two of those rows (the Kiro 3.7/3.8 trap walk and the Power activation) carry
  a surface and a commit but no session id — the CLI printed none for them — so do not invent one. Kiro pieces still
  **pending**: the on-screen red→green replay of the bugfix spec (issue #99).
- **Write-up in review:** `docs/KIRO_WRITEUP.md` is PR #92, still open, so the site footer's "Kiro write-up" link 404s
  until it merges. Not yours to write — ask the orchestrator/teammate. If PR #100 lands first, the footer gains a link
  to `docs/KIRO_LOG.md`; that is a different link and does not replace the write-up, which stays "in review" here
  until #92 merges.

---

## 1. Devpost form (G-45)

### 1.1 Basics — copy these exactly

| Field                                        | Value                                                                                                                                 |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Project name                                 | `TabQuest`                                                                                                                            |
| Tagline (51 characters, limit is 60)         | `Find where keyboard users get lost — before they do`                                                                                 |
| Category / track                             | **Costume Contest** (Kiroween 2026)                                                                                                   |
| Repository URL                               | `https://github.com/Haadesx/Kiroween26`                                                                                               |
| "Try it out" link                            | `https://haadesx.github.io/Kiroween26/`                                                                                               |
| Video demo URL                               | `<paste the YouTube URL after step 2>`                                                                                                |
| Built with (tags, type each and press enter) | `TypeScript`, `React`, `Playwright`, `Vite`, `Kiro`, `OpenCode`, `DeepSeek`, `Claude Code`, `Codex`, `GitHub Actions`, `GitHub Pages` |

Optional extra "Try it out" links, if the form allows more than one:

```
https://haadesx.github.io/Kiroween26/fixtures/cursed-checkout/
https://haadesx.github.io/Kiroween26/fixtures/cursed-checkout/?fixed=1
https://haadesx.github.io/Kiroween26/fixtures/haunted-settings/
```

### 1.2 Story fields — paste one field at a time

Devpost splits the story into five boxes. Each block below is plain text on purpose: no markdown, nothing to clean up
after pasting.

**Inspiration**

```
The tools we reached for check the wrong layer. axe reads the markup and tells you the page is fine; it never presses
Tab. So we built the shop we were afraid of: a potion store with a "Join the Coven" promo that wraps Tab inside itself,
swallows Escape and offers a mouse-only "x" to close. It passes axe with zero serious or critical violations on load.
A keyboard user cannot leave
the modal, and if they somehow did, "Place order" is a div so they cannot buy anything either. That gap is the whole
product: automation tests rules, not journeys.

The Costume Contest framing came second, and honestly it helped. A keyboard trap is a haunted room: you keep walking,
the corridor loops, and there is no door. Drawing it that way made the abstract graph legible to people who will never
read a trace file.
```

**What it does**

```
TabQuest takes a task — a start URL plus a completion predicate such as "the text Order placed is visible" — and audits
it with real keystrokes: Tab, Shift+Tab, Enter, Space and Escape, nothing else, no mouse. It records every focus
position, builds a graph of where each key sends you, and classifies what it finds: trap (a focus ring you cannot leave
and cannot complete the task from); intentional-loop (a modal that loops correctly with a real way out, never reported
as a trap); blocked (the goal is unreachable and the graph is complete, so we say how many focus positions it reached
and that the target is likely not keyboard-focusable); completed (with the shortest key replay that gets there); and
focus-lost (a warning when focus falls back to the body after the page changes).

The web UI replays a recorded trace as a haunted maze of rooms and corridors: a will-o'-the-wisp marks the current
focus, a trap is a blood-red room with a "No keyboard exit" sigil, an escapable loop is a purple ward, a blocked goal is
a tombstone. Everything the maze shows is also a text trace ("Escape -> focus stays on 'Email' textbox in dialog 'Join
the Coven'"), announced in a live region, so the audit is usable by the people it is meant to protect.

The build also adds the demo furniture: a "For judges: 60-second tour" disclosure, an Export test button that downloads
the Playwright spec generated for the bundled trace, and a Possess the wisp panel that embeds the shop in an iframe so
a visitor can watch their own keyboard trail — "your path, not an audit" — build up live, with a documented way out
(press Escape twice; the second one is the demo's, not the shop's). The CLI generates Playwright tests for supported
dialog traps and for completed goals; each trace retains every finding, so the report is complete even where the
generator does not synthesise a test.

The repository root is also a composite GitHub Action: point it at your own task files and a preview URL and it fails
the pull request when the journey traps or blocks, uploading the trace and the generated Playwright test. It was built
from a Kiro spec and dogfooded on our own fixtures (docs/ACTION.md).
```

**How we built it**

```
A pnpm monorepo in TypeScript, Node 22. apps/fixtures holds three static Vite pages: the cursed checkout, the same
page with ?fixed=1, and a correctly built native dialog settings page — all three pass axe with zero serious or critical
violations on load, which is the point. packages/explorer holds the recorder, the two-level bounded explorer, the trace writer and the code
generator. packages/core holds the graph and classifier core: state hashing, Tarjan SCCs, classification, predicates,
shortest replay, with property-based tests at 200 fast-check runs per property. packages/cli is tabquest explore |
replay | codegen. apps/web is React 19 + SVG: task picker, maze, nonvisual trace, replay controls, findings.

The explorer is the interesting part. Keystrokes change the DOM, so a single focus ring is not enough: we treat each
DOM signature — URL, open dialogs, expanded widgets, the ordered focusable ring — as a macro state, walk the Tab ring
inside it, and then, for every ring position and every key that mutates state, open a fresh browser context, replay the
shortest deterministic prefix, press the key and record where focus landed. That is bounded at 40 macro states, 80 ring
positions, depth 25 and 90 seconds per task, and the trace records when a bound was hit.

Classification is where the judgement lives. Rings are SCCs over Tab/Shift+Tab edges, but exits are judged with edges
of all keys. A ring that Escape leaves is an intentional-loop even though it is topologically closed; a trap requires
that no qualifying exit leaves, that no path returns to the page's top-level ring or the goal, and that the trace is not
truncated. Truncation never produces a trap verdict — an incomplete graph is not evidence of a prison. A native dialog
that Tabs through the body while still open stays an intentional loop, because the body vertex does not get to vote on
whether this is a dialog ring.

Determinism was a design constraint, not an afterthought: the recorder stabilises with two requestAnimationFrame ticks
and never sleeps, every trace is schema-checked, and tabquest replay --fail-on-diff re-runs a trace and compares node
sets, edge sets, findings and step order, ignoring only timings. The hosted demo is a static site that replays traces
recorded by CI; we never fake exploration in the browser, because synthetic KeyboardEvents do not move focus.
```

**Challenges**

```
Trap versus intentional loop. Our first classifier called every closed focus component a trap, which flagged a
perfectly good modal. Fixing it meant separating "the ring" (Tab edges) from "the exit" (all keys), adding the
top-level-ring comparison and the truncation rule, and encoding the whole thing as property-based tests so a later
refactor could not quietly reintroduce the false positive.

Fixtures that fail the journey but pass the scan. We had to write deliberately broken pages that no static rule would
flag: a div with a click handler, a keydown wrapper, an Escape handler that only calls preventDefault. They also had to
be plausible shops, with hand-drawn CSS ornaments and AA contrast, so the demo does not look like a test page.

Bounded search over state-changing keys. Pressing Escape mid-modal can leave you in a new macro state; re-opening a
dialog can create cycles. Every probe needs a fresh context and an exact replay of the prefix, or the results drift.
Keeping that deterministic under a 90-second budget took more care than the graph algorithms.
```

**Accomplishments**

```
The audit as measured on the deployed fixtures on 2026-12-02: the Cursed Checkout yields exactly one trap (container
"Join the Coven"), reproduced by a two-key replay, in 20.9 s; the fixed page completes with the keyboard alone in seven
keys in 62.2 s — inside the 90 s bound, trace not truncated, and the promo dialog reported as an intentional loop;
Haunted Settings is an intentional loop plus a completion in 6.1 s, never a trap. The same three runs replay
identically on a local fixtures build in 89.1 s (`3 traces replayed · all identical`).

A classifier that distinguishes a keyboard trap from a correctly built modal, with property-based tests for the
properties that distinguish them. Three themed fixtures that pass axe and still trap, block or complete a real
journey. A trace format with a JSON schema, deterministic replay and diffing. Nonvisual parity: every visual state has
a text equivalent, and our own UI passes axe with zero serious or critical violations in both themes — and it is built
to be audited by TabQuest itself. A static demo that needs no backend, on free hosting, with no tracking.
```

**What we learned**

```
Static accessibility tooling is necessary and insufficient. The failures that hurt most are behavioural and
state-dependent: a modal that traps, a button that is a div, a focus ring that loses focus to the body when it closes.
None of those are markup shapes; all of them are reachable by pressing keys in a loop, which is exactly what a bounded
explorer does well.

We also learned to be suspicious of our own output. A tool that reports traps needs a definition sharp enough to be
falsifiable — "no edge leaves the component" was not, and produced a false positive on a correct dialog on the first
run.
```

**What's next**

```
Firefox and WebKit runs, since tab order and dialog focus differ at the edges. Traps in iframes and shadow DOM, both
currently out of scope. Richer predicates (element visibility, ARIA state) so a task can express more than text and URL.
Recording a before/after pair per fix and treating the red-to-green transition as the regression signal.
```

### 1.3 "How this was made" field (if the form has one)

```
A two-person team, each running several coding agents. Claude Code (Opus) orchestrated, integrated and reviewed;
OpenCode workers on DeepSeek V4.1 Flash implemented most of the code from written briefs. Codex acted as senior
engineer and independent reviewer: it designed the two-level explorer and the determinism and acceptance criteria, and
wrote the follow-up fixes; the explorer itself, the AT1-AT4 harness and the golden-trace pipeline were implemented by
DeepSeek workers against that design. The original Kiro-format artefacts - the steering files, the first three specs,
the bugfix spec, the four hooks and the trap-hunter agent - were written by those agents too, in Kiro's formats (PRs
#44 and #63); the classifier core was implemented against those specs. The later ones - backwards-wisp, the GitHub
Action, the Kiro Power manifest and the hook-matcher rewrite - were produced in Kiro sessions, and their commits say
kiro-spec, kiro-pbt, kiro-cli or kiro-hook. docs/KIRO_LOG.md is the canonical record of work done inside Kiro itself
and lists only sessions that really happened: fifteen rows with their commits, and a session id wherever the CLI
recorded one (the trap walk and the Power activation rows have none) - from the kiro-cli + Playwright MCP walk that got
trapped in the shop (transcript and screenshot in docs/kiro-evidence/), through the backwards-wisp spec and its eight
property tests, the Kiro Power, the trap-hunter agent run and the Windows hook fix, to the reusable GitHub Action. One
thing is still pending and is not claimed: the on-screen red-to-green replay of the bugfix spec (issue #99). We would
rather say that than claim credit Kiro has not earned. Every commit names the tool that wrote it in its Built-With
trailer.
```

### 1.4 Best Student Project fields

Devpost asks for each student separately. Fill in and keep the wording short.

The rules for Best Student Project ask for all five of these **per member**; leaving one out can make the team
ineligible even if the rows look filled in.

| Field                | Team member 1                           | Team member 2                           |
| -------------------- | --------------------------------------- | --------------------------------------- |
| Full name            | `<name>`                                | `<name>`                                |
| LinkedIn profile URL | `<linkedin.com/in/…>`                   | `<linkedin.com/in/…>`                   |
| Student email        | `<you@school.edu>`                      | `<you@school.edu>`                      |
| Year **and** degree  | `<e.g. 3rd year, BSc Computer Science>` | `<e.g. 3rd year, BSc Computer Science>` |
| School / university  | `<school>`, `<country>`                 | `<school>`, `<country>`                 |

Use the school-issued address, not a personal one, and make sure the LinkedIn profile is public enough to open.

If the form asks whether the project was built during the event: **yes** — the repository history starts on
2026-12-01 (`git log --reverse` shows the bootstrap commit) and everything in it was written inside the event window.

---

## 2. Video (G-43)

**Target 2:45, hard limit 3:00.** 1280×720 is enough (Devpost re-encodes), 30 fps, mic close to your mouth. Record the
whole thing in one take if you can; cut only between shots.

### 2.1 Recording setup

- macOS: **Cmd+Shift+5** → "Record Selected Portion" → set 1280×720 → microphone on → Record.
- Browser at 100% zoom, bookmarks bar off, one tab only. Close Slack, mail and any other app that pops notifications.
- Have the terminal in a separate window at a readable font size (16 pt+) for Shots 5 and 6.
- **Pre-run the Shot 6 replay before you record** — it re-explores all three tasks and takes **89.1 s measured** (three
  fresh explorations), far longer than the 8-second slot. Run
  `node packages/cli/dist/bin.js replay traces/golden --base http://localhost:4731/` so the terminal shows only the
  `3 traces replayed · all identical` line, without pnpm's `ELIFECYCLE` noise. Keep that window visible; do not run it
  live in the shot. **Local base only:** the same command against the deployed fixtures reported **DIFFERENT** on
  2026-12-02 (Pages macro hashes drift from the goldens), which would read as a regression on camera.
- **Never kill a process you did not start.** Port 4173 can belong to another agent on this machine. Pick a free port
  and use the same one for the whole session (4731 below); `--strictPort` fails immediately if it is taken, in which case
  use 4732 and change every `4731` that follows:
  `pnpm --filter @tabquest/fixtures exec vite preview --port 4731 --strictPort --bypass-lock`
- Generate the trace the terminal shot uses, before recording (that preview running in another window):
  `pnpm build && pnpm tabquest explore tasks/cursed-checkout.task.json --base http://localhost:4731/ --out traces/cursed.json`
  — it exits 1 on purpose (that is the trap), and `traces/cursed.json` is what `codegen` reads in Shot 5.
- The fixture pages are keyboard-only: never show the mouse pointer except in Shot 2, where you hover the "x" and do
  **not** click it.

### 2.2 Shot list with exact keys and URLs

The shot list (nine shots, 2:45) and the verbatim voice-over are canonical in the pre-final script:
`git show 0e7ec76:docs/VIDEO_SCRIPT.md`. What this file keeps is the part that has to be true on the day, measured
on the deployed site on 2026-12-02:

| Flow                           | Keys (deployed fixture)                                                                                                                                                             |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cursed Checkout, into the trap | **6 × Tab** → _Checkout_ → **Enter** (focus lands on _Email_ in "Join the Coven") → **Escape ×3** does nothing; the modal stays open                                                |
| Cursed Checkout `?fixed=1`     | **6 × Tab** → _Checkout_ → **Enter** → **Escape** (focus returns to _Checkout_) → **3 × Tab** → _Place order_ → **Enter** → "Order placed"                                          |
| Haunted Settings               | **6 × Tab** → _Change familiar_ → **Enter** (focus on the familiar select) → **Escape** (focus returns to the button); **7 × Tab** → _Save settings_ → **Enter** → "Settings saved" |

### 2.3 What to say

Verbatim in the pre-final script, `git show 0e7ec76:docs/VIDEO_SCRIPT.md`, nine shots, ~370 words ≈ 148 s. Do not
ad-lib the claims; the narration notes at the bottom of that file list the words we never use.

### 2.4 The trace facts you may say out loud (measured 2026-12-02, deployed fixtures)

- Cursed Checkout: `Shift+Tab → Checkout`; `Enter → "Email"` inside "Join the Coven"; `Tab → "Join"`; `Tab → "Email"`;
  `Escape → focus stays on "Email"`. The trap's replay is **2 keys** (`Shift+Tab`, `Enter`). Explorer run:
  8 macro states · 36 nodes · 784 presses · **20.9 s**, not truncated; findings: one `trap`, one `blocked`.
- Fixed checkout: **7 keys** — `Shift+Tab, Enter, Escape, Tab, Tab, Tab, Enter` — reaches "Order placed".
  Explorer run: 17 macro states · 95 nodes · 2,589 presses · **62.2 s**, not truncated; findings: `intentional-loop` +
  `completed`.
- Haunted Settings: `Shift+Tab, Enter` → "Settings saved"; the dialog is an `intentional-loop`, never a trap.
  Explorer run: 2 macro states · 13 nodes · 162 presses · **6.1 s**.
- `tabquest replay traces/golden --base http://localhost:4731/`: **89.1 s**, final line
  `3 traces replayed · all identical`, exit **1** — exit 1 is the cursed fixture's trap, not a difference. Against the
  **deployed** base the same command reports **DIFFERENT** (macro hashes drift from the goldens), so run it locally.

### 2.5 Upload

1. YouTube → **Create → Upload video** → paste the file. Title: `TabQuest — find where keyboard users get lost
(Kiroween 2026)`. Description: one line + the live URL and repo URL.
2. Visibility **Public** (not Unlisted — the rules want a public URL), not "made for kids".
3. **No copyrighted audio.** Voice-over only, or music you can prove a licence for. This is a hackathon rule.
4. Wait for HD processing, then copy the URL into the Devpost video field and tell the orchestrator so the README can
   carry it.

---

## 3. Blog + social (G-44)

### 3.1 dev.to post

- Platform: dev.to, your own account.
- Title: `The checkout that passes axe and still traps you`
- Tags (dev.to allows four): `kiroweenhackathon26`, `a11y`, `testing`, `playwright`
- The post must say it was built for Kiroween 2026 — the body below already does.
- **The Bonus Blog rules want a post about both Kiro and the project.** The body carries a "What Kiro had to do with
  it" section for exactly that: the `.kiro/` steering and specs, and the real Kiro CLI + Playwright MCP session that got
  trapped in the shop. Do not cut that section.
- Body: paste everything from `# The checkout that passes axe and still traps you` down to the end of the "Try it"
  section in [`docs/BLOG_DRAFT.md`](BLOG_DRAFT.md) (stop before "Social post"). It renders as-is: headings, bullet list
  and links are standard markdown.

If you prefer to copy from the terminal, run `sed -n '1,/^---$/p' docs/BLOG_DRAFT.md | sed '$d'` and copy the
output — it starts at the post title and ends at its tag line, without the social block.

### 3.2 Social post (272 characters, limit 280)

The Bonus rules for the social post are specific: it must **start** with `#KiroweenHackathon26` and describe your
favourite thing about Kiro and how it changed your development approach. This text does both; do not move the hashtag.

```
#KiroweenHackathon26 My favourite thing about Kiro is spec-first thinking: writing requirements before code changed how I brief my agents. TabQuest turns keyboard-only navigation into a haunted maze and flags the traps axe cannot see. https://haadesx.github.io/Kiroween26/
```

Post it publicly (LinkedIn, X, Mastodon — whichever the rules allow), keep the link clickable, and copy the post URL
into the checklist.

---

## 4. Final checklist

Each line names its GOAL item and how you know it is done.

| #   | Item                                                                                      | GOAL     | Done when                                                                                                     |
| --- | ----------------------------------------------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------- |
| 1   | Video recorded, under 3:00 (target 2:45), keyboard-only, no copyrighted audio             | **G-43** | The YouTube URL is public and plays in an incognito window                                                    |
| 2   | Blog published, states Kiroween 2026, carries `#KiroweenHackathon26`                      | **G-44** | The dev.to URL is public                                                                                      |
| 3   | Social post published with `#KiroweenHackathon26`                                         | **G-44** | The post URL exists and the hashtag is in it                                                                  |
| 4   | Devpost submitted: Costume Contest, name, tagline, story, tags, repo, live URL, video URL | **G-45** | Devpost shows "Submitted", not "Draft"                                                                        |
| 5   | Best Student Project fields filled for both members                                       | **G-45** | Both member rows saved on the submission                                                                      |
| 6   | `docs/KIRO_WRITEUP.md` merged and the site footer link resolves                           | **G-41** | PR #92 merged and `curl -sI https://github.com/Haadesx/Kiroween26/blob/main/docs/KIRO_WRITEUP.md` returns 200 |
| 7   | `dev → main` merged, tagged `v1.0-submission`, repo public, MIT visible in About          | **G-46** | `git tag` shows `v1.0-submission`; the repo page shows "MIT license"                                          |
| 8   | README carries the live URL, the judge tour and the tooling disclosure                    | **G-40** | The repo's README shows them on `main`                                                                        |
| 9   | Live site smoke green after the final deploy                                              | **G-33** | `node scripts/smoke-deployed.mjs` prints `20/20 checks passed`                                                |
| 10  | Devpost field "Try it out" opens the live app, not a 404                                  | **G-45** | Click it once from the submitted page                                                                         |
| 11  | Bonus Kiro Crew App public: `Haadesx/tabquest-patrol`                                     | **G-37** | <https://github.com/Haadesx/tabquest-patrol> returns 200 and the README explains it                           |

---

## Appendix — what was verified today (`dev` @ `c17d34a`, deployed site, 2026-12-02)

```
$ E2E_FIXTURES_PORT=47913 E2E_WEB_PORT=47914 pnpm verify
  packages/core 26 passed · apps/web 148 passed · packages/explorer 58 passed · packages/cli 27 passed
  scripts 29 passed · contracts OK (3348fc169138) · .kiro tracked (6 paths) · schema ok
  apps/fixtures test:e2e 11 passed · apps/web test:e2e 22 passed
  provenance: 374 commits, 15 KIRO_LOG rows, 0 failure(s), 125 warning(s), 13 kiro commit(s)
  exit 0

$ node scripts/smoke-deployed.mjs
  20/20 checks passed   (live site; reproducible from docs/VERIFY_REPORT.md at ad78a9c)

$ explore against https://haadesx.github.io/Kiroween26/fixtures/ (2026-12-02)
  cursed:  8 macro states ·  36 nodes ·   784 presses · 20,927 ms · trap + blocked · 21.4 s wall
  fixed:  17 macro states ·  95 nodes · 2,589 presses · 62,209 ms · intentional-loop + completed (7 keys) · 62.6 s wall
  haunted: 2 macro states ·  13 nodes ·   162 presses ·  6,129 ms · intentional-loop + completed (2 keys) · 6.5 s wall

$ node packages/cli/dist/bin.js replay traces/golden --base http://localhost:4731/
  3 traces replayed · all identical · exit 1 (the cursed fixture's trap) · 89.1 s
  The same command against the deployed base reported DIFFERENT: macro hashes drift from the goldens there.

Deployed key counts: 6 × Tab → Checkout; Enter → focus on Email; Escape ×3 does nothing.
  Fixed: Escape returns focus to Checkout, then Tab ×3 → Ship to → Ship method → Place order, Enter → "Order placed".
  Settings: 6 × Tab → Change familiar, Enter opens the dialog, Escape returns focus to the button; 7 × Tab → Save settings.
Deployed markup: possess panel 1 · judges tour 1 · #gift-wrap in the cursed cart 1 · Export test enabled 1.
```

Tagline length: 51 characters. Social post: 272 characters, starting with the required hashtag. Both checked by
script, not by eye.
