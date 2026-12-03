# Design: line endings (G-62, #48)

## Approach

There were two options in #48:

| Option | For | Against |
|---|---|---|
| `.gitattributes` with `* text=auto eol=lf` | fixes every byte-sensitive check at once: the contract hash, the brief fence, golden-trace comparisons, the encoding check's line numbers; it is the standard git mechanism | root config, which is Hades's lane |
| strip `\r` before hashing in `check-contracts.mjs` | one script | every other byte comparison stays broken on Windows, and the frozen-contract check would accept a CRLF `types.ts` |

This PR takes the first option. The attributes file is one droppable commit.

```gitattributes
* text=auto eol=lf
*.[pP][nN][gG] binary
...
```

`text=auto` leaves files that git detects as binary alone. `eol=lf` overrides `core.autocrlf` and
`core.eol` on checkout. The explicit `binary` lines do not depend on that detection. They use
bracket classes because attribute patterns are case-sensitive on a case-sensitive filesystem, and
`logo.PNG` must not be converted either. Fonts and other images are listed even though none is
tracked today, so a later asset is safe.

## Correctness properties

1. **Property 1 (CRLF clone passes the contract check).** For the working-tree `.gitattributes`, a
   CRLF clone of a repository that holds it, `packages/core/src/types.ts`, `.orchestra/contracts.sha`,
   `docs/KIRO_BRIEF.md` and `scripts/check-contracts.mjs` has no CR in `types.ts`, and
   `check-contracts.mjs` exits 0. _Validates: 1.2, 1.3_
2. **Property 2 (text paths resolve to LF).** For any generated relative path (1-4 segments of
   `[a-z0-9_-]`, an extension drawn from the text extensions in the repository or a random one),
   `git check-attr text eol` gives `text: auto` and `eol: lf`. _Validates: 1.1_
3. **Property 3 (binary paths are binary in any letter case).** For any generated path whose
   extension is a Binary-file extension in a random letter case, `git check-attr` gives `binary: set`
   and `text: unset`. _Validates: 1.4_
4. **Property 4 (index is normalised).** Every line of `git ls-files --eol` has index state `i/lf`,
   `i/none` or `i/-text`. _Validates: 2.1_

Properties 2 and 3 send all generated paths to one `git check-attr --stdin -z` call, so 200 runs cost
one process. The test runs `check-attr` in a temporary repository that holds a copy of the
working-tree `.gitattributes`, so it tests the file on disk and not the committed one.

## Not covered

- A clone with `core.eol=crlf` and `core.autocrlf=false`: `eol=lf` overrides it as well, but it is
  not tested separately.
- Files that already have CRLF in someone's existing working copy. They become LF the next time git
  checks them out. #48's workaround, `git rm -rq --cached . && git reset --hard`, is only for
  existing clones.
