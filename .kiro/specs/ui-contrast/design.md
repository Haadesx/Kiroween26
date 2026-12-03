# Design Document

## Overview

Three test files and one pure module. No app code changes; one comment in `base.css` is corrected.

- `apps/web/src/theme/contrast.ts`: `parseColor`, `composite`, `luminance`, `contrastRatio`, `TEXT_MIN = 4.5`,
  `NON_TEXT_MIN = 3`. Pure, no DOM, no Node APIs, so Vitest (jsdom) and Playwright (Node) import the same code. The app
  does not import it, so it is not in the bundle.
- `apps/web/src/theme/contrast.property.test.ts`: Properties 1-4 with fast-check, the web suite's shared `RUNS`
  (200 runs, seed from `FC_SEED`).
- `apps/web/src/theme/tokens.test.ts`: Properties 5-7. Reads `base.css` with Vite's `?raw` import (the web package has
  no Node types), parses `--name: #hex;` declarations from the `:root` block and the high-contrast block.
- `apps/web/tests/contrast.pw.ts`: Property 8, a keyboard walk in Chromium in both themes.

The luminance uses the sRGB threshold 0.04045. WCAG 2.x prints 0.03928; the two differ only for channel values 10 and
11 of 255, by less than 0.0001 in luminance, which cannot move any ratio here across a minimum.

## Drawn pairs (the oracle for Requirement 2)

Written from the stylesheets, not generated from the token list, so a token dropped from the table fails a review
rather than passing a generator.

| Theme | Kind | Foreground | Background | Where it is drawn |
|---|---|---|---|---|
| both | text | `--ink` | `--paper` | body text on the sheets, controls (`base.css` button, select) |
| both | text | `--ink` | `--paper-deep` | hovered button or select |
| both | text | `--ink` | `--manila` | folder-tab section labels |
| default | text | `--ink` | `--highlight` | current trace line, `::selection`, current Possess tile |
| both | text | `--ink-soft` | `--paper` | section labels, hints, step numbers, captions |
| both | text | `--red` | `--paper` | trap heading and stamp |
| both | text | `--violet` | `--paper` | warded stamp |
| both | text | `--paper` | `--ink` | primary and pressed buttons |
| both | text | `--ink` | `--paper` | skip link (paper box, ink text) |
| both | text | `--desk-ink` | `--desk` | header, footer and page text on the desk |
| both | text | `--desk-ink` | `--desk-raised` | the same at the top of the desk gradient |
| both | text | `--desk-soft` | `--desk` | banner under the logo |
| both | text | `--desk-soft` | `--desk-raised` | the same at the top of the desk gradient |
| high contrast | text | `--paper` | `--highlight` | current Possess tile (`possess.css`); the current trace line and `::selection` use literal `#ffffff` on the same black |
| both | non-text | `--focus` | `--paper` | focus ring on the sheets (offset 3-4px, so drawn on the page) |
| both | non-text | `--focus-desk` | `--desk` | focus ring in the header, the footer and on the skip link |
| both | non-text | `--focus-desk` | `--desk-raised` | the same at the top of the desk gradient |
| both | non-text | `--desk-soft` | `--desk` | edge of the high-contrast switch on the desk |
| both | non-text | `--ink` | `--paper` | button and select edges, wisp core stroke |
| both | non-text | `--ink` | `--paper-deep` | edge of a hovered control |
| default | non-text | `--focus` | `--highlight` | current maze tile stroke on its highlight fill |
| high contrast | non-text | `--amber` | `--paper` | current maze tile stroke and wisp halo (`Maze.module.css`) |

