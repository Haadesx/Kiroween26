# tingle.js 0.16.0 modal — focus never enters it, and is on `<body>` when it closes

`tingle.js` is a dependency-free modal ("popup, dialog, popin, lightbox", its own package keywords) that is used
for cookie notices, newsletter popups and "read this before you continue" dialogs. Its default modal does no focus
work at all: opening it leaves the keyboard where it was — on the page behind the overlay — and closing it leaves
focus on the document body, so a keyboard user has to tab from the top of the page again. This folder reproduces
that at the pinned version and records what TabQuest reports with the library's default settings, and with the
focus handling done through tingle's own documented callbacks.

## What the bug is

`new tingle.modal()` builds a `.tingle-modal` element, appends it to `document.body`, and stops there. In the
pinned build there is no `role`, no `aria-modal`, no `aria-hidden` on the rest of the page, no focus moved into the
dialog and no focus returned when it closes. Three consequences, all visible in `before.trace.json`:

1. **Focus is outside the open dialog.** After activating "Open the notice", the focused element is still that
   button, underneath the overlay. Tabbing from there walks the page's controls ("Accept terms", "Back to the
   top", "Read about the update") before reaching anything in the dialog. A keyboard user can press Enter on a
   control they cannot see, which is exactly the worry in the library's own open issue (#168).
2. **Nothing marks the dialog as a dialog.** Because the markup has no `role="dialog"`, the recorder records
   `inDialog: null` for every focus position in both states, including the dialog's own close button. The run
   therefore cannot say "focus is outside the dialog"; it can only show the tab order.
3. **Closing drops focus to the body.** `Escape` closes the dialog, and focus lands on the page body — recorded as
   a `focus-lost` finding. The next Tab starts again from the first control on the page, not from the button the
   user was on.

## Who it affects

Any page that uses tingle for a modal the keyboard user must get past: a cookie notice, a terms update, a
"continue?" prompt. The library advertises itself as "Created with UX in mind" and its README roadmap still lists
"Accessibility (any help is welcome)" as unfinished, so this is not a regression in a beta — it is the shipped
behaviour of the last release on npm (0.16.0). The project's open issue #168 describes the same two symptoms in
2021 and nothing has shipped since.

## Public sources

