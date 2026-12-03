# Design Document

## Change
- `Maze.tsx`: while collapsed, split the hidden nodes (`Object.keys(trace.nodes)` not in `drawnNodes`) into revealed
  R (drawn once the toggle is on: tiles of every `layout.rooms[].variants`) and folded F (not drawn even then). The label is
  `Maze map, N of M rooms. <note> Scroll inside this region to see the rooms drawn.` where `<note>` is
  - R > 0, F = 0: `R focus position(s) is/are not drawn; press Show full graph to draw it/them.`
  - R > 0, F > 0: `R+F focus positions are not drawn; press Show full graph to draw R of them. The other F stay folded into summaries.`
  - R = 0, F > 0: `F focus position(s) is/are folded into summaries and not drawn; Show full graph does not draw it/them.`
  and the current "every room" text when R + F = 0 or the full graph is shown.
- `Maze.tsx`: tombstone second line `NO EXIT` becomes `UNREACHED` (9 characters; the stone is 70 px wide at a 9 px
  monospace font, so it fits).

## Properties (Maze.property.test.tsx, fast-check via the shared seeded `RUNS`, 200 runs)

### Property 12: the viewport label is truthful (1.1-1.4)
For any generated trace and step, read the collapsed label, press the toggle, and compare the DOM before and after
(trace nodes with a `[data-testid="maze-tile"][data-node]`). R = nodes with no tile before and a tile after; F = nodes
with no tile after. The label states exactly the counts of the matching case above, and, while F > 0, never promises the draw: it does not match `press Show full graph to draw (them|it).` (the R = 0 label
legitimately ends "Show full graph does not draw them.", so the check is scoped to the promise).
If R + F = 0 it contains `every room`. After the toggle the label contains `every room` and no "not drawn", the room
counts equal the number of drawn `maze-room` elements and the layout room count, and the number of `maze-folded-node`
elements equals F. The reference is the DOM, not the `drawnNodes` set used by the code.

### Property 13: "no exit" wording only with a trap (2.2)
For any generated trace (full graph shown), if the SVG text matches `/no (keyboard )?exit/i` then the trace has a
`trap` finding.

### Unit tests (Maze.test.tsx)
- The Cursed Checkout golden collapsed (36 positions): the label gives R and F read from the DOM before and after the toggle, and F is still omitted after it, each with a `maze-folded-node` (1.1, 1.2).
- A synthetic room whose two visited variants fill the cap and leave a third folded (R = 0, F = 4): the label says the button does not draw them, never "press Show full graph to draw", the tile count is unchanged by the toggle, and F `maze-folded-node` elements remain (1.2). The generated traces of Property 12 never reach this case (the shared generator has three macros, at most two variants per room), so this deterministic test covers it.
- A blocked-only trace: tombstone text is `GOAL` and `UNREACHED`, no `EXIT` (2.1).

## Mutation plan
Keep "every room" unconditionally; drop the count; count drawn instead of hidden; restore "NO EXIT"; treat folded nodes as revealed (F = 0). Each must fail.
