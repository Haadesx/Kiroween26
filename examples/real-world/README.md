# Real-world keyboard bugs, reproduced locally

Documented keyboard problems in widely used open-source components, reproduced at the pinned published version:
the default page (`before.html`) and, where one exists, the page with the documented fix (`after.html`), each run
through the real explorer on this machine. Every verdict below is copied from that case's real output; the
commands are in each case's README. Four of these also replay in the TabQuest app, under "Real libraries, as
published" in the task picker, with Show fix playing the fixed run.

## Found, and gone after the documented fix

| Case                                                    | Component                    | Before                                                  | After                                                                                  |
| ------------------------------------------------------- | ---------------------------- | ------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| [`monaco-tab-trapping/`](monaco-tab-trapping)           | `monaco-editor@0.52.2` (MIT) | `trap`: Tab never leaves the editor                     | no trap; Tab and Shift+Tab leave in both directions                                    |
| [`codemirror5-tab-trapping/`](codemirror5-tab-trapping) | `codemirror@5.65.21` (MIT)   | `trap`: Tab and Shift+Tab both stay in the editor       | no trap; both directions rebound via `extraKeys`                                       |
| [`ace-tab-trapping/`](ace-tab-trapping)                 | `ace-builds@1.32.7` (BSD-3)  | `trap`: Tab indents, focus stays in the editor          | no trap; the editor's opt-in keyboard-accessibility mode                               |
| [`tingle-modal-focus-lost/`](tingle-modal-focus-lost)   | `tingle.js@0.16.0` (MIT)     | `focus-lost`: closing the modal drops focus on the body | no focus-lost; focus handled in its documented callbacks (page code, not a library option) |

## Found, with no documented fix

[`chosen-multiple-tab-trap/`](chosen-multiple-tab-trap): Chosen's **multiple** select keeps focus in its own search
input for every key the audit presses, and TabQuest reports a `trap`. The library documents no option that releases
Tab, so the `after` page (the closest documented lever) still reports the trap, and the README says so.

## What TabQuest does not catch (yet)

Recorded on purpose, so the limits are visible rather than hidden:

- [`cc-preferences-shift-tab/`](cc-preferences-shift-tab): `vanilla-cookieconsent` 3.1.0, where Shift+Tab moves
  focus out of the preferences dialog onto a control behind the overlay (fixed in 3.2.1). Same verdict before and
  after: focus escaping a dialog onto a real control is none of trap, blocked, intentional loop or focus lost, and
  on that modal-first page the explorer counted one focus position where a hand probe finds a three-control ring.
- [`quill-tab-trapping/`](quill-tab-trapping): Quill 2.0.3 keeps Tab, but Shift+Tab still reaches its toolbar, so
  there is a way out and TabQuest reports no trap, before or after the documented key-binding override.
- [`pikaday-enter-blurs-field/`](pikaday-enter-blurs-field): Pikaday 1.8.2 blurs its field on Enter. The trace holds
  the move to `<body>`, but `focus-lost` needs a page-state change, so the verdict is the same before and after.

Also checked by hand and found to behave correctly, so no case was built: jQuery UI dialog 1.13.3, Micromodal
0.4.10, Magnific Popup 1.1.0, SweetAlert2 11.26.3, Bootstrap 3.4.1 and 4.6.2 modals, Jodit 4.2.28, TinyMCE 6.8.4,
Trix 2.1.15, Summernote 0.9.1, Slick 1.8.1, Select2 4.1.0-rc.0, Chosen (single select) and flatpickr 4.6.13.

## Public evidence

[`EVIDENCE.md`](EVIDENCE.md) collects sourced, dated public statements: organisations that list their own
WCAG 2.1.2 No Keyboard Trap failures, the UK's 2022 to 2024 monitoring figures, the US DOJ web rule, and the
fact that axe-core 4.14.1 has no rule for keyboard traps. It makes no claim about any site we tested; we ran
the explorer against no third-party site.

## Running one case

From the repository root, after `pnpm install --frozen-lockfile && pnpm build`:

```sh
python3 -m http.server 47381          # run from examples/real-world/ in another terminal
pnpm tabquest explore examples/real-world/<case>/task.before.json \
  --base http://127.0.0.1:47381 --out examples/real-world/<case>/before.trace.json
pnpm tabquest explore examples/real-world/<case>/task.after.json \
  --base http://127.0.0.1:47381 --out examples/real-world/<case>/after.trace.json
```

`<case>.output.txt` in each folder is the verbatim console output of the run that produced the committed
trace. Exit code 1 on a `before` run is the expected result: it means the trap was found.

## Rules this folder follows

- Every claim has a public primary source with a URL and a date; at most one short sentence is quoted per
  source.
- Each page in this folder is a local file, and the only network traffic is the pinned libraries from jsDelivr.
  (This describes these cases. It is not a rule against running TabQuest on live sites; see GOAL.md Decisions,
  2026-12-03. Running on a live site with the local CLI is allowed (the hosted site still scans no arbitrary URL),
  but the explorer presses Enter and Space, and either can submit a form on someone else's site, so run it on live
  sites only where that is safe, such as a page you own or a staging copy.)
- Only MIT/Apache/BSD code is loaded, from a jsDelivr URL pinned to an exact version, credited in a comment in
  the page.
- If the audit misses a documented bug, the README says so instead of dressing the trace up.
