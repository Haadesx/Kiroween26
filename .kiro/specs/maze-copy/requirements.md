# Requirements Document

## Introduction

The Kiro `a11y-reviewer` agent flagged two copy problems in the maze (#122, items 1 and 3). Both are still on
`dev` (a75a23c).

1. The maze viewport's `aria-label` always ends "Scroll inside this region to see every room." The maze is
   collapsed by default (`Maze.tsx`, `shown`): unvisited Tab loops and rooms are not drawn until the visitor presses
   **Show full graph**. Scrolling cannot reveal them, so a screen-reader user is told something false.
2. The `blocked` tombstone is engraved "GOAL / NO EXIT". "No keyboard exit" is the trap's wording; `blocked` means the
   goal was never reached with the tested keys. The badge beside the stone already says "Goal unreachable".

Product steering: a finding is evidence, and every visual state has a truthful text twin. GOAL item G-70.
Scope: `apps/web/src/maze/Maze.tsx`, its tests, this spec. Out of scope: layout, colours, the ghost-tile item (#122
item 2, already covered by text from G-35).

## Glossary

- **Drawn node**: a trace node rendered as a `maze-tile` in the current view.
- **Hidden node**: a trace node that is not a drawn node while the map is collapsed.
- **Revealed node**: a hidden node that is a drawn node once **Show full graph** is pressed.
- **Folded node**: a trace node that is not a drawn node even in the full graph (the per-room cap,
  `MAX_VARIANTS_PER_ROOM`, folds the rest of a room into a "+N more Tab loops" badge). Its title is still in the DOM as
  `maze-folded-node`.

## Requirements

### Requirement 1: The viewport label tells the truth about what is drawn

**User Story:** As a screen-reader user, I want the map's label to say when part of the graph is hidden behind a button, so that I do not scroll looking for rooms that are not there.

#### Acceptance Criteria

1. WHILE the map is collapsed AND at least one node is hidden, THE viewport label SHALL give the number of hidden focus positions, SHALL name the **Show full graph** button, and SHALL NOT say "every room".
2. WHILE the map is collapsed, THE viewport label SHALL NOT promise that **Show full graph** draws a focus position it only folds into a summary. IF some hidden nodes are revealed and some are folded, THE label SHALL give both counts (R drawn by the button, F staying folded). IF every hidden node is folded, THE label SHALL say the button does not draw them.
3. WHILE the map is collapsed AND no node is hidden, OR WHILE the full graph is shown, THE label SHALL keep "Scroll inside this region to see every room."
4. THE label SHALL keep its first clause, "Maze map, N of M rooms", with N the rooms drawn and M the rooms in the layout.

### Requirement 2: Blocked never borrows the trap's wording

**User Story:** As a judge, I want "no exit" to mean only a trap, so that a blocked goal is not read as a keyboard trap.

#### Acceptance Criteria

1. THE blocked tombstone SHALL read "GOAL" / "UNREACHED".
2. FOR any trace, THE maze SHALL show the words "NO EXIT" or "NO KEYBOARD EXIT" (any case) only if the trace has a `trap` finding.