Revised after #189 (Night Shift theme, merged into dev at 182fdd0): the page now sits on a dark desk (`--desk`,
`--desk-raised`) with its own text and focus tokens, sections carry manila folder tabs, and link hover no longer uses
`--highlight`. The token table only checks flat token pairs. Where the desk ring crosses drawn content (the skip
link over the lit logo), only the browser walk (Property 8) can see it.
Mutants for this revision (2026-12-03 14:25-14:26 ET, one at a time in `base.css`, restored): M22 `--focus-desk` dimmed
(4 tests fail), M23 `--desk-soft` dimmed (4 fail), M24 `--manila` darkened (1 fails), M25 the high-contrast
`::selection` override renamed (1 fails): 4 of 4 killed. The skip-link ring on the trial merge was the red case for
Property 8 (1 of 7 walk tests failed), and it passes with the inner ink ring.

Not a drawn pair: high-contrast `--ink` on `--highlight` (both `#000000`, 1:1). Every place that puts `--highlight`
behind text in high contrast overrides the text to white (`base.css` current line, `::selection`; `possess.css`
current tile). `--rule` is decorative and is never a control edge, and `--manila-edge` only outlines the folder
tabs; Property 8 measures the real control edges.
## Correctness properties

### Property 1: ratio range and symmetry (1.1)
For random opaque colours `a`, `b`: `1 <= ratio(a, b) <= 21`, `ratio(a, b) = ratio(b, a)`, `ratio(a, a) = 1`; and
`ratio(black, white) = 21` exactly.

### Property 2: luminance is monotone per channel (1.2)
For a random colour, a channel index and a delta, raising that channel (capped at 255) does not lower the luminance.

### Property 3: parsing round-trips (1.3)
A random colour written as `#rrggbb`, `#rgb` (from a random 4-bit colour), `rgb(r, g, b)` and `rgba(r, g, b, a)` parses
back to the same channels and alpha; random strings that are none of the accepted forms parse to `null`.

### Property 4: compositing (1.4)
For random top, opaque bottom and alpha: the result is opaque; at alpha 1 it equals the top, at 0 the bottom; every
channel lies between the two inputs' channels.

### Property 5: drawn pairs meet their minimum (2.2, 2.3)
Each row of the table above, in its theme, has `ratio >= 4.5` (text) or `>= 3` (non-text). The failure message names
the row and the ratio.

### Property 6: the table's tokens exist (2.1, 2.4)
Every token in the table is declared as a hex colour in `:root`; the high-contrast block parses and declares at least
the tokens it overrides. A missing token fails instead of being skipped.

### Property 7: stated figures equal the computed ratios (4.1, 4.2)
For each figure in Requirement 4.2, the exact comment text is in `base.css` and the figure equals the computed ratio
rounded to the figure's precision. On `dev` (3610a1f) this fails for the high-contrast amber (stated 6.4, computed
6.56); the comment becomes 6.6.

### Property 8: the keyboard walk (3.1-3.4)
In each theme, click the page's top-left corner (moves the sequential focus starting point to the top without focusing
anything), then press Tab until focus returns to an element already visited (identity, kept in a `WeakSet` in the
page) or leaves the document. For each stop, read the computed outline, border and the `background-color` and
`background-image` of every ancestor in the page, and compute the ratios in Node with `contrast.ts`. Guards: first stop
is the skip link, the footer's "Kiro log" link is reached, at least 15 stops.

Rendered-pixel fallback (Requirement 3.5, added after Codex's integration note on #187: PR #189 puts gradients and an
image behind the Tab stops, and the trial merge of #189 into this branch failed the default-theme walk with
"background has an image" on every stop). When a stop's colour chain reaches a `background-image`, the walk measures
pixels instead. It makes the outline transparent (with `transition: none`), screenshots the box that holds the
measured band (`animations: 'disabled'`, CSS pixel scale), decodes the PNG in the page with a canvas, and returns a
count per colour inside the band: the outline's own area for the ring, and the band 1-3 px outside the border box for
a control edge (the pixel row touching the box is left out, so the box's own anti-aliased edge is not counted). The
measured ratio is the 5th percentile over the band's pixels. The first version took the minimum over distinct colours;
on the #189 trial merge that reported the skip link at 1.01:1 because a few light colours (240,229,204 and
anti-aliased shades of it, from content the band crosses) lay behind its ring on the dark desk (35,25,16), so a few
pixels decided the result. The outline is restored before the next Tab.

