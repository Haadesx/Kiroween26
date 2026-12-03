# Requirements Document

## Introduction

`pnpm test:e2e`, and therefore `pnpm verify`, fails on Windows. The root `package.json` runs
`CI=1 pnpm -r --if-present test:e2e`, and cmd.exe answers `'CI' is not recognized as an internal or
external command`. This was found by a fresh Windows clone of `dev` (e02dd8e): `pnpm verify:p0` exits 0,
`pnpm test:e2e` exits 1, and with `$env:CI='1'` set by hand the same e2e suites pass (fixtures, web 45 tests).
A judge on Windows would hit this on the README's "Full gate: `pnpm verify`". Issue #158, GOAL item G-67.

`CI` must stay set for the e2e run: both Playwright configs read it for `forbidOnly` and
`reuseExistingServer: !process.env.CI`.

Scope: `scripts/with-env.mjs`, `scripts/__tests__/portable-scripts.test.mjs`, this spec, and the root
`package.json` `test:e2e` line. The `package.json` change goes in its own commit so `hades-claude-orch`
can drop it. Out of scope: other scripts (none use an env prefix today), adding a dependency such as cross-env.

## Glossary

- **POSIX env prefix**: `NAME=value` at the start of a script or after `&&`, `;` or `|`, which only POSIX shells run.
- **with-env**: `scripts/with-env.mjs NAME=value ... -- command args...`.

## Requirements

### Requirement 1: No POSIX env prefix in any package.json script

**User Story:** As a contributor on Windows, I want every pnpm script to run in cmd.exe and in sh, so that `pnpm verify` works on a fresh clone.

#### Acceptance Criteria

1. THE test SHALL read every tracked `package.json` and fail for each script that contains a POSIX env prefix, naming the file, the script and the prefix. An empty value (`CI= cmd`) is a prefix too, because cmd.exe rejects it the same way.
2. THE root `test:e2e` script SHALL run through `with-env` and set `CI=1`.

### Requirement 2: with-env runs a command with extra variables

**User Story:** As a script author, I want one small tool that sets variables and runs a command on every OS, so that I do not add a dependency.

#### Acceptance Criteria

1. WHEN invoked as `with-env A=1 B=x=y -- cmd args`, THE tool SHALL run `cmd args` with `A=1` and `B=x=y` added to the environment (the value is everything after the first `=`). A name that is special on a plain object (`__proto__`, `constructor`) SHALL still be set as a variable, in the parsed result and in the child's environment.
2. THE tool SHALL exit with the command's exit status, and with 1 and a message on stderr if the command cannot start.
3. IF an assignment is malformed (no `=`, or a name that is not `[A-Za-z_][A-Za-z0-9_]*`), or `--` or the command is missing, THEN THE tool SHALL exit 2 with a message that names the argument, and SHALL NOT run anything.
4. THE tool SHALL start the command without a shell, ever, so every argument reaches it unchanged, spaces, quotes, `%` and a trailing backslash (`C:\Temp\Patrol Files\`) included. `pnpm` on Windows is a `.cmd` shim Node cannot start without a shell, so THE tool SHALL run pnpm's own script (`npm_execpath`) with `node`. IF that script is unavailable (with-env was not started by a pnpm script), THEN THE tool SHALL exit 1 with a message that says to run it through `pnpm run <script>`, and SHALL NOT start anything.
5. THE tool SHALL write nothing to stdout itself.
