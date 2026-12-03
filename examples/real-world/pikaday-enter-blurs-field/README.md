# Pikaday blurs the field on Enter — TabQuest gives the same verdict before and after

Pikaday is a small, widely used date picker, usually attached to a text field (`new Pikaday({ field })`). With
default settings, focusing the field opens the calendar, and pressing Enter or Escape while it is open runs a
document-level key handler that calls `field.blur()`. Focus falls to the page body: a keyboard user who closed the
calendar with Enter loses their place, and the next Tab starts again from the top of the page. This case records
what TabQuest reports about that, and the honest answer is: nothing — the verdict is `completed` both before and
after the library's own documented option for field blurring. The trace does record the loss; the classifier does
not turn it into a finding. It is committed as a negative result, not dressed up as a fix.

## What the bug is

Pikaday opens on focus. While the calendar is visible, its `keydown` handler is bound on `document`, and its cases
for Enter (13) and Escape (27) do this (`pikaday@1.8.2/pikaday.js`, lines 545–553):

```js
if (self.isVisible()) {
  switch (e.keyCode) {
    case 13:
    case 27:
      if (opts.field) {
        opts.field.blur();
      }
```

So Enter on the field closes the calendar and blurs the field. Focus goes to `<body>`. In the trace this is one
edge inside the same macro state — `#date --Enter--> body` and `#date --Escape--> body` — while Tab from the field
correctly moves on to "Accept the terms".

The behaviour is by design for mouse use (blur after picking a date), but on the keyboard path it happens without
a date being selected, and it drops focus to the body rather than to the next control.

## Who it affects

Forms where a Pikaday field sits mid-page: booking forms, filter panels, admin date range fields. A keyboard user
who presses Enter to dismiss the calendar is sent back to the start of the page instead of on to the next field.
The public report linked below describes the same consequence (the next Tab jumps to the first control on the
page) after picking a date, which is a related but different sequence from the one recorded here.

## Public sources

| Source                                                                                                                        | Date                        | What it shows                                                                                                                                                                                                                                    |
| ----------------------------------------------------------------------------------------------------------------------------- | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [Pikaday README — options](https://cdn.jsdelivr.net/npm/pikaday@1.8.2/README.md)                                                | accessed 2026-12-03         | The documented option used in `after.html`: "`blurFieldOnSelect` defines if the field is blurred when a date is selected (default `true`)". Also "`keyboardInput` enable keyboard input support (default `true`)".                                  |
| [Pikaday/Pikaday#346 — "Tab order broken after selecting date"](https://github.com/Pikaday/Pikaday/issues/346)                  | opened 2015-06-22, closed   | "The next field is not focused, instead (in Chrome at least) the first tab-able element on the page is selected instead." Public evidence that losing focus here breaks the tab order.                                                           |
| [Pikaday/Pikaday#347 — "Don't blur field after selecting date"](https://github.com/Pikaday/Pikaday/pulls/347)                   | opened 2015-06-22, open     | A proposed revert of the blur-on-select behaviour, motivated by #346. Still open, so the behaviour is still in 1.8.2.                                                                                                                            |
| [pikaday@1.8.2 on jsDelivr](https://cdn.jsdelivr.net/npm/pikaday@1.8.2/pikaday.js)                                              | published version           | The exact code loaded by both pages; MIT licence stated in the package ([package.json](https://cdn.jsdelivr.net/npm/pikaday@1.8.2/package.json)).                                                                                                |

Issue #346 is evidence the problem is real for other people. It is **not** evidence that TabQuest reproduced that
report: what this folder reproduces is the local page and its trace, and the trace did not produce a finding.

## Exact versions

- `pikaday@1.8.2`, from `https://cdn.jsdelivr.net/npm/pikaday@1.8.2/pikaday.js` (MIT).
- `moment@2.30.1`, from `https://cdn.jsdelivr.net/npm/moment@2.30.1/min/moment.min.js` (MIT), as Pikaday requires.
- Chromium 159.0.8154.6 (Playwright 1.65.2), Node 26.13.0, pnpm 10.27.0, `pnpm build` from the repository root.
- Recorded 2026-12-03.

## Reproduce it

```sh
python3 -m http.server 47393          # run from examples/real-world/
pnpm tabquest explore examples/real-world/pikaday-enter-blurs-field/task.before.json \
  --base http://127.0.0.1:47393 --out examples/real-world/pikaday-enter-blurs-field/before.trace.json
pnpm tabquest explore examples/real-world/pikaday-enter-blurs-field/task.after.json \
  --base http://127.0.0.1:47393 --out examples/real-world/pikaday-enter-blurs-field/after.trace.json
```

## What TabQuest reported before (`before.html`, exit code 0)

```
stats: 2 macro states · 10 nodes · 121 presses · 5005 ms
findings: 1
  completed — Task completed keyboard-only in 3 key presses.
```

## What TabQuest reported after (`after.html`, exit code 0)

`after.html` differs only by the documented option (`blurFieldOnSelect: false`).

```
stats: 2 macro states · 10 nodes · 121 presses · 5152 ms
findings: 1
  completed — Task completed keyboard-only in 3 key presses.
```

## Why the verdict is the same, and why it is not a finding

Two separate facts, deliberately kept apart:

1. **The documented option does not cover this path.** `pikaday.js` consults `blurFieldOnSelect` only in the
   `bound` mousedown branch (around line 500). The document `keydown` handler quoted above calls `field.blur()`
   unconditionally, so `blurFieldOnSelect: false` changes nothing on the keyboard path. Both traces are identical
   in findings, node count, press count and macro-state count (only timings differ by a few hundred milliseconds).
2. **TabQuest does not turn this into a `focus-lost` finding.** The classifier reports `focus-lost` only for a
   body node reached from a node in a *different* macro state (`packages/core/src/classify.ts`, the `lost` filter).
   Pikaday's blur happens inside one macro state, so the edge is in the trace but the verdict stays `completed`.

This is a genuine gap in the audit, recorded rather than hidden: the trace holds the evidence
(`#date --Enter--> body`), the report does not mention it. A user who wants the taxonomy to cover this class needs
"focus fell to body" to be reportable without a page-state change.

## Honest limits of this reproduction

- **Same verdict before and after.** This case does not show TabQuest catching a bug and clearing it; it shows the
  opposite for this bug class. It is filed under what the audit cannot see yet.
- **Turning keyboard support off is not a fix.** Pikaday's other documented switch, `keyboardInput: false`, does
  remove the document key handler (and so the blur), but it also removes arrow-key date navigation. It was not
  used for `after.html` because it makes the widget worse for keyboard users, not better.
- **The exact sequence differs from the public report.** #346 is about Tab after picking a date; this page records
  Enter or Escape on an open calendar with no date picked. The consequence (focus at the body) is the same, the
  trigger is not.
- **One browser.** Chromium only.
- **No third-party site was audited.** Both pages are local files; only the pinned libraries are fetched from a
  CDN. Traces need network access to jsDelivr to reproduce.
