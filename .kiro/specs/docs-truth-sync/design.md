# Design Document

## Overview

Two documentation fixes guarded by one script test. No runtime code changes.

## Source of truth

- Vocabulary: the values `kgit` and the commit history really use: `claude`, `deepseek`, `codex`,
  `kiro-spec`, `kiro-pbt`, `kiro-hook`, `kiro-mcp`, `kiro-cli`, `kgit-script`.
- Trap rule: GOAL.md Decision merged with #108, and `packages/core/src/classify.ts`
  (`pageBoundaries`, `canRecover`, `recoversOutside`).

## Test design (`scripts/__tests__/docs-truth.test.mjs`, Vitest, node environment)

`vocabulary(text)` extracts every token matching `claude|deepseek|codex|kiro-[a-z]+|kgit-script` from the
vocabulary line of a document (the line that contains `Built-With` and `|`, or the PROVENANCE table row).

### Property 1: vocabulary agreement
For the three documents, the extracted sets are equal and contain `kgit-script`. Validates 1.1, 1.2, 1.4.

### Property 2: kgit-script is explained
Each document contains `kgit-script` within a sentence that also contains `bookkeeping`. Validates 1.3.

### Property 3: steering is not stale
`product.md` and `tech.md` do not match `/(proposed|pending)[^.\n]{0,80}#108|#108[^.\n]{0,80}(proposed|pending)/is`
and do not contain `Do not code or test against this rule`. Validates 2.1.

### Property 4: steering carries the shipped rule
Both files mention `page-level`, `recover` or `recovery`, `without re-entering` or `does not return to the ring`,
and `inconclusive`; `tech.md` also contains `unexplored`. Validates 2.2 to 2.5.

### Mutation plan
Remove `kgit-script` from one list (P1 fails); put "pending #108" back (P3 fails); delete the recovery
sentence (P4 fails). Each mutant must fail the test, then be restored.

## Error handling
Each assertion message names the file and the offending or missing value.
