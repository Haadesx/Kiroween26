# Requirements Document

## Introduction

Three documents drifted from the repository on 2026-12-02. Since the Claude-to-Kiro handoff, `kgit`
makes bookkeeping commits with `Built-With: kgit-script`, but `AGENTS.md`, `CONTRIBUTING.md` and
`docs/PROVENANCE.md` list the allowed `Built-With` values without it. Separately, `.kiro/steering/product.md`
and `tech.md` still call the #108 trap rule "Proposed, pending, not shipped" and tell agents not to code
against it, although #108 merged (71cc5a9) and `classify` implements it. An agent that obeys the steering
would reject correct code. GOAL item G-66.

Scope: the three provenance documents, the two steering files, this spec and
`scripts/__tests__/docs-truth.test.mjs`. Out of scope: `check-provenance.mjs` (it does not enforce a
vocabulary), `types.ts`, and the Decision text in `GOAL.md`.

## Glossary

- **Vocabulary list**: the set of `Built-With` values a document names as allowed.
- **Decision**: the GOAL.md entry "Trap definition (supersedes the earlier 2026-12-02 trap Decision)", merged with #108.

## Requirements

### Requirement 1: One Built-With vocabulary

**User Story:** As an agent writing a commit, I want every document to list the same `Built-With` values, so that I do not have to guess which one is allowed.

#### Acceptance Criteria

1. THE vocabulary lists in `AGENTS.md`, `CONTRIBUTING.md` and `docs/PROVENANCE.md` SHALL contain the same set of values.
2. THE set SHALL include `kgit-script`.
3. THE documents SHALL say that `kgit-script` marks bookkeeping commits made by `tools/kgit.mjs` (log rows and claims) and is never a Kiro surface.
4. IF a document adds or drops a value that another one lacks, THEN the test SHALL fail and name the file and the value, including a value the test does not know in advance.

### Requirement 2: Steering states the rule that ships

**User Story:** As an agent reading steering, I want the trap rule described as shipped, so that I code and test against what `classify` does.

#### Acceptance Criteria

1. `product.md` and `tech.md` SHALL describe the #108 Decision as shipped and SHALL NOT contain the words "Proposed" or "pending" next to a reference to #108.
2. THE steering SHALL state that a ring is a trap in an untruncated audit when no tested-key path reaches the goal or an observed page-level Tab boundary.
3. THE steering SHALL state that a modal exit counts only if it reaches page-level focus or the goal without re-entering the ring, and that a blur to body or a state change is not an exit by itself. THE test SHALL fail if either file says or implies the opposite.
4. THE steering SHALL keep: a truncated run is inconclusive, and a focus position with no tested Tab edges is unexplored, not evidence of "no exit".
5. THE steering SHALL NOT retain the superseded rule (no trap when "it is not the page's top-level ring" as a standalone exemption).