Settled pixels (3.6): a screenshot is used only when it equals one taken 100 ms earlier (up to 3 s). The first Tab
ends #189's decorative dot-matrix reveal, which then fades out (450 ms opacity transition, then unmount), and a
separate screenshot taken right after the first Tab showed the area dark with no skip link. With settling in place,
the walk's result on the trial merge did not change (27.5%), so the fade was not the cause of that finding; the
settle stays as a guard, and the fixture test covers a fade driven by a frame loop. If the band never settles, the
stop fails as not measurable.

Finding on the #189 trial merge (reported on #189, not fixed here: web CSS is Hades's lane): the skip link's
3 px amber ring at offset 3 px crosses the lit "TabQuest" logo right under it (saved band screenshot), so 27.5% of
its visible band is at 1.15:1 or less; the ring's top edge is also above the viewport (`top: 0`). Adding
`.skip-link:focus-visible { outline-color: var(--ink); outline-offset: -6px; }` to the merged `base.css` (ring drawn
inside the paper box) made all 7 contrast tests pass on the trial merge.

### Property 8b: the pixel fallback measures what is painted (3.5)
On a fixture page (`page.setContent`) with a 2 px outline at offset 2 px on a button: over a linear gradient whose
stops are both the outline colour, the ring and the edge are reported at 1.00:1; over a light gradient a dark ring
passes; over a gradient that is white at one end and the outline colour at the other, the ring fails (a large part of
the band is under 3:1); a 3 px dot of the ring colour inside the band of a light gradient does not fail the ring (under
5% of the band).

Known limits: the effective background follows the ancestor chain, not the painted pixels, so a sibling drawn under an
element (absolute positioning) is not seen; on `dev` every Tab stop's background resolves to `body`. The walk covers
the page as loaded (Possess and the judges' tour closed); controls inside the opened Possess panel and the live fixture
iframe are not walked.

## Mutation plan

Each change must fail a test, then be restored:
- M1 `contrast.ts`: drop the `+ 0.05` in the ratio's numerator (Property 1).
- M2 `contrast.ts`: weight green 0.0722 and blue 0.7152 (swap) (Property 2 or 5).
- M3 `contrast.ts`: short hex digits not doubled (Property 3).
- M4 `contrast.ts`: composite uses `1 - a` for the top (Property 4).
- M5 `base.css`: `--focus: #9c9384` (the rule colour, 2.7:1) in the default theme (Properties 5 and 8).
- M6 `base.css`: high-contrast `--focus: #ffffff` (Property 5 and the high-contrast walk).
- M7 `base.css`: `--ink-soft: #8a8478` (about 3.3:1) (Property 5).
- M8 `base.css`: button and select edge `var(--rule)` instead of `var(--ink)` (the default-theme walk).
- M9 `base.css`: revert the corrected comment to 6.4 (Property 7).
- M10 `contrast.pw.ts`: drop the starting click (the walk then misses the skip link in high contrast and fails its guard).
- M11-M16 `contrast.ts` (added after the rgb() parser was split for Sonar S5843; Property 3): drop the second-slash
  check (M11), drop the alpha check (M12), drop the three-channel check (M13), take the alpha from a fifth item
  instead of a fourth (M14), unanchor the channel pattern (M15), unanchor the alpha pattern (M16). M11, M12 and M15
  survived the first suite; the malformed-argument cases and the "one argument is not a number" property were added
  for them.
- M17-M21 `contrast.pw.ts` (Requirement 3.5/3.6, Property 8b; 2026-12-03 11:32 ET, each applied alone, the contrast
  file run with Playwright, restored with `git checkout`): M17 no pixel fallback (5 of 7 tests fail), M18 allowance 0
  (1 fails: the few-pixels test, so its dot is inside the band), M19 allowance 0.5 (1 fails), M20 the first screenshot
  is used without settling (1 fails), M21 the outline is not hidden before the screenshot (3 fail). 5 of 5 killed.
