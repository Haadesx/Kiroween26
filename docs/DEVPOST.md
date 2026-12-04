# TabQuest — find where keyboard users get lost, before they do

**Kiroween 2026 · Costume Contest**
Repo: <https://github.com/Haadesx/Kiroween26> · Demo: <https://haadesx.github.io/Kiroween26/>

> Bounded keyboard audit — not a WCAG certification.

## Inspiration

My grandmother has Parkinson's. A mouse is hard for her, so most of the time my mom sits beside her and works it for
her. The keyboard should be the way she does it herself: Tab to the next thing, Enter to press it, Escape to close it.
But too many websites stop working the moment you put the mouse down.

My brother is a CAD developer. He would live on the keyboard if he could, and he can't, because the apps and sites he
uses were never built for it. So he reaches back for the mouse, like everyone else.

Two people in one family, for two different reasons, and the same locked door. They are not rare. The
[World Health Organization](https://www.who.int/news-room/fact-sheets/detail/disability-and-health) counts 1.3
billion people, one in six of us, living with a significant disability, and many of them move through the web by
keyboard: people with tremors or limited hand movement, screen-reader users, anyone with a broken wrist. When the
UK government checked its own public-sector websites between 2022 and 2024, keyboard access was the third most
common failure it found.

So we built the moment that stops them. Picture a checkout page. You tab to "Checkout", press Enter, and a promo pops
up: "Join the Coven." Tab goes round and round inside it. Escape does nothing. The only way out is a small "×" that
answers to a mouse and nothing else. Nothing tells you how to get out. The order is never placed, and the shop never
learns it lost a customer.

Then we ran the standard automated checker, axe, on that page. Zero serious or critical issues. That is not a bug in
axe: of the 105 rules it lists, not one is tagged to WCAG's "No Keyboard Trap" criterion. Scanners read the code.
Nobody presses Tab. That gap is the whole product.

The Costume Contest gave us the right picture for it. A keyboard trap _is_ a haunted room: you keep walking, the
corridor loops back, and there is no door. Drawing it that way lets anyone see the problem, including people who will
never read a test report.

## What it does

TabQuest does what my grandmother would have to do. It opens a page and tries to finish a real task, such as "place the
order", using only Tab, Shift+Tab, Enter, Space and Escape. No mouse. It remembers every place focus lands, maps where
each key leads, and tells you, in plain words, what it found:

- **trap** — a group of controls that no tested key can leave, on the way to the goal or back to the page;
- **intentional-loop** — a dialog that keeps focus inside on purpose and lets you out with Escape or a real button. A
  good modal, never reported as a trap;
- **blocked** — the goal can't be reached with the tested keys, and the search was complete;
- **completed** — the task can be finished by keyboard, with the shortest key sequence that does it;
- **focus-lost** — focus drops back to the top of the page after something changes, leaving the user nowhere.

When TabQuest can't be sure, it says so. A search that was cut short is reported as **inconclusive**, never as a trap.
We would rather admit a gap than accuse a page.

Then it shows you. The web app replays the journey as a haunted maze: a glowing wisp is the keyboard, a trap is a
blood-red room marked "No keyboard exit", a fair loop is a purple ward, an unreachable goal is a tombstone. Every
step is also written out as text ("Step 5: Escape → focus on 'Email' textbox in dialog 'Join the Coven'") and read out
to screen readers, because an accessibility tool that only works with your eyes would be its own trap.

**Show fix** replays the repaired page so you can watch the same journey get out. For supported dialog traps,
**Export test** downloads a Playwright test that fails while the trap is there and passes once it's fixed, so it
stays fixed. **Try it with your keyboard** lets you try the trap yourself with your own keyboard.

And it works on real code. In the editors inside VS Code and many websites — Monaco, CodeMirror 5 and Ace, loaded
exactly as published — Tab only types, and none of the five keys TabQuest tests gets you out. Switch on each editor's
own documented fix and the trap goes away. The repository root is also a GitHub Action, so any team can run
TabQuest on every pull request and stop a trap before it ships.

## How we built it

A pnpm monorepo in TypeScript on Node 22:

- `apps/fixtures` — three test pages: the cursed checkout, the same page fixed (`?fixed=1`), and a correctly built
  settings dialog. The axe WCAG A/AA checks we run report zero serious or critical issues on all three, which is the
  point.
- `packages/explorer` — drives a real Chromium with real key presses, explores, writes the trace, and generates tests.
- `packages/core` — the judgement: state hashing, a graph of every focus position, the trap rules, shortest replays.
  Pure logic with no I/O, covered by property-based tests with fast-check at 200 runs per property.
- `packages/cli` — `tabquest explore | replay | codegen`.
- `apps/web` — React 19 and SVG: the maze, the text trace, replay controls and findings.

Pressing a key can change the page — a dialog opens, a step appears — so a single tab order isn't enough. TabQuest
treats each version of the page as its own state, walks its tab order, then tries every state-changing key from every
position, each time in a fresh browser context, replaying the exact keys that led there. The search is bounded at 40
macro states, 80 ring positions, depth 25 and 90 seconds per task, and the trace records when a bound was hit. The live
demo is a static site that replays traces recorded by CI. We never fake key presses in the browser, because synthetic
key events don't move focus.

## Challenges

**A good dialog is not a trap.** Our first version flagged every loop, including a correctly built modal. A trap had
to mean something precise: focus goes round, and no key path — Escape, a real button, anything — reaches the page or
the goal. Getting that line right is the difference between a tool people trust and one they mute.

**Then we tried to break it.** We pointed an adversarial reviewer at the classifier with pages built to fool it. It
found false alarms on ordinary pages and missed real traps, like a modal that opens on page load or an Escape that
only blurs focus. The rewrite judges traps by reachability, and went through four rounds of independent checks against
27+ hand-built pages, until TabQuest learned to say "inconclusive" when it can't be sure.

**Pages that fail the person but pass the scan.** We had to build broken pages no static rule would flag — a `<div>`
dressed as a button, an Escape handler that does nothing — and make them look like real shops, not test pages.

## Accomplishments

- On our own pages, recorded by CI: the Cursed Checkout yields **exactly one trap** ("Join the Coven"), in a complete,
  untruncated audit, and anyone can reproduce the trap with a two-key replay.
- The fixed checkout **completes with the keyboard alone**: a seven-key replay places the order.
- Haunted Settings, a well-built dialog, is an **intentional loop and a completion**, never a trap.
- Real libraries: Monaco, CodeMirror 5 and Ace report a trap by default, and the trap is gone once each editor's own
  documented fix is applied. We report the cases where a fix didn't help, too.
- TabQuest audits its own interface in CI, and the axe checks we run on it report zero serious or critical issues in
  both themes. Everything the maze shows is also available as text.
- A static demo with no backend and no tracking.

## What we learned

Automated scans are necessary, and they are not enough. The failures that hurt people most are behaviour, not markup:
a dialog that won't let go, a button that is really a `<div>`. You only find them by doing what the person does —
pressing the keys, one at a time, and seeing where you end up.

We also learned to distrust our own tool. A product that accuses a page of trapping people has to be right, and when it
isn't sure, it has to say so.

## What's next

- Firefox and WebKit, where tab order and dialog focus differ at the edges.
- Looking inside iframes and shadow DOM; today those runs are honestly reported as inconclusive.
- Arrow-key journeys — radio groups, tabs, menus — which the five-key model can't finish yet.
- A before-and-after recording for every fix, so the moment a trap is fixed becomes the regression test.

Every trap TabQuest finds is a door someone couldn't open. We want to find those doors before my grandmother has to.

## Built with

TypeScript, Node 22, pnpm, Vite, React 19, SVG, Playwright, Vitest, fast-check, axe-core, GitHub Actions, GitHub Pages.

## How this was made (tooling, stated plainly)

A two-person team, each running several coding agents. Claude Code (Opus) orchestrated, integrated and reviewed; OpenCode
workers on DeepSeek V4.1 Flash implemented most of the code from written briefs. Codex acted as senior engineer and
independent reviewer: it designed the two-level explorer and the determinism and acceptance criteria, and wrote the
follow-up fixes, including the reachability classifier. The initial Kiro steering files and specs in `.kiro/` were
written by DeepSeek workers in Kiro's formats; Kiro itself made the logged revisions and wrote the later specs. Both
teammates ran Kiro: the teammate on his machine, and Hades in Kiro CLI 3.8.1.

What Kiro did, from the TL;DR of `docs/KIRO_WRITEUP.md`:

| Kiro surface            | What Kiro did                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Evidence                                                                                                                    |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Spec-driven development | Built `backwards-wisp` spec-first (spec, review, revision, tasks) and wrote the later specs                                                                                                                                                                                                                                                                                                                                                                                        | `.kiro/specs/`, PR #75                                                                                                      |
| Property-based testing  | Ten numbered focus-order detector properties (fast-check, 200 runs), an independent property suite for the classifier, and a 78-test web hardening pass with mutation checks                                                                                                                                                                                                                                                                                                       | `apps/web/src/trace/backwardsFocus.test.ts`, `packages/core/src/kiro-properties.test.ts`, `.kiro/specs/web-test-hardening/` |
| MCP                     | `kiro-cli` drove a real browser through the Playwright MCP, keyboard only, and got trapped in the shop                                                                                                                                                                                                                                                                                                                                                                             | `docs/kiro-evidence/k2-mcp-transcript.md`, `docs/kiro-evidence/k2-mcp-trap.png`                                             |
| Custom agents           | Built four custom agents: `trap-hunter` walked Haunted Settings and cross-checked the explorer, `provenance-auditor` audits the log, `a11y-reviewer` reviewed our redesign (Kiro fixed all four should-fix items, #160), `trap-fix-runner` ran the bugfix spec                                                                                                                                                                                                                     | `.kiro/agents/`, `docs/kiro-evidence/g39-trap-hunter.md`, `docs/kiro-evidence/g54-a11y-reviews.md`                          |
| Hooks                   | Wrote or fixed seven hooks across six files, including a Stop hook for provenance, and made their matchers fire on Windows. A real replay showed the fixture hook could never pass (the cursed golden is a trap by design), so Kiro added `replay --diff-only` spec-first. Then the bugfix spec ran red to green in Kiro CLI: on each save of the fixed checkout the hook exited 0, then 1 (`DIFFERENT`) with the Escape route removed, then 0 after Kiro rewrote it from the spec | `.kiro/hooks/`, `docs/kiro-evidence/g39-hooks-windows.md`, `docs/kiro-evidence/g32-hook-red-green.md` (PR #163)             |
| Powers                  | Built the `tabquest-keyboard-audit` power and its CI skill, published in this repository, verified to activate from a fresh folder                                                                                                                                                                                                                                                                                                                                                 | `powers/tabquest-keyboard-audit/`, `docs/kiro-evidence/g47-power-activation.md`, PR #84                                     |
| Steering                | Revised the steering from real sessions                                                                                                                                                                                                                                                                                                                                                                                                                                            | `.kiro/steering/`                                                                                                           |
| Kiro Crew               | Built the TabQuest Patrol Crew app and ran a manual audit of the deployed Cursed Checkout inside Kiro Crew                                                                                                                                                                                                                                                                                                                                                                         | https://github.com/Haadesx/tabquest-patrol, `docs/kiro-evidence/g55-crew-patrol-log.jpg`                                    |
| Spec to shipped tool    | Built the reusable GitHub Action from a Kiro spec; its first real runner caught a bug that Kiro fixed                                                                                                                                                                                                                                                                                                                                                                              | `action.yml`, `.kiro/specs/github-action/`, PR #95                                                                          |

`docs/KIRO_LOG.md` is the canonical record of work done inside Kiro. It lists only sessions that really happened, with
session ids where they were recorded, and every row pins a commit that declares Kiro in its `Built-With:` trailer.
`scripts/check-provenance.mjs` cross-references the log against those commits and reports 0 failures; older commits
without a parseable trailer block are listed as warnings, not hidden. The full account, with every claim tied to a file
or PR, is `docs/KIRO_WRITEUP.md`.
