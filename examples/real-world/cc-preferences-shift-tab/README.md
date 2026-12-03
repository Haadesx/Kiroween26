# vanilla-cookieconsent — Shift+Tab leaves the preferences modal (negative result)

**Not a counted case.** TabQuest reports the same finding on `before.html` and `after.html`, so this folder does
**not** meet the bar in the brief ("a trap/blocked/invisible-focus problem on before.html, gone on after.html"). It is
kept because the source issue is real, the two versions are the ones that differ for that issue, and the run output is
reproducible evidence of what TabQuest does and does not see. Do not cite this folder as a fixed case.

## What the bug is

`vanilla-cookieconsent` 3.1.0 moves focus onto the preferences modal's `tabindex="-1"` container when the modal opens,
but its backward-tab handler only redirects focus when the active element is the modal's *first* focusable element or
outside the modal. From the container, the browser's default `Shift+Tab` runs and focus lands **behind** the open modal
— on the consent bar underneath the overlay. Pressing `Shift+Tab` is the usual way to reach the last control of a
dialog, so a keyboard user asking for the last control ends up outside the dialog they are in.

The issue report says exactly this: "a keyboard user who opens the preferences modal and immediately presses
`Shift+Tab` … lands behind the open modal."

## Who it affects

Any site embedding `vanilla-cookieconsent` 3.x (MIT, ~5.8k GitHub stars) with the default preferences modal — a cookie
consent UI, which by definition appears before the user can do anything else on the page.

## Public sources

| What | Link | Date |
| --- | --- | --- |
| Issue (v3.1.0, repro steps, cause, suggested fix) | <https://github.com/orestbida/cookieconsent/issues/828> | opened 2026-06-11, closed 2026-10-30 |
| Fix PR "Fix Shift+Tab from the initial modal focus" | <https://github.com/orestbida/cookieconsent/pull/839> | merged 2026-10-30 |
| Release with the fix (v3.2.0 notes list PR #839; 3.2.0 was not published to npm) | <https://github.com/orestbida/cookieconsent/releases/tag/v3.2.0> | 2026-10-30 |
| npm dist-tags (3.1.0 then 3.2.1; no 3.2.0 on npm) | <https://registry.npmjs.org/vanilla-cookieconsent> | checked 2026-12-03 |

Quoted from the issue (one sentence): "From that state `Shift+Tab` is not intercepted".

Fix commit: PR #839 touches `src/utils/general.js` and `tests/general.test.js`; the PR body says the regression "failed
against the original implementation before the fix".

## Exact versions

| File | Library version | Pinned CDN assets |
| --- | --- | --- |
| `before.html` | 3.1.0 | `https://cdn.jsdelivr.net/npm/vanilla-cookieconsent@3.1.0/dist/cookieconsent.umd.js` and `.../cookieconsent.css` |
| `after.html` | 3.2.1 | `https://cdn.jsdelivr.net/npm/vanilla-cookieconsent@3.2.1/dist/cookieconsent.umd.js` and `.../cookieconsent.css` |

Both pages set `hideFromBots: false`. The library default (`hideFromBots: true`) hides the whole widget from
Playwright's Chromium, so the first two runs below started from a page with no consent UI at all — a lesson for anyone
reproducing this library under automation.

`disablePageInteraction: true` is set on both pages so the consent UI behaves like the consent wall it is on real sites.

## What TabQuest reported

Before the `hideFromBots` fix (widget absent, so these runs say nothing about the bug — kept for honesty):

```
stats: 1 macro states · 5 nodes · 47 presses · 1953 ms
findings: 1
  completed — Task completed keyboard-only in 3 key presses.
```

With the widget present, `before.html` (3.1.0):

```
stats: 1 macro states · 1 nodes · 5 presses · 660 ms
findings: 1
  blocked — The goal was never reached with the tested keys (1 reachable focus position).
```

`after.html` (3.2.1):

```
stats: 1 macro states · 1 nodes · 5 presses · 634 ms
findings: 1
  blocked — The goal was never reached with the tested keys (1 reachable focus position).
```

Same finding, same node count, same five presses: no before/after difference, so no case.

## What a hand-written probe sees (and TabQuest does not)

Six real `Tab` presses and six `Shift+Tab` presses against `before.html` in the same Chromium:

```
forward Tabs: Accept all → Reject all → Manage preferences → Accept all → Reject all → Manage preferences
backward:     Reject all → Accept all → Manage preferences → Reject all → Accept all → Manage preferences
```

So the reachable ring has **three** controls, all cycling, with the page itself unreachable (the consent wall is up and
Escape does not dismiss it). TabQuest reported **one** reachable focus position and `blocked`. Both readings agree that
the journey dies, but the node count is wrong, and that is the more interesting result: on a page whose first tab stop
is inside a modal, the explorer under-counts the ring it did reach.

Why TabQuest cannot see the #828 bug itself: the bug moves focus from inside the dialog to a control on the consent bar
**outside** the dialog. TabQuest's vocabulary has `trap` (a closed ring with no tested way to the page boundary or the
goal), `blocked`, `intentional-loop`, `completed` and `focus-lost` (focus falling back to `<body>`). Focus landing on a
real, named control behind an overlay is none of those, so the report is identical before and after the library fix —
unless the extra stop changes the ring enough to change the verdict, which it did not here. This is a genuine gap for
the "focus left the dialog but did not reach `<body>`" class, which the #828 case shows is a real pattern in a widely
deployed consent library.

## Commands actually run

```sh
# serve the static pages (raw HTML, no bundler)
python3 -m http.server 47371 --directory examples/real-world

pnpm tabquest explore examples/real-world/cc-preferences-shift-tab/task.before.json \
  --base http://127.0.0.1:47371/ --out examples/real-world/cc-preferences-shift-tab/trace.before.json
# exit 1; output quoted above

pnpm tabquest explore examples/real-world/cc-preferences-shift-tab/task.after.json \
  --base http://127.0.0.1:47371/ --out examples/real-world/cc-preferences-shift-tab/trace.after.json
# exit 1; output quoted above
```

Traces in this folder are the two `blocked` runs (`trace.before.json`, `trace.after.json`).

## Files

| File | What it is |
| --- | --- |
| `before.html` | shop page + `vanilla-cookieconsent` 3.1.0, consent wall on |
| `after.html` | same page, 3.2.1 |
| `task.before.json` / `task.after.json` | goal: text "Order placed" is visible; default keys and bounds (120 s) |
| `trace.before.json` / `trace.after.json` | the two traces, both `blocked` |

Nothing here was copied from another site; the shop page is written for this reproduction and the widget is the
library's own default UI. No third-party site was visited by the explorer.
