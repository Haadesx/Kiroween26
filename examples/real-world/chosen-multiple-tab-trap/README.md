# Chosen's multiple select holds Tab — reproduced locally, before and after

Chosen (now `chosen-js`) is a jQuery plugin that replaces a `<select>` with a searchable list. It is embedded in
admin forms, checkout pages and settings screens built over the last decade. On a **multiple** select with its
default settings, tabbing into the widget lands focus in the widget's own search `<input>`, and every key this audit
presses (Tab, Shift+Tab, Enter, Space, Escape) returns focus to that same input. `before.html` is that default.
`after.html` is the same pinned version with the library's own documented option about the search field
(`disable_search: true`) switched on — and the verdict does not change, because Chosen's documentation says that
option applies to single selects only. Both pages are reported below exactly as the CLI printed them.

## What the bug is

Chosen renders a multiple select as a list plus a search input. Tab from the top of the page goes: `body` → that
search input. From there the trace has no exit:

```
Tab → itself   Shift+Tab → itself   Enter → itself   Space → itself   Escape → itself
```

The goal ("Terms accepted", behind an "Accept the terms" button after the widget) is therefore unreachable by
tabbing forward. It is still reachable by walking backwards from `<body>`, which is why the same run also reports
`completed` in 3 presses (Shift+Tab, Shift+Tab, Enter): a user who starts at the top and tabs forward is stuck, a
user who tabs backwards from the very top goes around the widget. Both facts are in the trace.

The trap node also has no visible focus ring, and no accessible name: the trace records `visibleFocus: false` and
`name: ""` for it (the selector is
`body > div:nth-of-type(1) > ul:nth-of-type(1) > li:nth-of-type(1) > input:nth-of-type(1)`). That is per-node data,
not a separate finding.

## Who it affects

Anyone with a multiple Chosen select in a form where the keyboard journey continues below it: order forms with
extra options, tag pickers, admin filters. The person using a mouse types in the search field and clicks; the
person using only Tab cannot get past it with the keys this audit tests.

## Public sources

| Source                                                                                            | Date                                  | What it shows                                                                                                                                                                                                 |
| ------------------------------------------------------------------------------------------------- | ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Chosen options documentation](https://harvesthq.github.io/chosen/options.html)                    | accessed 2026-12-03                   | The documented purpose of the option used in `after.html`: "When set to `true`, Chosen will not display the search field (single selects only)." On a multiple select it is documented not to apply.            |
| [harvesthq/chosen#841 — "Multiple select options cannot be selected by using TAB key"](https://github.com/harvesthq/chosen/issues/841) | opened 2012-10-02, still open         | Users asking how to work a multiple select with the Tab key; no answer in the thread. Public evidence that the widget's Tab handling is a recurring complaint.                                                  |
| [harvesthq/chosen#2777 — "Keyboard Tab down and up until the end of twitch."](https://github.com/harvesthq/chosen/issues/2777)         | opened 2017-02-19, still open         | Another open report about Tab behaviour in Chosen. Same caveat: it is evidence the bug class exists, not that this local page reproduces that reporter's page.                                                  |
| [harvesthq/chosen#2769 — "Tab Not Working in All Tested Browsers"](https://github.com/harvesthq/chosen/issues/2769)                    | opened and closed 2017-01-18          | A closed report of Tab not moving through a Chosen control. Listed for completeness; the thread was closed the same day without a fix in the repository.                                                       |
| [chosen-js@1.8.7 on jsDelivr](https://cdn.jsdelivr.net/npm/chosen-js@1.8.7/chosen.jquery.min.js)  | published version                     | The exact code loaded by both pages; MIT licence stated in the package ([package.json](https://cdn.jsdelivr.net/npm/chosen-js@1.8.7/package.json)).                                                           |

The issue links are evidence that people hit Tab problems in Chosen. They are **not** evidence that TabQuest
reproduced those reports: the reproduction here is the local page and the trace below, nothing else.

## Exact versions

- `chosen-js@1.8.7`, from `https://cdn.jsdelivr.net/npm/chosen-js@1.8.7/chosen.jquery.min.js` (MIT).
- `jquery@3.7.1`, from `https://cdn.jsdelivr.net/npm/jquery@3.7.1/dist/jquery.min.js` (MIT), as Chosen requires.
- Chromium 159.0.8154.6 (Playwright 1.65.2), Node 26.13.0, pnpm 10.27.0, `pnpm build` from the repository root.
- Recorded 2026-12-03.

## Reproduce it

The pages are plain static HTML; serve `examples/real-world/` and point the CLI at it. Nothing third-party is
automated — only the pinned libraries are downloaded by the browser.

```sh
python3 -m http.server 47393          # run from examples/real-world/
pnpm tabquest explore examples/real-world/chosen-multiple-tab-trap/task.before.json \
  --base http://127.0.0.1:47393 --out examples/real-world/chosen-multiple-tab-trap/before.trace.json
pnpm tabquest explore examples/real-world/chosen-multiple-tab-trap/task.after.json \
  --base http://127.0.0.1:47393 --out examples/real-world/chosen-multiple-tab-trap/after.trace.json
```

## What TabQuest reported before (`before.html`, exit code 1)

```
stats: 1 macro states · 6 nodes · 60 presses · 2923 ms
findings: 2
  trap — Keyboard trap: focus cycles through 1 control(s) ('input' textbox). The tested keys offer no route to page-level focus or the goal. Reverse-ring mismatch: Shift+Tab from <input> textbox reached <input> textbox but the Tab ring predicts <body> control.
  completed — Task completed keyboard-only in 3 key presses.
```

The trap's replay is a single `Tab` — the fewest presses that get a user from the top of the page into the ring.

## What TabQuest reported after (`after.html`, exit code 1)

```
stats: 1 macro states · 6 nodes · 60 presses · 2859 ms
findings: 2
  trap — Keyboard trap: focus cycles through 1 control(s) ('input' textbox). The tested keys offer no route to page-level focus or the goal. Reverse-ring mismatch: Shift+Tab from <input> textbox reached <input> textbox but the Tab ring predicts <body> control.
  completed — Task completed keyboard-only in 3 key presses.
```

Identical findings. `disable_search: true` does not remove the search input from a multiple select — Chosen's
documentation says the option is for single selects only — and the trace still records focus on the same four
controls (the body, the search input, the "Accept the terms" button and the "Back to the top" link) across six
nodes in one macro state.

## Honest limits of this reproduction

- **There is no documented option that removes this trap on a multiple select.** The "after" page is the closest
  documented lever, not a fix, and it changes nothing. Nobody should read this case as "1.8.7 is broken and an
  upgrade fixes it": 1.8.7 (published 2018) is the latest release, and the open reports above date back to 2012.
- **The `completed` finding is the backwards route**, explained above. Read it together with the `trap` finding,
  not as a contradiction.
- **The trap is reported within the five tested keys.** Chosen has other shortcuts; the audit cannot know them and
  says so by scoping the verdict to Tab, Shift+Tab, Enter, Space and Escape.
- **The exact cause inside Chosen is not diagnosed here.** The trace shows focus returning to the same input for
  all five keys; the README does not claim which handler does it.
- **One browser.** Chromium only.
- **No third-party site was audited.** Both pages are local files; only the pinned libraries are fetched from a
  CDN. Traces need network access to jsDelivr to reproduce.
