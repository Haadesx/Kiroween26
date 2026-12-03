# Design Document

## Overview

Two documentation fixes guarded by one script test. No runtime code changes.

## Source of truth

- Vocabulary: the values `kgit` and the commit history really use: `claude`, `deepseek`, `codex`,
  `kiro-spec`, `kiro-pbt`, `kiro-hook`, `kiro-mcp`, `kiro-cli`, `kgit-script`.
- Trap rule: GOAL.md Decision merged with #108, and `packages/core/src/classify.ts`
  (`pageBoundaries`, `canRecover`, `recoversOutside`).

## Test design (`scripts/__tests__/docs-truth.test.mjs`, Vitest, node environment)

`vocabulary(text)` reads the vocabulary field of a document and returns every value in it, whether or not the
test knows the value. Each document has one line shape (a `Built-With:` trailer example, a `` `Built-With:` — one of `...` ``
list item, a `` `Built-With` `` table row), anchored at line start so prose that mentions `Built-With:` is not
mistaken for the list. A value the test has never heard of (for example `human`) is therefore still extracted
and compared. `vocabularyProblems(docs)` names each file and value one document adds or drops.

### Property 1: vocabulary agreement
For the three documents, the extracted sets are equal and contain `kgit-script`. Validates 1.1, 1.2, 1.4.
In-memory mutants (an unknown value `human` added to each document in turn, `kgit-script` dropped) must each be
reported with the file and the value.

### Property 2: kgit-script is explained
Each document contains `kgit-script` within a sentence that also contains `bookkeeping`. Validates 1.3.

### Property 3: steering is not stale
`product.md` and `tech.md` do not match `/(proposed|pending)[^.\n]{0,80}#108|#108[^.\n]{0,80}(proposed|pending)/is`
and do not contain `Do not code or test against this rule`. Validates 2.1.

### Property 4: steering carries the shipped rule
Both files mention `page-level`, `recover` or `recovery`, `without re-entering` or `does not return to the ring`,
and `inconclusive`; `tech.md` also contains `unexplored`. Validates 2.2 to 2.5.
`blurProblems(text)` pins the negative rule: every sentence about a blur to body must say focus stays
`confined`, and must not call the blur an exit unless it negates it (`neither`, `not`, `never`).

### Property 5: the blur rule cannot be reversed
In both steering files, replacing the blur sentence with "A blur to body counts as an exit by itself", with a
variant that keeps "confined" but adds the exit claim, or deleting the sentence, fails `blurProblems`. Validates 2.3.

### Mutation plan
Review by hades-codex (ec85b5d) found two mutants the first test version let through: `| human` appended to
one vocabulary list (Property 1) and a reversed blur sentence in product.md (Property 4). Both are now killed
(Property 1 mutants, Property 5). The original three:
Remove `kgit-script` from one list (P1 fails); put "pending #108" back (P3 fails); delete the recovery
sentence (P4 fails). Each mutant must fail the test, then be restored.

## Error handling
Each assertion message names the file and the offending or missing value.
