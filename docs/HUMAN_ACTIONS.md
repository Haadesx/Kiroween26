# Morning handoff — the three things only Hades can do

> Written against `dev` @ `98542ea` and checked against the **deployed** site. Every URL, key sequence, count and
> command below was executed on that tree; the appendix lists what was run and what it printed. Two sources stay
> canonical if this file drifts: [`docs/DEVPOST.md`](DEVPOST.md) for the form text and
> [`docs/VIDEO_SCRIPT.md`](VIDEO_SCRIPT.md) for the shot list.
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
  "Possess the wisp" panel are all deployed (checked today).
- **Goldens are recorded:** `traces/golden/` now holds all three traces (Cursed Checkout 5 steps, fixed 7, Haunted
  Settings 2; recorded by the *Golden traces* workflow, committed by the bot). The **deployed** app can lag a deploy behind
  `dev`: if a task still says "Not recorded yet", run `gh workflow run deploy.yml --ref dev` and wait for Pages, then
  confirm each task shows a trace before recording Shots 3 and 4.
- **Kiro evidence is real and recorded:** `docs/KIRO_LOG.md` has one row (a `kiro-cli` + Playwright MCP session that got
  trapped in "Join the Coven", with transcript and screenshot in `docs/kiro-evidence/`). Nothing in these materials
  claims more than that.
- **Known gap to chase before submitting:** `docs/KIRO_WRITEUP.md` does not exist yet, so the site footer's
  "Kiro write-up" link currently 404s. That is G-41, not yours to write — ask the orchestrator/teammate.

---

## 1. Devpost form (G-45)

### 1.1 Basics — copy these exactly

| Field | Value |
|---|---|
| Project name | `TabQuest` |
| Tagline (51 characters, limit is 60) | `Find where keyboard users get lost — before they do` |
| Category / track | **Costume Contest** (Kiroween 2026) |
| Repository URL | `https://github.com/Haadesx/Kiroween26` |
| "Try it out" link | `https://haadesx.github.io/Kiroween26/` |
| Video demo URL | `<paste the YouTube URL after step 2>` |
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
swallows Escape and offers a mouse-only "x" to close. It passes axe with zero violations. A keyboard user cannot leave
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
```

**How we built it**

```
A pnpm monorepo in TypeScript, Node 22. apps/fixtures holds three static Vite pages: the cursed checkout, the same
page with ?fixed=1, and a correctly built native dialog settings page — all three pass axe with zero violations, which
is the point. packages/explorer holds the recorder, the two-level bounded explorer, the trace writer and the code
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
The audit as measured on our own fixtures: the Cursed Checkout yields exactly one trap (container "Join the Coven"),
reproduced by a two-key replay in about 20 seconds; the fixed page completes with the keyboard alone in seven keys in
about a minute — 56 s on my Mac, 60.7–61.7 s on the Linux CI runners, always inside the 90 s bound — with an untruncated
trace; Haunted Settings is an intentional loop plus a completion, never a trap.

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
currently out of scope. A GitHub Action that audits a PR preview against a task file and comments with the trace.
Richer predicates (element visibility, ARIA state) so a task can express more than text and URL. Recording a
before/after pair per fix and treating the red-to-green transition as the regression signal.
```

### 1.3 "How this was made" field (if the form has one)

```
A two-person team, each running several coding agents. Claude Code (Opus) orchestrated, integrated and reviewed;
OpenCode workers on DeepSeek V4.1 Flash implemented most of the code from written briefs. Codex acted as senior
engineer and independent reviewer: it designed the two-level explorer and the determinism and acceptance criteria, and
wrote the follow-up fixes; the explorer itself, the AT1-AT4 harness and the golden-trace pipeline were implemented by
DeepSeek workers against that design. The Kiro steering files and specs in .kiro/ were written by those agents in
Kiro's formats, and the classifier core was implemented against those specs. docs/KIRO_LOG.md is the canonical record
of work done inside Kiro itself and lists only sessions that really happened - so far one: a kiro-cli + Playwright MCP
session that walked the deployed checkout and got trapped, with its transcript and screenshot in docs/kiro-evidence/.
We would rather say that than claim credit Kiro has not earned. Every commit names the tool that wrote it in its
Built-With trailer.
```

### 1.4 Best Student Project fields

Devpost asks for each student separately. Fill in and keep the wording short.

The rules for Best Student Project ask for all five of these **per member**; leaving one out can make the team
ineligible even if the rows look filled in.

| Field | Team member 1 | Team member 2 |
|---|---|---|
| Full name | `<name>` | `<name>` |
| LinkedIn profile URL | `<linkedin.com/in/…>` | `<linkedin.com/in/…>` |
| Student email | `<you@school.edu>` | `<you@school.edu>` |
| Year **and** degree | `<e.g. 3rd year, BSc Computer Science>` | `<e.g. 3rd year, BSc Computer Science>` |
| School / university | `<school>`, `<country>` | `<school>`, `<country>` |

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
- **Pre-run the Shot 6 replay before you record** — it re-explores all three tasks and takes **84 s measured** (three
  fresh explorations), far longer than the 23-second slot. Run
  `node packages/cli/dist/bin.js replay traces/golden --base http://localhost:4731/` so the terminal shows only the trace
  diff and the `3 traces replayed · all identical` line, without pnpm's `ELIFECYCLE` noise. Keep that window visible; do
  not run it live in the shot.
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