| Source                                                                                                    | Date                                 | What it shows                                                                                                                                       |
| --------------------------------------------------------------------------------------------------------- | ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| [robinparisi/tingle#168 — "Keyboard use for component"](https://github.com/robinparisi/tingle/issues/168) | opened 2021-08-21, still open        | The report names both symptoms; quote: "they can fire buttons outside of the dialog box by accident", and it points at the WAI-ARIA dialog pattern. |
| [robinparisi/tingle#86 — "Accessibility support"](https://github.com/robinparisi/tingle/issues/86)        | opened 2018-05-04, closed 2019-01-04 | An earlier accessibility attempt, closed without a shipped focus-handling option.                                                                   |
| [tingle README — Roadmap](https://github.com/robinparisi/tingle#roadmap)                                  | read 2026-12-03                      | Lists "Accessibility (any help is welcome)" as not done.                                                                                            |
| [tingle documentation](https://robinparisi.github.io/tingle/)                                             | accessed 2026-12-03                  | Documents the `onOpen` / `onClose` callbacks used in `after.html`, and the option list, which contains no focus option.                             |
| [tingle.js@0.16.0 on jsDelivr](https://cdn.jsdelivr.net/npm/tingle.js@0.16.0/dist/tingle.min.js)          | published version                    | The exact code both pages load; MIT licence in the package ([LICENSE](https://cdn.jsdelivr.net/npm/tingle.js@0.16.0/LICENSE)).                      |

The issue tracker is evidence that the behaviour is reported and unresolved. It is not evidence that TabQuest
reproduced it — the run output below is.

## Exact versions

- `tingle.js@0.16.0` from `https://cdn.jsdelivr.net/npm/tingle.js@0.16.0/dist/tingle.min.js` (plus
  `tingle.min.css` from the same pinned package). MIT. Same version in both pages.
- Chromium 159.0.8154.6 via Playwright 1.65.2 (the `browser` field recorded in both traces), from this
  repository's `pnpm exec playwright install chromium`.
- Node 22, pnpm 10.27.0, `pnpm build` from the repository root. Recorded 2026-12-03.

## The fix in `after.html`, stated honestly

tingle ships **no option** for this. `after.html` is the same page and the same library version with the focus
handling put in through tingle's documented `onOpen` / `onClose` callbacks: on open, focus the dialog's own close
button; on close, focus whatever opened it. That is caller code using the library's public API, not a built-in
fix, and the README for this case says so on purpose — read the case as "the library leaves this to you, and the
difference is measurable", not as "tingle 0.16.0 fixes it".

## What TabQuest reported before (`before.html`)

```
stats: 2 macro states · 16 nodes · 296 presses · 9115 ms
findings: 2
  completed — Task completed keyboard-only in 3 key presses.
  focus-lost — Focus fell back to the page body after the page changed.
```

The `focus-lost` is reached from inside the open dialog: pressing `Escape` on the dialog's close button
(`4bea333f#3` in the trace) or on its "What changed" link lands on a body position in the closed state. The
`completed` finding is honest — the goal button is on the page, and because the page behind the overlay is still
tabbable, three presses reach it. That is the same defect seen from the other side: the "modal" does not take the
keyboard away from the page.

## What TabQuest reported after (`after.html`)

```
stats: 2 macro states · 24 nodes · 468 presses · 12792 ms
findings: 1
  completed — Task completed keyboard-only in 3 key presses.
```

No `focus-lost`: closing the dialog puts focus back on the button that opened it, which is a control in the
already-visited page state, so there is no fall back to the body. The run explores more nodes and presses more keys
because focus now starts inside the dialog, and the dialog's own controls have to be tabbed through.

## Honest limits of this reproduction

- **This is a `focus-lost` case, not a trap.** Tab still moves freely through the page, so no `trap` or `blocked`
  finding is possible here. The damage is a lost position, not a locked keyboard.
- **No dialog role, so no dialog-specific reporting.** tingle 0.16.0's built markup has no `role="dialog"` and no
  `aria-modal` (checked in the pinned source), so every node in both traces has `inDialog: null`. The trace can
  show the tab order and the body fallback; it cannot report "focus left the dialog", because nothing marks one.
- **The after page is caller code through the library's documented callbacks** — see the section above.
- **Escape is outside the goal.** TabQuest presses `Escape` as one of its five keys; a user who closes the dialog
  with the close button and then tabs is in the same position as one who pressed Escape, because tingle does not
  touch focus on either path.
- **No third-party site was audited.** Both pages are local files; the only network traffic is the pinned library
  from jsDelivr.

## Other candidates checked by hand, not reproduced

Six other components in this lane were opened in the same Chromium with a one-off probe (open the dialog from a
trigger, press Tab six times, press Escape, read `document.activeElement`). Their keyboard behaviour looked correct
by hand, so no case folder was built for any of them — they were not run through the explorer:

| Component (pinned)                            | Probe result                                                                                                                                        |
| --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `jquery-ui@1.13.3` dialog, `{modal: true}`    | Tab cycles the dialog's link and close button; Escape closes and focus returns to the trigger.                                                      |
| `micromodal@0.4.10`                           | Focus moves into the dialog, Tab wraps inside it, Escape closes and focus returns to the trigger.                                                   |
| `magnific-popup@1.1.0` inline popup           | Focus moves into the popup and Tab wraps inside it; Escape closes and focus returns to the trigger.                                                 |
| `sweetalert2@11.26.3`                         | Focus moves to the confirm button, Tab wraps inside the popup, Escape closes and focus returns to the trigger.                                      |
| `bootstrap@3.4.1` and `bootstrap@4.6.2` modal | Tab cycles inside the dialog (the body appears in the ring when the last control is passed in 3.x), Escape closes and focus returns to the trigger. |
| `featherlight@1.7.14` lightbox                | Focus stays on the body, but the probe's content was not laid out as the library expects, so this one is inconclusive rather than clean.            |

Those are hand observations in one browser, not TabQuest runs, and they are listed to show which guesses were
wrong — a modal library that traps focus correctly is the common case, and tingle is the outlier here.

## Reproduce it

```sh
python3 -m http.server 47392          # run from examples/real-world/
pnpm tabquest explore examples/real-world/tingle-modal-focus-lost/task.before.json \
  --base http://127.0.0.1:47392 --out examples/real-world/tingle-modal-focus-lost/before.trace.json
pnpm tabquest explore examples/real-world/tingle-modal-focus-lost/task.after.json \
  --base http://127.0.0.1:47392 --out examples/real-world/tingle-modal-focus-lost/after.trace.json
```

The task asks for the text "Terms accepted", which only appears after the "Accept terms" button on the page is
activated. Both traces and both `*.output.txt` files in this folder come from those runs.

## Files

| File                                     | What it is                                                            |
| ---------------------------------------- | --------------------------------------------------------------------- |
| `before.html`                            | page + `tingle.js@0.16.0` default modal                               |
| `after.html`                             | same page and version, focus handled in `onOpen` / `onClose`          |
| `task.before.json` / `task.after.json`   | goal `textVisible: "Terms accepted"`, the five keys, Monaco's bounds  |
| `before.trace.json` / `after.trace.json` | the two traces (`2 macro states` in both: dialog closed, dialog open) |
| `before.output.txt` / `after.output.txt` | verbatim CLI output of the runs above                                 |
