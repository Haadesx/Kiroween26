# TabQuest — demo video script (2:45 total)

Kiroween 2026 · Costume Contest · hard limit 3:00, target 2:45. 1920×1080, browser at 100% zoom, bookmarks bar off,
mouse never touches the page except where the script says so. Captions on. No music we do not own.

**Timing with Shot 5b (added 2026-12-03):** 5b adds 33 s. To stay under the 3:00 hard limit, Shot 4 keeps only
the purple ward and the intentional-loop finding (18 s to 8 s, drop the Try it yourself walk), Shot 8 drops its second
beat (17 s to 10 s) and Shot 9 closes on the URL sooner (35 s to 25 s): about 2:51 in total. The shot headings below
still carry the original 2:45 times.

**Voice-over budget:** ~370 words at ~150 wpm ≈ 148 s, leaving ~17 s of breathing room in the 165 s runtime.

Every URL is the deployed site (<https://haadesx.github.io/Kiroween26/>) unless a shot says localhost. The one
localhost shot is the `tabquest replay` terminal in Shot 6, and it has to be local: measured on 2026-12-02, the same
command against the deployed fixtures reports **DIFFERENT** because the Pages build's macro hashes drift from the
goldens CI recorded, while against the repo's own fixtures build it prints `3 traces replayed · all identical`.

---

## Shot 1 — 0:00–0:05 · The contrast (hook)

- **On screen:** split screen, no voice for the first second. Left: the axe result for `/fixtures/cursed-checkout/` —
  **0 serious or critical violations on load** (WCAG 2 A/AA tags, as the fixture suite asserts), large. Right: the same
  page with the "Join the Coven" modal open, focus ring stuck on Email, the "×" visibly not focused. Caption:
  _axe: 0 serious/critical on load. cannot check out._
- **VO:** "This checkout passes axe with zero serious or critical violations on load. A keyboard user cannot buy
  anything."

## Shot 2 — 0:05–0:18 · Why the scan misses it

- **On screen:** the modal close-up. Hover the "×" (mouse only, do not click) so it is obvious it is a `<div>`.
  Cut to `/fixtures/cursed-checkout/`: **6 × Tab** lands on _Checkout_ → **Enter** opens the modal with focus on
  _Email_ → **Escape ×3** does nothing.
- **VO:** "axe checks markup. It cannot tell you that this promo wraps Tab inside itself, swallows Escape, and hides
  its only close button behind a mouse click. Static tools test rules. Nobody tests the journey."

## Shot 3 — 0:18–0:48 · TabQuest finds it

- **On screen:** `/` (TabQuest). Task picker → **Cursed Checkout** → **Summon** (or Space). The wisp walks the rooms;
  one room turns blood-red with the "No keyboard exit" sigil. Cut to the trace list at the Escape step:
  _Escape → focus stays on "Email" textbox in dialog "Join the Coven"_. Then the findings panel: **trap in dialog
  "Join the Coven"**.
- **VO:** "TabQuest does. I pick a task — reach 'Order placed' — and press Summon. These are real keystrokes, recorded
  in a real browser. The will-o'-the-wisp is focus, walking room to room. One room turns blood-red: no keyboard exit.
  And the trace tells the story in text: the Escape step, where focus stays on the Email textbox inside the Join the
  Coven dialog."

## Shot 4 — 0:48–1:06 · The modal that is allowed to loop

- **On screen:** task picker → **Haunted Settings**. Purple ward, findings read **intentional-loop**, zero traps.
  **Try it yourself** → `/fixtures/haunted-settings/`: **6 × Tab** lands on _Change familiar_ → **Enter** opens the
  dialog (focus on the familiar select) → **Escape** closes it and focus returns to _Change familiar_.
- **VO:** "Same tool, a modal built correctly. A native dialog with Escape wired up. The ward is purple, not red,
  because the loop has a door. TabQuest calls it an intentional loop, and never a trap. That distinction is the whole
  point."

## Shot 5 — 1:06–1:30 · The fixed page, and a test that stays red

- **On screen:** `/fixtures/cursed-checkout/?fixed=1`, keyboard only: **6 × Tab** to _Checkout_ → **Enter** → **Escape**
  (focus returns to _Checkout_) → **3 × Tab** to _Place order_ → **Enter** → "Order placed". Then terminal:
  `pnpm tabquest codegen traces/cursed.json --out tests/generated`, then the red run **against the port this session
  uses**: `TABQUEST_BASE_URL=http://localhost:4731/ pnpm exec playwright test tests/generated` — red on the cursed page.
  Cut, same spec pointed at the fixed page with the full URL:
  `TABQUEST_TASK_URL='http://localhost:4731/cursed-checkout/?fixed=1' pnpm exec playwright test tests/generated` — green.
- **VO:** "Here's the fixed page. Escape closes the promo, focus returns to the checkout button, Place order is a real
  button, and the order completes with the keyboard alone. TabQuest exports the finding as a Playwright test. Red
  against the broken page, green against the fixed one. A bug report that can't rot."

## Shot 5b — after Shot 5 · A real-life test (33 s)

- **On screen:** the pre-cut clip `real-world-monaco-short.mp4` (recorded by `scripts/broll-real/record.mjs`, cut by
  `LIB=monaco SHORT=1 node scripts/broll-real/edit.mjs`; the ~48 s long cut is `real-world-monaco-segment.mp4`, and
  the same pair exists for Ace and for tingle.js with `LIB=ace` and `LIB=tingle`; they run 35 s and each needs its
  own VO, below).
  Monaco Editor 0.52.2, the editor inside VS Code, loaded exactly as published (`examples/real-world/monaco-tab-trapping/`): two **Tab**s reach
  the editor, more **Tab**s only indent, **Shift+Tab** and **Escape** do not get out. Then TabQuest with that
  recording picked under "Real libraries, as published": the ghost on _Editor content_ and the **Keyboard trap**
  card. **Show fix**: the trap card is gone. Then the fixed page: **Tab** leaves the editor, **Enter** shows "Terms
  accepted". End card: Ace and CodeMirror 5 trap Tab too; the tingle.js modal drops focus when it closes.
- **VO:** "That was our test shop. So we pointed TabQuest at real code: Monaco, the editor inside VS Code, exactly as
  published. A keyboard user tabs in, and Tab only indents. Shift+Tab, Escape: still stuck. TabQuest names it, a
  keyboard trap in the editor. Switch on Monaco's own Tab-moves-focus mode and the trap is gone. Ace and CodeMirror
  trap Tab the same way."
- **VO if the Ace clip is used instead:** "So we pointed TabQuest at real code: Ace, the editor behind Cloud9, exactly
  as published. A keyboard user tabs in, and Tab only indents. Shift+Tab, Escape: still stuck. TabQuest names it, a
  keyboard trap in the editor. Switch on Ace's own keyboard-accessibility mode and the trap is gone."
- **VO if the tingle.js clip is used instead:** "So we pointed TabQuest at a real popup library: tingle.js, exactly as
  published. The notice opens, but focus stays behind it, and closing it drops focus on the page, so Tab starts over at
  the top. TabQuest names it: focus lost. Move focus in and back out in tingle's own open and close callbacks, page code
  rather than a library option, and no focus is lost."

## Shot 6 — 1:30–1:38 · How it works (8 s)

- **On screen:** quick cut between the trace list beside the maze and the finished output of
  `node packages/cli/dist/bin.js replay traces/golden --base http://localhost:4731/`: last line
  `3 traces replayed · all identical`. Pre-recorded; it takes about 89 s, so do not run it live.
- **VO:** "Every keystroke becomes an edge between focus states. Rings are Tarjan SCCs, exits are judged separately,
  and the same run twice produces the same graph."

## Shot 7 — 1:38–1:53 · Kiro (15 s)

- **If the red→green hook recording exists** (`docs/KIRO_LOG.md` row supplied by issue #99): **On screen:** Kiro with
  the `cursed-checkout-trap-fix` spec open; the hook fires on save and replays `traces/golden/cursed-checkout.trace.json`;
  terminal goes red → green. **VO:** "A Kiro hook replayed the audit from the bugfix spec on save — red to green, with
  nobody touching a mouse." The spec and the fix in it are DeepSeek-authored (`.kiro/specs/cursed-checkout-trap-fix`,
  PR #63), so the shot credits Kiro with the replay, not the authorship.
- **Otherwise** (today's state): **On screen:** the backwards-wisp spec in Kiro (`.kiro/specs/backwards-wisp`), then a
  fast cut of its property tests passing (`pnpm --filter @tabquest/web test`), and the Kiro Power loading in
  `kiro-cli`. **VO:** "Kiro wrote this feature from a spec: requirements, then eight correctness properties, then the
  code and its tests. The same Kiro sessions built the reusable Action and the Power this demo can hand to your repo."

Either way: saying "Kiro wrote the fix" (implementation) needs a Kiro-authored implementation commit **and** a
`KIRO_LOG` row for it. A hook replay, or issue #99 closing, establishes that the audit ran — never who wrote the fix.

## Shot 8 — 1:53–2:10 · Nonvisual parity, and its own medicine

- **On screen:** tab through the TabQuest page itself: skip link, task picker, controls, the trace list with
  `aria-current="step"`, the live region text as a step changes. Toggle **High contrast**. Banner visible: "Bounded
  keyboard audit — not a WCAG certification".
- **VO:** "Everything visual has a text equivalent: the trace list, the live region, the maze's descriptions, both
  themes. We ran TabQuest on TabQuest — no traps, no blocked paths. It is a bounded audit, not a WCAG certification,
  and it says so on the banner."

## Shot 9 — 2:10–2:45 · Close

- **On screen:** back to `/` mid-replay, then the address bar, then the repo, then the root `action.yml` for two
  seconds, then the title card: **TabQuest — find where keyboard users get lost, before they do**.
- **VO:** "TabQuest turns keyboard navigation into a maze you can see, and tells you exactly where it traps people.
  The same audit runs as a GitHub Action on your next pull request. Demo and source below. Built for Kiroween 2026.
  Find where keyboard users get lost — before they do."

---

## Pre-flight checklist (before hitting record)

1. **Goldens present for all three tasks** (`traces/golden/*.trace.json`): cursed = trap + blocked, fixed =
   intentional-loop + completed, settings = intentional-loop + completed, zero traps in the last two. The deployed app
   shows a recordedAt line under the maze; if a task says "No maze map yet", run `gh workflow run deploy.yml --ref dev`
   and wait for Pages.
2. **Deployed fixtures behave as scripted** (measured 2026-12-02): 6 Tabs → _Checkout_; Enter → _Email_; Escape ×3 does
   nothing. Fixed: Escape returns focus to _Checkout_, then 3 Tabs → _Place order_, Enter → "Order placed". Settings:
   6 Tabs → _Change familiar_, Enter opens the dialog, Escape returns focus to the button.
3. **The Shot 6 replay is local and pre-recorded** against `http://localhost:4731/`; it prints
   `3 traces replayed · all identical` in ~89 s and exits **1** because the Cursed Checkout genuinely has a trap. Do not
   run it against the deployed base: measured DIFFERENT there (macro hashes drift), which would look like a regression
   on camera.
4. **One preview at a time.** The fixtures e2e suite wants port 4273 and the web suite 4274; kill any stray
   `vite preview` of your own before recording. Never kill a process you did not start.
5. **"Try it yourself" resolves** to `…/fixtures/<task>/` on the deployed URL.
6. **Keyboard-only discipline:** no mouse cursor on the fixture pages except the deliberate hover on the "×" in Shot 2
   (hover, never click).
7. **Captions** on, on-screen text ≥ 18 px so it survives 1080p compression.
8. **Audio:** voice-over only, or music you can prove a licence for. No copyrighted tracks.
9. **Runtime check:** under 3:00, ideally 2:45; trim Shot 6 first if long.

## Narration notes

- Say "bounded keyboard audit", never "WCAG compliant" or "certified".
- Say "axe" and "zero serious or critical violations **on load**" (WCAG 2 A/AA tags) — that is what the fixture suite
  and the smoke check assert. Never say "zero violations" unqualified, and do not cite a Lighthouse result: we have not
  recorded one.
- Say "intentional loop" for the settings dialog, never "trap".
- Say "no traps, no blocked paths" for the self-audit only because the dogfood run on `dev` is green (run
  [46870071882](https://github.com/Haadesx/Kiroween26/actions/runs/46870071882): one `completed`, zero trap/blocked).
- Do not say Kiro wrote the bugfix unless `docs/KIRO_LOG.md` has a row for the implementation itself. A hook replay, or
  issue [#99](https://github.com/Haadesx/Kiroween26/issues/99) closing, establishes that the audit ran — not who wrote
  the fix.
- The word "haunted" belongs to the visuals, not the claims: keep the technical sentences plain.
