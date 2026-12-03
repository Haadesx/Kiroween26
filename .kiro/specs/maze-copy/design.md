# Design Document

## Change
- `Maze.tsx`: compute `hiddenCount` = number of `Object.keys(trace.nodes)` not in `drawnNodes`, used only while
  collapsed. The label becomes
  `Maze map, N of M rooms. K focus position(s) are not drawn; press Show full graph to draw them. Scroll inside this region to see the rooms drawn.`
  when K > 0, and the current text otherwise.
- `Maze.tsx`: tombstone second line `NO EXIT` becomes `UNREACHED` (9 characters; the stone is 70 px wide at a 9 px
  monospace font, so it fits).

## Properties (Maze.property.test.tsx, fast-check via the shared seeded `RUNS`, 200 runs)

### Property 12: the viewport label is truthful (1.1-1.3)
For any generated trace and step, collapsed: count hidden nodes from the DOM (trace nodes with no
`[data-testid="maze-tile"][data-node]`). If K > 0 the label contains `${K} focus position`, `Show full graph`, and
not `every room`; if K = 0 it contains `every room`. After the toggle the label contains `every room`. The room counts
equal the number of drawn `maze-room` elements and the layout room count. The reference is the DOM, not the
`drawnNodes` set used by the code.

### Property 13: "no exit" wording only with a trap (2.2)
For any generated trace (full graph shown), if the SVG text matches `/no (keyboard )?exit/i` then the trace has a
`trap` finding.

### Unit tests (Maze.test.tsx)
- The sample trace collapsed: the label names the hidden count and Show full graph (1.1).
- A blocked-only trace: tombstone text is `GOAL` and `UNREACHED`, no `EXIT` (2.1).

## Mutation plan
Keep "every room" unconditionally; drop the count; count drawn instead of hidden; restore "NO EXIT". Each must fail.
