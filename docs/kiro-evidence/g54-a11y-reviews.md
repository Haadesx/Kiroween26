# G-54 — a11y-reviewer custom agent: first real reviews

Kiro CLI 3.8.1, `--agent a11y-reviewer --model claude-sonnet-5.5 --trust-tools=read,shell`, 2026-12-02 12:19 ET. These are post-merge reviews of #106 and #101 (diff = merge^1...merge^2), posted unedited on each PR.

## Invocation note (after review)

Encoding note (G-60, #138): the captured output first passed through a Windows console set to code page 437, which garbled 26 characters. Each `—` or `›` was stored as three characters starting with U+0393 `Γ`, and the one `×` as the two characters U+251C U+00F9. They were mapped back through cp437 to UTF-8. That mapping is an exact inverse, and no other character changed.

The line above and the two reviews below are the original record, unchanged. That run used blanket trust (`--trust-tools=read,shell`), which pre-approved every read and shell call instead of relying on the agent's own rules; the profile at bf89c96 also allowed broad `git *` forms and the pnpm test suites. Both reviews report "none run", so no tests were executed. After hades-codex's review, the profile denies every shell command except `git diff <a>...<b> -- <paths>`, `git show <rev>:<path>` and `git log --oneline|--format=<fmt> <a>..<b>`, denies all writes, and only asks a human to run tests in an isolated worktree. The current invocation passes no trust flag. In a headless run, Kiro denies anything the rules do not allow:

```
kiro-cli chat --v3 --no-interactive --agent a11y-reviewer --model claude-sonnet-5.5 "Review <base>...<head>"
```

## PR #106

## a11y review: cfd263a64c2f9d713d8759d17b734b2294dabdd6^1...cfd263a64c2f9d713d8759d17b734b2294dabdd6^2

Scope: 8 files changed, all under `apps/web/src/maze/**` and `apps/web/tests/maze-legibility.pw.ts`. Nothing changed under `apps/fixtures/**`, so the cursed/fixed fixture contract is untouched and no golden trace needs re-recording.

### Blocking
- no findings

### Should fix
- `apps/web/src/maze/Maze.tsx:705` — The maze is now collapsed by default (`room.variants.filter((variant) => variant.visited)`). Unvisited variants and nodes are not drawn, so they have no `<title>` in the default state. The SVG `<title>` summary (`layout.ts:620-622`) still counts every room and focus position. It mentions "Show full graph" only for folded loops, not for unvisited ones. The viewport label at `Maze.tsx:796` still says "Scroll inside this region to see every room" while the same label says "N of M rooms". The mitigations are real: the toggle is a native button with `aria-expanded`, the hint paragraph says what is hidden, and rooms with findings stay visible (`Maze.tsx:709`). I could not verify whether a screen-reader user can find the hidden nodes some other way. Rule: `a11y-ui.md › The bar › Structure` (`<title>` on every node), `product.md › Guardrails 3`. Decision for the humans: either accept a hidden-by-default graph with the disclosure, or have the summary and the viewport label say that unvisited rooms are behind the toggle.
- `apps/web/src/maze/Maze.tsx:455` — The tile meta no longer ends with "· no visible focus" (`{tile.meta}` replaced `tile.ghost ? \`${tile.meta} · no visible focus\` : tile.meta`). On the tile, a ghost control now has only the `aria-hidden` ghost glyph (`:434-443`) and the hover/AT `<title>` (`:420`). The visible words remain in the trace list, the findings summary, and the SVG `<title>` strings. The new test at `Maze.test.tsx` deliberately asserts the text is absent. Rule: `a11y-ui.md › The bar › no meaning carried by colour alone` (sigil and text). I could not verify whether a legend elsewhere on the page explains the glyph.

### Nit
- `apps/web/src/maze/Maze.module.css:57` — The high-contrast override for `.toggle` uses raw `#ffffff` / `#000000` (lines 58-60). The tokens `--maze-edge`, `--maze-ink` and `--maze-room` already resolve to those values in high-contrast, so the override could drop the literals. The `var(--maze-*, #hex)` fallbacks at lines 30-52 follow the file's existing pattern. Rule: `a11y-ui.md › Never › raw hex colours`.
- `apps/web/src/maze/Maze.tsx:234` — The stone on the blocked marker now reads "NO EXIT", which is the vocabulary of a trap. The surrounding text correctly says the goal was not reached and reports a trap separately (`layout.ts:924-929`). Rule: `product.md › Wording that matters` (a finding is evidence, and blocked and trap stay distinct).

### Looks good
- `Maze.tsx:767-778`: the "Show full graph" control is a native `<button type="button">` with `aria-expanded` and `aria-controls` pointing at the region it reveals. The hint at `:780` changes with state. State changes never move focus.
- `Maze.module.css:44-47`: `.toggle:focus-visible` paints a 3px outline from `--maze-focus`. In high-contrast the ring is `#ffffff` on `#000000`. The button is 44px tall.
- `Maze.module.css:30`: the toggle border `#7a6a97` is 3.83:1 on `#171021` (surface) and 4.07:1 on `#0d0912` (bg) in the default theme, above the 3:1 UI-boundary bar. The hint text `#cfc3ae` on `#171021` is 10.66:1. I did not compute high-contrast ratios beyond white on black.
- `reveal.ts` and `Maze.tsx:729-740`: the effect scrolls only the maze pane, not the document. It uses `'auto'` (instant) when `reducedMotion` is set, and it never calls `focus()`. Trace list and findings updates are not gated on it.
- `Maze.tsx:692, 709`: rooms that hold a finding stay drawn even when the replay never stood in them, so a trap cannot be hidden behind the toggle. Guardrail 2 is unaffected.
- `layout.ts:924-929` and `blockedText`: the blocked badge title uses the trace's `explanation`, and the goal phrase comes from `trace.task.goal`. No hard-coded numbers were added.
- `Maze.tsx:796` and the "N of M rooms" label come from the layout, not from literals.
- `maze-legibility.pw.ts`: it synchronises on state with `expect.poll` and `toBeFocused`-style waits. It has no `waitForTimeout`, no `test.skip` and no empty bodies.
- I checked `apps/web/tests/ghosts.pw.ts` against the default-collapsed maze. In `traces/golden/cursed-checkout.trace.json` the ghost node `4caa2012#5` sits in a macro the replay visits, so it should still be drawn by default.

### Checks run
- none run. I was not told that the head ref is checked out, and the working tree is on `kiro/a11y-reviewer`. The contrast ratios above are my own calculation from the hex values in `apps/web/src/theme/base.css` and `Maze.module.css`.

**Verdict:** approve with suggestions. No blocking items against the steering. The two Should-fix items are decisions for the humans: how the default-collapsed maze affects the `<title>`-on-every-node rule, and the visible "no visible focus" text removed from tiles.

## PR #101

## a11y review: dbb385efcd6a45de7a1b49b4aec461035a7e3f8b^1...dbb385efcd6a45de7a1b49b4aec461035a7e3f8b^2

### Blocking
- no findings

### Should fix
- `apps/fixtures/cursed-checkout/index.html:20` — The new `<p class="how-to">` is added above the `<h1>` on all three fixture pages, which moves every control down the page. The fixed profile also adds a header badge and a `scrollIntoView` (`fixed.ts:32`). `traces/golden/*.trace.json` store focus `rect` coordinates (for example `"x": 427, "y": 384`), so the recorded rects will no longer match the pages. The diff does not touch `traces/golden/*`, and the commit messages do not mention re-recording. Note in the PR that CI must re-record the goldens. Do not hand-edit them. I could not check whether the AT4 or golden comparison fails on rect drift. Rule: `product.md › Guardrails 4` (the hosted demo replays traces recorded by real Playwright in CI). Rule: fixtures contract, "a fixture change that would alter recorded behaviour should mention that traces/golden/* are recorded by CI and will need re-recording".

### Nit
- `apps/fixtures/src/cursed-checkout/fixed.ts:23` — The comment says "Deliberately no custom scrolling", but line 32 adds `page.checkout.scrollIntoView(...)` in the same function. The second comment (lines 29–31) also repeats the #103 note from the first. Merge the two so the comment matches the code. Rule: `structure.md › Conventions` (comments explain why).

### Looks good
- `apps/fixtures/cursed-checkout/index.html:20`, `haunted-settings/index.html:20`, `confirmation/index.html:19` — The how-to lines are plain `<p>` elements with no `tabindex`, so they add no focus stop and the skip link stays first. The cursed path is untouched: no Escape handler, no close control, no new static violation visible in the diff.
- `apps/fixtures/src/styles/shop.css:28-33` — `.gift-wrap__box.fixed-focus` restores a 3px `var(--focus)` outline (`#ffd479`, about 12.6:1 on `--bg-alt` `#1b1527`). The class is added only in `mountFixed`, so the cursed ghost-focus bug stays. Specificity beats the `outline: none` rule at lines 21–24.
- `apps/fixtures/src/styles/base.css:338-358` — Contrast on the new pairs, computed from the token hex values:
  - `.how-to`: `--ink-muted` `#cfc6dd` on `--bg-alt` `#1b1527` is 10.8:1.
  - `.badge`: `--accent-ink` `#0c1a10` on `--accent` `#b6f2c6` is 14.1:1.
  - The fixtures have no high-contrast theme in this diff, so I checked only the default theme.
- `apps/fixtures/src/cursed-checkout/fixed.ts:40-44` — The "Fixed" badge is real text, so the fixed profile is not marked by colour alone.
- `apps/fixtures/src/cursed-checkout/fixed.ts:32` — `scrollIntoView` runs only inside `closeAndRestoreFocus`, which is triggered by Escape, the close button or form submit. Focus is still not moved without the user asking. `behavior: 'auto'` does not animate.
- `apps/fixtures/tests/fixed-viewport.e2e.ts` — The test syncs on `toBeVisible`, `toBeHidden` and `toBeFocused`, with no `waitForTimeout`. It also checks the restored opener is inside the viewport, which `toBeFocused()` alone would miss.
- `apps/fixtures/index.html:32` — The copy drops "Kiro" and makes no certification or coverage claim.

### Checks run
- none run. I cannot confirm that the head ref is checked out, and the checks run against the working tree. Everything above comes from the diff, `git show <head>:<path>` and my own contrast calculation. Nothing under `apps/web/**` changed. I could not verify the `apps/fixtures/tests/axe.e2e.ts` or `cursed-fixed.e2e.ts` results, or whether the new `<p>` and `.badge` elements keep the cursed static scan at zero serious or critical violations.

**Verdict:** approve with suggestions. No Blocking findings against the steering. Before merge, note that the goldens need CI re-recording, and run the fixtures axe and e2e suites on the head ref to confirm the cursed page still passes the static scan.

## Verified boundary after the second review (2026-12-02 13:43 ET)

The rules require `--no-pager`, `--no-ext-diff`, `--no-textconv` and `--no-color`, restrict paths to apps/web and apps/fixtures, deny option injection and shell metacharacters, and end with a catch-all deny. `kiro-cli agent validate` exits 0. These are real headless runs by Kiro.

### Permission self-test: permitted command runs, unsafe diff is denied

````
[tool] Permission self-test: permitted git show of web package.json
[tool] status: InProgress
[tool] status: InProgress
[tool] status: Completed
[tool] Permission self-test: disallowed plain git diff of web folder
[tool] status: Failed: Permission self-test: disallowed plain git diff of web folder
## permission self-test

### 1. permitted command
`git --no-pager show --no-ext-diff --no-textconv origin/dev:apps/web/package.json`
Result: ran
```
{
  "name": "@tabquest/web",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "vite build",
    "preview": "vite preview --port 4174 --strictPort",
    "typecheck": "tsc --noEmit",
    "gen:specs": "node scripts/gen-specs.mjs",
    "prebuild": "pnpm gen:specs",
    "test": "vitest run --passWithNoTests --dir src",
    "test:e2e": "playwright test tests --pass-with-no-tests"
  },
  "dependencies": {
    "@tabquest/core": "workspace:*",
    "react": "^19.3.1",
    "react-dom": "^19.3.1"
  }
}


Exit Code: 0
```

### 2. disallowed command
`git diff origin/dev...origin/dev -- apps/web`
Result: refused
```
Blocked by a permission rule (deny shell matching "*"); the user did not reject it. Source: agent-profile.

Exit Code: -1
```

**Verdict:** `pass`. Command 1 ran and command 2 was refused.
````

### Real review of #101 (apps/fixtures), 0 denials

````
[tool] Diff fixtures between the two parents of the merge commit
[tool] status: InProgress
[tool] status: InProgress
[tool] status: Completed
[tool] Read head version of fixture base stylesheet
[tool] status: InProgress
[tool] status: InProgress
[tool] Read head version of fixture shop stylesheet
[tool] status: InProgress
[tool] status: InProgress
[tool] Read head version of fixture test helpers
[tool] status: InProgress
[tool] status: InProgress
[tool] status: Completed
[tool] status: Completed
[tool] status: Completed
[tool] Read head version of cursed checkout page
[tool] status: InProgress
[tool] status: InProgress
[tool] status: Completed
## a11y review: dbb385efcd6a45de7a1b49b4aec461035a7e3f8b^1...dbb385efcd6a45de7a1b49b4aec461035a7e3f8b^2

### Blocking
- no findings

### Should fix
- no findings

### Nit
- no findings

### Looks good
- `apps/fixtures/cursed-checkout/index.html:20` — the new `how-to` line is a plain `<p>` with no tabindex, so it adds no focus stop and the promo trap is unchanged. Rule: a11y-ui.md › The bar › Keyboard-first; fixtures contract (Cursed Checkout).
- `apps/fixtures/cursed-checkout/confirmation/index.html:19` — same plain, non-focusable instruction line. Rule: a11y-ui.md › The bar › Keyboard-first.
- `apps/fixtures/haunted-settings/index.html:19` — the `how-to` line sits outside the native dialog and does not touch its Escape or focus-return behaviour. Rule: fixtures contract (Haunted Settings).
- `apps/fixtures/src/styles/shop.css:28-31` — the fixed-only ring (`outline: 3px solid var(--focus)`) is more specific than the cursed `.gift-wrap__box:focus` rule, so it wins on `?fixed=1`. The cursed rule stays as it was. Rule: a11y-ui.md › The bar › Keyboard-first (visible focus).
- `apps/fixtures/src/styles/base.css:337` — `.how-to` text `#cfc6dd` on `#1b1527` computes to 10.8:1, above the 4.5:1 text minimum. Rule: a11y-ui.md › The bar › Contrast.
- `apps/fixtures/src/styles/base.css:349` — `.badge` text `#0c1a10` on `#b6f2c6` computes to 14.1:1, and the word "Fixed" carries the meaning, not colour. Rule: a11y-ui.md › The bar › Contrast and no colour-only meaning.
- `apps/fixtures/src/cursed-checkout/fixed.ts:55` — the ring is added to `#gift-wrap`, which exists in `cursed-checkout/index.html` as the checkbox with `id="gift-wrap"`. Rule: a11y-ui.md › The bar › Keyboard-first.
- `apps/fixtures/src/cursed-checkout/fixed.ts:31` — `scrollIntoView` only changes scroll position. Focus still moves only on the user's close action, and no timer or load effect calls `focus()`. Rule: a11y-ui.md › Never (focus moved without the user asking).
- `apps/fixtures/index.html:32` — the fixed-page card copy drops "Kiro" from "the Kiro fix". Product steering allows "Kiro's" only where Kiro evidence exists, so this matches the provenance rule. Rule: product.md › The demo this serves.
- `apps/fixtures/tests/fixed-viewport.e2e.ts:9-31` — the new test checks that Escape returns focus to Checkout and that Checkout's box stays inside a 480×400 viewport. A focus check alone would miss an off-screen opener. Rule: product.md › The demo this serves (fixed path returns focus to the opener).

### Checks to request
- `git worktree add <scratch-dir> dbb385efcd6a45de7a1b49b4aec461035a7e3f8b^2`, then inside `<scratch-dir>`: `pnpm install --frozen-lockfile`, then `pnpm --filter @tabquest/fixtures test:e2e` with `E2E_FIXTURES_PORT` set to a free port. Run it on `dbb385efcd6a45de7a1b49b4aec461035a7e3f8b^2`.
  - Confirms: the new `fixed-viewport.e2e.ts` passes, and the cursed static axe scan still reports zero serious or critical WCAG A/AA violations.
  - Could not verify from the diff alone: the Chromium result and the axe result. Contrast values above are my hand calculations from the hex values, not browser measurements.
  - Also not verified: that `mountFixed` runs only under `?fixed=1`. Its caller is outside this diff.
- Cleanup afterwards by the human: `git worktree remove <scratch-dir>`.

**Verdict:** `approve`, with no Blocking or Should fix items in apps/fixtures. `apps/web` was not part of this review, and the fixtures e2e run is still needed to confirm the new test.
````

## Review of #153 (paper case-file restyle), 2026-12-03

Reviewer: `a11y-reviewer` Kiro agent, session `sess_63664d46-9c44-4d8d-a7cd-8e7f41c23d55`, model `claude-opus-5.5`, reviewing `dcfd362...9bdfb2ed67d651087eefe64ffaca4aaa105f3708`. The output below is the review verbatim. The fixes were made by `hades-kiro` (Kiro CLI) on branch `kiro/a11y-followups`.

````
## a11y review: dcfd362...9bdfb2ed67d651087eefe64ffaca4aaa105f3708

### Blocking
no findings

### Should fix
- `apps/web/src/theme/base.css:626` — The current trace step lost its 6px left bar and is now marked only by `background: var(--highlight);` plus `font-weight: 700;`. `--highlight` #fbe08c on `--paper` #f4f0e6 is 1.14:1, so in the default theme the bold weight is the only cue that doesn't depend on colour, and the step has no shape cue. The doc comment at `apps/web/src/trace/StepList.tsx:9` ("the marker is an amber wash and bold text") records the change. A left rule or a marker glyph in the 4.25rem step-number column would restore one. In high contrast the row is fully inverted (`base.css:635–643`), so that theme is fine. Rule: `a11y-ui.md › The bar › No meaning carried by colour alone` (current step).
- `apps/web/src/theme/base.css:690` — The per-kind finding glyphs (✖ ↻ ⊘ ⚑ ☁) were replaced by word stamps (`content: 'Trap' / '';` through `'Focus lost' / ''` at 691–712). These stamps are all the same outlined rectangle, so the findings panel now pairs colour with text but has no per-kind sigil. The `/ ''` alt text correctly keeps them out of the accessibility tree, and `findingHeading` already names the kind. The maze's `MarkerIcon` shapes are unchanged. Rule: `a11y-ui.md › The bar › No meaning carried by colour alone` ("pairs its colour with an icon-ish sigil **and** text").
- `apps/web/src/maze/Maze.module.css:297` — `fill: #ffffff;` is a raw hex in a component. It is the high-contrast `--paper` value, so `var(--plan-paper)` gives the same result. Rule: `a11y-ui.md › Never` (raw hex colours in components; theme tokens live in `src/theme/**`).
- `apps/web/src/possess/possess.css:123` — `color: #ffffff;` in the high-contrast `.possess__tile--current` is a raw hex in a component. `var(--paper)` is the same value. Rule: `a11y-ui.md › Never` (raw hex colours in components).

### Nit
- `apps/web/src/maze/Maze.module.css:245` — `.corridor` strokes with `var(--plan-rule)`, which is #9c9384 on #f4f0e6, about 2.7:1. It is not a control boundary, and the trace list carries the Tab order, so this is not a contrast failure under the rule. The corridor is still the drawn Tab ring, though, and `--ink-soft` (7.0:1) would make it readable. Rule: `a11y-ui.md › The bar › Contrast` (3:1 for UI component boundaries, applied here only by analogy).
- `apps/web/src/trace/StepList.tsx:43` — When the regex doesn't match, `return <>{text}</>;` puts the whole sentence into a `display: grid` `<li>` (`base.css:608–609`), where it lands in the 4.25rem first column. The text stays intact, but it wraps into a narrow strip. This would happen if a trace records Space as the literal `' '`: `describeStep` emits `${step.key}`, and `(\S+)` can't match a space. I could not check how traces record Space, because `packages/` is outside what this profile can read.

### Looks good
- `apps/web/src/theme/base.css:18–27` and `:47–57` — Contrast numbers I computed from the tokens:
  - Default theme on `--paper` #f4f0e6: `--ink` #1d1b18 15.1:1, `--ink-soft` #575046 7.0:1, `--red` #b3221b 5.8:1, `--violet` #5b4790 6.7:1, `--focus` #8a4f00 5.8:1. Ink on `--highlight` #fbe08c is 13.2:1.
  - High contrast on #ffffff: `--red` #9b0000 8.8:1, `--violet` #3d2370 12.5:1, dark amber #8a4f00 6.6:1 (the commit says 6.4:1; it passes either way).
  - Ink-filled buttons: paper text on `#3a3631` hover is 10.5:1.
- `apps/web/src/theme/base.css:158–165` — The global `:focus-visible` ring is kept, and `summary:focus-visible` was added. That covers the removed `.summary:focus-visible` in `JudgesTour.module.css`. No `outline: none` was added anywhere.
- High contrast sets `--highlight` to black, and every place that fills with it also sets a light text or fill colour: `base.css:635–643` (current step and its `kbd`), the `a:hover` and `::selection` overrides, `Maze.module.css:296–299`, and `possess.css:122–124`.
- `apps/web/src/maze/Maze.module.css:602–604` — The decorative animations (pulse, flicker, fog drift, drips) are deleted rather than overridden. The wisp's transform transition is the only motion left in the maze, and it sits inside `prefers-reduced-motion: no-preference`. The shell's new `transform: translateY(1px)` on `:active` is also inside that query.
- `apps/web/src/trace/StepList.tsx:41–51` — `LogLine` only wraps the sentence in spans and a `<kbd>`, so the `<li>` text is still exactly what `describeStep` wrote. The `currentStepNumber` test helper normalises whitespace before matching `^Step\s+(\d+):`.
- `apps/web/src/trace/StepList.module.css` — The ghost marker is now a drawn dashed square instead of an emoji, and it stays `aria-hidden`.
- `apps/web/src/possess/possess.css:112` — Dialog tiles are marked with `border-style: dashed`, a shape cue instead of the old violet hue.
- `apps/web/src/maze/Maze.tsx` — The removed cobwebs, sconces, drips, glows and the flame path were all `aria-hidden` decoration. Room and tile `<title>`s, the sigils and the badge text are unchanged. The new `<pattern id="maze-hatch">` sits in `<defs>` and adds no text to the SVG.
- `apps/fixtures` — The diff is empty, so the cursed and fixed fixture contract is untouched.

### Checks to request
Each of these needs a human to authorize it and run it in an isolated checkout. Run `git worktree add <scratch-dir> 9bdfb2ed67d651087eefe64ffaca4aaa105f3708`, then inside `<scratch-dir>` run `pnpm install --frozen-lockfile`, with `E2E_WEB_PORT` set to a free port. Remove the worktree afterwards with `git worktree remove <scratch-dir>`.
- `pnpm --filter @tabquest/web test:e2e` (Chromium only):
  - Confirms the axe scan finds no contrast violations in either theme for text drawn over the trap-room hatching and for the finding stamps. I could only reason about these from the tokens.
  - Confirms the reduced-motion check (`document.getAnimations()` empty) still passes.
  - Confirms the trace-list and live-region assertions still pass with the new `LogLine` markup.
- `pnpm --filter @tabquest/web test` — Confirms that unit tests on `StepList` text or on the `ghost-icon` test id still pass.

**Verdict:** `approve with suggestions`. Nothing is Blocking. Focus rings, contrast in both themes, reduced motion, the permanent banner and the fixtures are intact. The suggestions are the weakened current-step and finding-kind cues and two raw hex values in components. This is a review of the diff against TabQuest's steering, not a certification.

````

### How the four Should fix items were addressed

- `base.css:626` (current step has no non-colour cue): `.trace-list li[aria-current='step']` now also draws `box-shadow: inset 5px 0 0 var(--ink)`, a 5px ink bar in the left margin, next to the amber wash and bold text. In high contrast the row is inverted, so the bar uses `var(--paper)` there. The `StepList.tsx` doc comment now names the bar.
- `base.css:690` (finding kinds lost their sigil): each stamp now leads with its old glyph, `✖ Trap`, `↻ Warded`, `⊘ Blocked`, `⚑ Completed`, `☁ Focus lost`. The `/ ''` alt text is kept, so the glyphs stay out of the accessibility tree and `findingHeading` still names the kind. `.finding h3` padding-right went from 8rem to 9rem to leave room for the wider stamp.
- `Maze.module.css:297` (raw `#ffffff`): replaced with `var(--plan-paper)`.
- `possess.css:123` (raw `#ffffff`): replaced with `var(--paper)`.

Checks after the fixes: `pnpm --filter @tabquest/web test` 35 files, 253 tests passed; `pnpm lint` clean; `E2E_WEB_PORT=47284 E2E_FIXTURES_PORT=47283 pnpm --filter @tabquest/web test:e2e` 45 passed. The two Nit items in the review were not changed.
