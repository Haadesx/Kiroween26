# TabQuest — demo video script (2:45 total)

Kiroween 2026 · Costume Contest · hard limit 3:00, target 2:45. 1920×1080, browser at 100% zoom, bookmarks bar off,
mouse never touches the page except where the script says so. Captions on. No music we do not own.

**Voice-over budget:** ~375 words at ~150 wpm ≈ 150 s, leaving ~15 s of breathing room in the 165 s runtime.

Every URL below is the deployed site (<https://haadesx.github.io/Kiroween26/>) unless a shot says localhost. Both are the
same static build.

---

## Shot 1 — 0:00–0:14 · The trap

- **On screen:** `/fixtures/cursed-checkout/`. The cart, "Potions & Peril". Tab to
  *Checkout*, press **Enter**, then **Escape** three times. The "Join the Coven" modal does not move.
- **VO:** "This is a checkout that passes axe with zero violations. Now watch what happens when you only have a
  keyboard."

## Shot 2 — 0:14–0:30 · The scan that says it is fine

- **On screen:** split — the axe result for the same URL (0 violations, wcag2a/2aa), then a close-up of the modal with
  the focus ring stuck on the Email field. Hover the non-focusable "×" so the viewer sees it is a `<div>`.
- **VO:** "axe checks markup. It cannot tell you that this promo modal wraps Tab inside itself, swallows Escape, and
  hides its only close button behind a mouse click. Static tools test rules. Nobody tests the journey."

## Shot 3 — 0:30–1:00 · TabQuest finds it

- **On screen:** `/` (TabQuest). Pick **Cursed Checkout** in the task picker, press **Summon** (or Space). The wisp
  walks the rooms; one room turns blood-red with the "No keyboard exit" sigil. Cut to the trace list scrolled to the
  Escape step: *Escape → focus stays on "Email" textbox in dialog "Join the Coven"*. Then the findings panel:
  **trap in dialog "Join the Coven"**.
- **VO:** "TabQuest does. I pick a task — reach 'Order placed' — and press Summon. These are real keystrokes, recorded
  in a real browser. The will-o'-the-wisp is focus, walking room to room. One room turns blood-red: no keyboard exit.
  And the trace tells the story in text: the Escape step, where focus stays on the Email textbox inside the Join the
  Coven dialog."

## Shot 4 — 1:00–1:18 · The modal that is allowed to loop

- **On screen:** switch the task picker to **Haunted Settings**. The maze draws a purple warded circle; findings read
  **intentional-loop**, zero traps. Press **Try it yourself** to show `/fixtures/haunted-settings/`, open *Change
  familiar*, press **Escape**, focus returns to the opener.
- **VO:** "Same tool, a modal built correctly. This is a native dialog with Escape wired up. The ward is purple, not
  red, because the loop has a door. TabQuest calls it an intentional loop, and never a trap. That distinction is the
  whole point."

## Shot 5 — 1:18–1:42 · The fixed page, and a test that stays red

- **On screen:** `/fixtures/cursed-checkout/?fixed=1`, keyboard only: Tab → Checkout → Enter → Escape (focus returns to
  Checkout) → Tab to *Place order* → Enter → "Order placed". Then a terminal, in the repo:
  `pnpm tabquest codegen traces/cursed.json --out tests/generated` and
  `pnpm exec playwright test tests/generated` — red on the cursed page. Cut, same command with
  `TABQUEST_TASK_URL=…?fixed=1` — green.
- **VO:** "Here's the fixed page. Escape closes the promo, focus returns to the checkout button, Place order is a real
  button, and the order completes with the keyboard alone. TabQuest exports the finding as a Playwright test. It's red
  against the broken page, and green against the fixed one. A bug report that can't rot."

## Shot 6 — 1:42–2:05 · How it works

- **On screen:** the trace list beside the maze, then a quick terminal run of
  `pnpm tabquest replay traces/golden --fail-on-diff` finishing clean. Optional cutaway: the Mermaid diagram from the
  README (fixtures → recorder → explorer → core → trace → UI/codegen).
- **VO:** "Under the hood: every keystroke becomes an edge between focus states. Rings are computed with Tarjan's
  algorithm, and exits are judged separately, so a closed loop with a working Escape stays an intentional loop. It's
  bounded — forty states, ninety seconds — and deterministic: the same run, twice, produces the same graph."

## Shot 7 — 2:05–2:22 · Nonvisual parity, and its own medicine

- **On screen:** tab through the TabQuest page itself: skip link, task picker, controls, the trace list with
  `aria-current="step"`, the live region text as a step changes. Toggle **High contrast**. Banner visible: "Bounded
  keyboard audit — not a WCAG certification".
- **VO:** "Everything visual has a text equivalent: the trace list, the live region, the maze's descriptions, both
  themes. We ran TabQuest on TabQuest: no traps, no blocked paths. It's a bounded audit, not a WCAG certification, and
  it says so on the banner."

## Shot 8 — 2:22–2:45 · Close

- **On screen:** back to `/` with the maze mid-replay, then the URL in the address bar, then the repo on GitHub with the
  MIT licence visible, then a title card: **TabQuest — find where keyboard users get lost, before they do**.
- **VO:** "TabQuest turns keyboard navigation into a maze you can see, and tells you exactly where it traps people. The
  demo and the source are below. Built for Kiroween 2026. Find where keyboard users get lost — before they do."

---

## Optional insert — only if Kiro actually did the fix (G-32)

Do **not** record this unless `docs/KIRO_LOG.md` has rows for the bugfix and the `?fixed=1` path was authored in a Kiro
session. If it is true, paste it at 1:42 and shorten Shot 5's VO by ~12 s:

- **On screen:** Kiro with the `cursed-checkout-trap-fix` spec open; the hook fires on save and replays
  `traces/golden/cursed-checkout.trace.json`; terminal goes red → green.
- **VO:** "The bugfix spec lives in Kiro. I asked for the fix, Kiro wrote it, and a Kiro hook replayed the audit on
  save — red to green, with nobody touching a mouse."

If that is not true on the day, the video simply omits it. The rest of the script never claims it.

## Pre-flight checklist (before hitting record)

1. **Golden traces present for all three tasks** (`traces/golden/*.trace.json`). Without them the hosted UI shows "Not
   recorded yet" for Haunted Settings and the fixed checkout. Check each task's findings: cursed = trap, fixed =
   completed, settings = intentional-loop, zero traps.
2. **One preview at a time.** The fixtures e2e suite wants port 4273 and the web suite 4274; kill any stray
   `vite preview` before recording so the screen shows fresh data.
3. **"Try it yourself" resolves** to `…/fixtures/<task>/` on the deployed URL (it is built from `BASE_URL`).
4. **Keyboard-only discipline:** no mouse cursor visible on the fixture pages except the deliberate click on the cursed
   modal's "×" if you show why it is mouse-only (Shot 2 hovers, it does not click).
5. **Captions** on, and keep on-screen text ≥ 18 px so it survives 1080p video compression.
6. **Audio:** voice-over only, or music we have a licence for. No copyrighted tracks — hackathon rule.
7. **Runtime check:** total under 3:00, ideally 2:45; trim Shot 6 first if long.
8. **Red-to-green shot (Shot 5):** regenerate the spec from a fresh cursed trace and confirm the fixed-page run is
   green before recording it. The trap collapse is in, so a correct trace now yields exactly one trap test; if the
   fixed run is ever red again, cut the second half of Shot 5 and keep only "the spec is red on the broken page".

## Narration notes

- Say "bounded keyboard audit", never "WCAG compliant" or "certified".
- Say "axe" and "zero axe violations"; do not say "every automated scan" and do not cite a Lighthouse result — we have
  not recorded one.
- Say "intentional loop" for the settings dialog, never "trap".
- Do not say Kiro built the fix unless the optional insert is used and `docs/KIRO_LOG.md` backs it.
- The "We ran TabQuest on TabQuest" clause in Shot 7 is only true once the CI dogfood run (GOAL G-31) is green. Drop
  that clause if it is not; the rest of the shot stands on the axe and keyboard tests.
- The word "haunted" belongs to the visuals, not the claims: keep the technical sentences plain.
