# Real-world keyboard traps, reproduced locally

Documented keyboard problems in widely used open-source components, reproduced at the pinned version with the
buggy page (`before.html`) and the fixed page (`after.html`), each run through the real explorer. A case only
stays here if `tabquest explore` reports the problem on `before.html` and it is gone on `after.html`; the
commands and their real output are in each case's README.

| Case                                                    | Component                    | Before                                             | After                                               |
| ------------------------------------------------------- | ---------------------------- | -------------------------------------------------- | --------------------------------------------------- |
| [`monaco-tab-trapping/`](monaco-tab-trapping)           | `monaco-editor@0.52.2` (MIT) | `trap` — Tab never leaves the editor               | no trap; Tab and Shift+Tab leave in both directions |
| [`codemirror5-tab-trapping/`](codemirror5-tab-trapping) | `codemirror@5.65.21` (MIT)   | `trap` — Tab and Shift+Tab both stay in the editor | no trap; both directions rebound via `extraKeys`    |

## What TabQuest does not catch (yet)

[`cc-preferences-shift-tab/`](cc-preferences-shift-tab) rebuilds a documented bug in `vanilla-cookieconsent` 3.1.0
(fixed in 3.2.1), where Shift+Tab moves focus out of the preferences dialog onto a control behind the overlay. The
explorer gives the same verdict before and after the fix: focus escaping a dialog onto a real control is none of
trap, blocked, intentional loop or focus lost, and on that modal-first page it counted one focus position where a
hand probe finds a three-control ring. Both are recorded there as limits rather than hidden.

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
- No live third-party site is ever driven: each page is a local file, and the only network traffic is the
  pinned library from jsDelivr. The explorer presses Enter, and pressing Enter on someone else's site can
  submit a form.
- Only MIT/Apache/BSD code is loaded, from a jsDelivr URL pinned to an exact version, credited in a comment in
  the page.
- If the audit misses a documented bug, the README says so instead of dressing the trace up.
