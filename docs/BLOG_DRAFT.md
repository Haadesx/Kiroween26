# The checkout that passes axe and still traps you

We built **TabQuest** for **Kiroween 2026** (Costume Contest), and it started with an uncomfortable demo: a potion-shop
checkout that returns zero axe violations and cannot be completed with a keyboard.

Press Tab to *Checkout*, press Enter, and a promo modal called "Join the Coven" opens. Tab and Shift+Tab wrap inside it.
Escape is swallowed by a handler that calls `preventDefault` and does nothing else. The only way out is a "×" that is a
`<div>` with a click handler — mouse only. axe is happy, because nothing about that markup is invalid. The journey is
still dead.

That gap is what we wanted to make visible.

## What we built

TabQuest audits a **task**, not a page. You give it a start URL and a completion predicate — "the text *Order placed* is
visible" — and it drives a real browser with real keystrokes: Tab, Shift+Tab, Enter, Space, Escape. No mouse, no
synthetic events (a synthetic `KeyboardEvent` does not move focus, which makes it useless here).

It records every focus position, builds a graph of where each key sends you, and classifies what it finds:

- **trap** — a focus ring you cannot leave, and cannot complete the task from;
- **intentional-loop** — a modal that loops correctly and has a real exit; never a trap;
- **blocked** — the goal is unreachable and the graph is complete, naming the control you cannot reach;
- **completed** — with the shortest key replay that gets there;
- **focus-lost** — focus falling back to `<body>` after the page changes.

On our fixtures the audit reports exactly one trap in the checkout, a keyboard-only completion on the fixed page in
seven keys, and an intentional loop — never a trap — in the settings dialog.

The UI replays a trace as a haunted maze: rooms are DOM states, corridors are Tab moves, the will-o'-the-wisp is the
current focus, a trap is a blood-red room, an escapable loop is a purple ward. Next to it is the same information as
text — "Escape → focus stays on 'Email' textbox in dialog 'Join the Coven'" — announced in a live region, so the
audit is usable by the people it is meant to protect. The page can also download the finding as a Playwright test, and
a "possess the wisp" panel embeds the shop so you can watch your own keyboard trail build up inside it (two Escape
presses get you back out, which is more than the shop will do for you).

## The part that turned out to be hard

Our first classifier called every closed focus component a trap. That is wrong, and expensively so: a correctly built
modal is *supposed* to keep focus inside while it is open. Flag that and every developer learns to ignore your tool.

So we defined the difference precisely enough to be falsifiable:

- **Rings** are strongly connected components over Tab/Shift+Tab edges only.
- **Exits** are judged with edges of *all* keys. If Escape (or Enter/Space on a button or link) leaves the component, it
  is an intentional loop, however tight the ring is.
- A ring is only a trap candidate if it is not the page's top-level ring, and no path from it reaches that ring or the
  goal.
- **Truncation is never a trap.** If the explorer hit a bound, we did not see enough to claim a prison, so we say
  nothing.
- A native `<dialog>` that Tabs through `<body>` while open is still an intentional loop: the body vertex does not get
  to vote on whether this is a dialog ring.

Those rules are the product. We encoded them as property-based tests with fast-check so a refactor cannot quietly bring
the false positive back.

## Bounded and deterministic

Keystrokes change the DOM, so one focus ring is not enough: each DOM signature — URL, open dialogs, expanded widgets,
the ordered focusable ring — is a macro state. We walk its Tab ring, then for every ring position and each
state-changing key we replay a deterministic prefix in a fresh context and record where focus landed. It is bounded at
40 macro states, an 80-position ring, depth 25 and 90 seconds per task, and the trace records when a bound was hit.
`tabquest replay --fail-on-diff` re-runs a trace and compares everything except timings.

We deliberately do not explore arbitrary URLs from the hosted site: the demo is static and replays traces recorded by
real Playwright runs in CI. Faking live exploration in the browser would look identical and be a lie.

## What Kiro had to do with it

Kiroween is where this started, and Kiro is how a lot of it got built. Both of us ran Kiro: my teammate on his
machine, and me in Kiro CLI on the same Builder ID. `docs/KIRO_LOG.md` is the record of Kiro's work, with the commits
it produced and session ids where we captured them, and `scripts/check-provenance.mjs` checks it against the commits
that declare Kiro.

Three moments I'll remember:

- **Kiro got trapped too.** A Kiro CLI session with the Playwright MCP tried to finish checkout with the keyboard and
  got stuck in the same modal a person does — Escape swallowed, Tab wrapped, the close control unfocusable. Its
  transcript and screenshot are in `docs/kiro-evidence/`.
- **The hook that could never pass.** Our fixture hook replays the recorded traces every time Kiro saves a fixture
  file. An early real replay failed even though every trace matched, because the cursed page's own trap counted as a
  failure. Kiro wrote the fix spec-first (`replay --diff-only`), and then we recorded the bugfix spec going red to
  green: save, green; Kiro removes the Escape route, red; Kiro writes it back from the spec, green.
- **Kiro reviewed our redesign.** We restyled the app late, and our `a11y-reviewer` agent noticed the redesign had
  dropped two shape cues (the current-step bar and the per-kind finding symbols) and added two hard-coded colours.
  Kiro restored both cues and swapped the colours for theme tokens (#160).

The repo has the specs, steering, hooks, custom agents and a Kiro Power in `.kiro/` and `powers/`, and a companion
Kiro Crew app, TabQuest Patrol, that runs the same audit from inside Kiro Crew. The full account, with every claim
tied to a file or PR, is `docs/KIRO_WRITEUP.md`. Other agents wrote code too, and the log lists only what Kiro did.

## What we learned

Static accessibility tooling is necessary and insufficient. The failures that hurt most are behavioural and
state-dependent — a modal that traps, a button that is a `<div>`, focus dumped on `<body>` when a dialog closes — and
none of them are markup shapes. All of them are reachable by pressing keys in a loop.

We also learned to distrust our own output: "no edge leaves the component" was not a sharp enough definition of a trap,
and it flagged a perfectly good dialog on our first run.

## Limits, stated plainly

A bounded keyboard audit, not a WCAG certification. Chromium only, no iframes, one task at a time, and nothing to say
about screen readers, zoom or contrast. Use axe for the markup — our fixtures deliberately pass it while failing the
journey, which is the whole point.

## Try it

- Demo: <https://haadesx.github.io/Kiroween26/>
- Source (MIT): <https://github.com/Haadesx/Kiroween26>
- The trap: <https://haadesx.github.io/Kiroween26/fixtures/cursed-checkout/>
- The fixed page: <https://haadesx.github.io/Kiroween26/fixtures/cursed-checkout/?fixed=1>
- The correctly built modal: <https://haadesx.github.io/Kiroween26/fixtures/haunted-settings/>

`pnpm install && pnpm exec playwright install chromium && pnpm build`, then keep the fixtures served in another
terminal with `pnpm --filter @tabquest/fixtures preview`, and finally
`pnpm tabquest explore tasks/cursed-checkout.task.json --base http://localhost:4173/`.
Exit code 1 means it found the trap — on this fixture, that is the correct answer.

Built for **Kiroween 2026**. Tag: **#KiroweenHackathon26**.

_Tags: #KiroweenHackathon26 #a11y #accessibility #testing #playwright #typescript_

---

## Social post (≤ 280 characters)

> #KiroweenHackathon26 My favourite thing about Kiro is spec-first thinking: writing requirements before code changed
> how I brief my agents. TabQuest turns keyboard-only navigation into a haunted maze and flags the traps axe cannot see.
> https://haadesx.github.io/Kiroween26/
