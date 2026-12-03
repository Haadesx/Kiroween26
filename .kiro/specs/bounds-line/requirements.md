# Requirements Document

## Introduction

`apps/web/src/app/HowItWorks.tsx` tells every visitor: "Bounded and honest: explicit budgets are printed with each
trace". No component prints them. `trace.task.bounds` (40 DOM states, 80 focus positions per Tab ring, depth 25,
90 000 ms by default) is in every trace, but the UI only mentions bounds when a run is truncated (`Findings.tsx`). Kiro's
spec audit raised this as haunted-ui open question 3 (#123), and it is still true on `dev` (9145b7f).

Bounded exploration is differentiator 2 in product steering, and "stopped at a bound, no verdict" is the required
wording for a truncated run. So the fix is to make the sentence true, not delete it. GOAL item G-76.

Scope: `apps/web/src/trace/provenance.ts` (a new `boundsLine`), one line in `apps/web/src/app/App.tsx`, their tests,
this spec. Out of scope: `types.ts` (frozen), the explorer, the findings panel's truncation notice.

## Requirements

### Requirement 1: Every trace shows the bounds it ran under

**User Story:** As a judge, I want to see the budget the audit ran under next to the maze, so that "bounded audit" is something I can read, not a promise.

#### Acceptance Criteria

1. WHEN a trace is shown, THE app SHALL print one line under the provenance line that gives the trace's `task.bounds`: DOM states, focus positions per Tab ring, depth and time limit.
2. EVERY number in the line SHALL come from the trace. The time limit SHALL be in whole seconds when `timeoutMs` is a multiple of 1000, and in milliseconds otherwise.
3. WHEN `stats.truncated` is false, THE line SHALL say the run finished inside the bounds and give `stats.macroStates` and `stats.nodes`.
4. WHEN `stats.truncated` is true, THE line SHALL say the run stopped at a bound and gives no verdict past it, and SHALL NOT say it finished inside them.

### Requirement 2: The How it works sentence is true

1. THE sentence "explicit budgets are printed with each trace" SHALL stay, and the line in Requirement 1 SHALL be the place it refers to.