The key counts are measured on the deployed site: six Tabs reach **Checkout** (skip link, logo, two Remove buttons,
gift-wrap, Checkout).

| # | Time | Screen / URL | What you do (exact keys) |
|---|---|---|---|
| 1 | 0:00–0:14 | `https://haadesx.github.io/Kiroween26/fixtures/cursed-checkout/` | Tab ×6 → on "Checkout" press Enter → the "Join the Coven" modal opens with focus on Email → Escape ×3 (nothing happens) |
| 2 | 0:14–0:30 | same URL | Show the axe result for it (0 violations) as a screenshot/cutaway; back on the page hover the "×" (mouse only, do not click) |
| 3 | 0:30–1:00 | `https://haadesx.github.io/Kiroween26/` | Task picker → **Cursed Checkout** → **Summon** (or Space) → let the wisp walk → cut to the trace list at the Escape step → findings panel "trap in dialog Join the Coven" |
| 4 | 1:00–1:18 | same app | Picker → **Haunted Settings** (purple ward, intentional-loop) → **Try it yourself** → in the fixture, activate **Change familiar** (Enter) → **Escape** (focus returns to the button) |
| 5 | 1:18–1:42 | `https://haadesx.github.io/Kiroween26/fixtures/cursed-checkout/?fixed=1` then terminal | Tab ×6 → Enter → Escape (focus back on Checkout) → Tab ×3 → Enter on "Place order" → "Order placed". Then terminal: `pnpm tabquest codegen traces/cursed.json --out tests/generated` → red run → same spec with `TABQUEST_TASK_URL='http://localhost:4731/cursed-checkout/?fixed=1'` → green |
| 6 | 1:42–2:05 | terminal (pre-run) + the app | Show the finished output of `pnpm tabquest replay traces/golden --base http://localhost:4731/`: it ends with `3 traces replayed · all identical`. It takes ~85 s (measured 84 s), so it was run before recording. It exits **1** because the Cursed Checkout has a real trap — that is the verdict, not a mismatch (see 2.4). |
| 7 | 2:05–2:22 | `https://haadesx.github.io/Kiroween26/` | Skip link → task picker → controls → trace list (the current step has aria-current) → toggle **High contrast**; point at the banner "Bounded keyboard audit — not a WCAG certification" |
| 8 | 2:22–2:45 | app → address bar → repo → title card | Back to the app mid-replay, show the URL, cut to `https://github.com/Haadesx/Kiroween26` with the MIT licence visible, end on the title card |

### 2.3 What to say (verbatim, ~375 words ≈ 150 seconds)

**Shot 1:** "This is a checkout that passes axe with zero violations. Now watch what happens when you only have a
keyboard."

**Shot 2:** "axe checks markup. It cannot tell you that this promo modal wraps Tab inside itself, swallows Escape, and
hides its only close button behind a mouse click. Static tools test rules. Nobody tests the journey."

**Shot 3:** "TabQuest does. I pick a task — reach 'Order placed' — and press Summon. These are real keystrokes, recorded
in a real browser. The will-o'-the-wisp is focus, walking room to room. One room turns blood-red: no keyboard exit. And
the trace tells the story in text: the Escape step, where focus stays on the Email textbox inside the Join the Coven
dialog."

**Shot 4:** "Same tool, a modal built correctly. This is a native dialog with Escape wired up. The ward is purple, not
red, because the loop has a door. TabQuest calls it an intentional loop, and never a trap. That distinction is the whole
point."

**Shot 5:** "Here's the fixed page. Escape closes the promo, focus returns to the checkout button, Place order is a real
button, and the order completes with the keyboard alone. TabQuest exports the finding as a Playwright test. It's red
against the broken page, and green against the fixed one. A bug report that can't rot."

**Shot 6:** "Under the hood: every keystroke becomes an edge between focus states. Rings are computed with Tarjan's
algorithm, and exits are judged separately, so a closed loop with a working Escape stays an intentional loop. It's
bounded — forty states, ninety seconds — and deterministic: the same run, twice, produces the same graph."

**Shot 7:** "Everything visual has a text equivalent: the trace list, the live region, the maze's descriptions, both
themes. We ran TabQuest on TabQuest: no traps, no blocked paths. It's a bounded audit, not a WCAG certification, and it
says so on the banner."

