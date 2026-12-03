# Design Document

## `boundsLine(trace: Trace): string` in `apps/web/src/trace/provenance.ts`

```
Bounds: 40 DOM states, 80 focus positions per Tab ring, depth 25, 90 s. This run finished inside them (8 DOM states, 36 focus positions).
Bounds: 40 DOM states, 80 focus positions per Tab ring, depth 25, 90 s. This run stopped at a bound, so it gives no verdict past it.
```

Pure, no I/O. `App.tsx` renders it as `<p className="hint" data-testid="bounds">` after the provenance line, for every
trace (golden or sample). Singular/plural follows each count ("1 DOM state").

## Properties (`apps/web/src/trace/boundsLine.property.test.ts`, shared seeded `RUNS`, 200 runs)

### Property 1: the numbers are the trace's numbers (1.1, 1.2)
For any generated trace with random bounds (positive integers, `timeoutMs` sometimes not a multiple of 1000), the line
contains each bound with its unit, and the time is `N s` exactly when `timeoutMs % 1000 === 0`, else `N ms`. The
reference parses the numbers back out of the line with one regex and compares them with `task.bounds`.

### Property 2: truncated never reads as finished (1.3, 1.4)
`truncated` true: contains "stopped at a bound" and "no verdict", never "finished inside". `truncated` false:
contains "finished inside them" and the parsed `macroStates` and `nodes` equal `stats`.

### Unit test (App.test.tsx)
The rendered `bounds` line equals `boundsLine` of the trace the app shows, and sits right after the provenance line.

## Mutation plan
Hard-code 40; drop the ms branch; ignore `truncated`; print `stats.presses` instead of `stats.nodes`. Each must fail.