**Shot 8:** "TabQuest turns keyboard navigation into a maze you can see, and tells you exactly where it traps people. The
demo and the source are below. Built for Kiroween 2026. Find where keyboard users get lost — before they do."

### 2.4 The trace facts you may say out loud (verified today)

- Cursed Checkout: Shift+Tab → Checkout; Enter → "Email" inside "Join the Coven"; Tab → "Join"; Tab → "Email";
  Escape → focus stays on "Email". The trap's replay is **2 keys** (Shift+Tab, Enter).
- Fixed checkout: **7 keys** — Shift+Tab, Enter, Escape, Tab, Tab, Tab, Enter — reaches "Order placed".
- Haunted Settings: Shift+Tab, Enter → "Settings saved"; the dialog is reported as an `intentional-loop`, never a trap.
- `tabquest replay` exits **1** on the goldens even when every trace is identical, because the Cursed Checkout genuinely has
  a trap and exit 1 means "there is a trap or blocked finding", not "something changed". Measured on this tree: 84 s,
  final line `3 traces replayed · all identical`, exit 1. On camera, read that line, not the exit code. Running it through
  `node packages/cli/dist/bin.js` instead of `pnpm tabquest` keeps pnpm's `ELIFECYCLE` line off the screen.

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

| # | Item | GOAL | Done when |
|---|---|---|---|
| 1 | Video recorded, under 3:00 (target 2:45), keyboard-only, no copyrighted audio | **G-43** | The YouTube URL is public and plays in an incognito window |
| 2 | Blog published, states Kiroween 2026, carries `#KiroweenHackathon26` | **G-44** | The dev.to URL is public |
| 3 | Social post published with `#KiroweenHackathon26` | **G-44** | The post URL exists and the hashtag is in it |
| 4 | Devpost submitted: Costume Contest, name, tagline, story, tags, repo, live URL, video URL | **G-45** | Devpost shows "Submitted", not "Draft" |
| 5 | Best Student Project fields filled for both members | **G-45** | Both member rows saved on the submission |
| 6 | `docs/KIRO_WRITEUP.md` exists and the site footer link resolves | **G-41** | `curl -sI https://github.com/Haadesx/Kiroween26/blob/main/docs/KIRO_WRITEUP.md` returns 200 |
| 7 | `dev → main` merged, tagged `v1.0-submission`, repo public, MIT visible in About | **G-46** | `git tag` shows `v1.0-submission`; the repo page shows "MIT license" |
| 8 | README carries the live URL, the judge tour and the tooling disclosure | **G-40** | The repo's README shows them on `main` |
| 9 | Live site smoke green after the final deploy | **G-33** | `node scripts/smoke-deployed.mjs` prints `20/20 checks passed` |
| 10 | Devpost field "Try it out" opens the live app, not a 404 | **G-45** | Click it once from the submitted page |

---

## Appendix — what was verified today (dev @ `98542ea`, deployed site)

```
$ pnpm verify
  packages/core 26 passed · apps/web 80 passed · packages/explorer 57 passed · packages/cli 27 passed
  scripts 29 passed · contracts OK · .kiro tracked · schema ok
  apps/fixtures test:e2e 11 passed · apps/web test:e2e 13 passed
  provenance: 0 failure(s) · 1 kiro commit

$ node scripts/smoke-deployed.mjs
  20/20 checks passed   (app, 3 fixtures, axe on all four, export downloads a .spec.ts, no console errors)

$ pnpm tabquest explore tasks/cursed-checkout.task.json --base http://localhost:4730/ --out /tmp/cursed.json
  exit 1 · findings: trap in dialog "Join the Coven" (replay Shift+Tab, Enter) + blocked · ≈20 s · not truncated

$ pnpm tabquest explore tasks/cursed-checkout-fixed.task.json --base http://localhost:4730/ --out /tmp/fixed.json
  exit 0 · completed in 7 keys (Shift+Tab, Enter, Escape, Tab, Tab, Tab, Enter) · ≈56 s here (60.7–61.7 s on Linux CI) · not truncated

$ pnpm tabquest explore tasks/haunted-settings.task.json --base http://localhost:4730/ --out /tmp/settings.json
  exit 0 · intentional-loop + completed in 2 keys (Shift+Tab, Enter) · ≈5 s

$ node packages/cli/dist/bin.js replay traces/golden --base http://localhost:4731/
  3 traces replayed · all identical
  exit 1 in 84 s — exit 1 is the cursed fixture's trap, not a difference (see 2.4)

Deployed markup: possess panel 1 · judges tour 1 · #gift-wrap in the cursed cart 1
Key counts on the deployed fixture: 6 × Tab → Checkout; after Enter, focus = Email; after Escape (fixed), focus = Checkout,
then Tab ×3 → Ship to, Ship method, Place order
```

Tagline length: 51 characters. Social post: 272 characters, starting with the required hashtag. Both checked by
script, not by eye.
