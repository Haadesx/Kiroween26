# Design Document

## Overview
A 40-line Node script with a pure `parseArgs` and a thin `main`, plus a test that scans every package.json.

## `parseArgs(argv)`
Returns `{ env: Record<string,string>, command: string, args: string[] }` or throws an `Error` whose message
names the bad argument. Everything before the first `--` is an assignment, everything after is the command.

## `main(argv)`
Spawns with `spawnSync(command, args, { stdio: 'inherit', env: {...process.env, ...env}, shell: process.platform === 'win32' })`.
`shell` is needed on Windows because `pnpm` is `pnpm.cmd`. Returns the child's status; a spawn error returns 1.

## Properties (scripts/__tests__/portable-scripts.test.mjs)
### Property 1: round trip
For any list of valid names and values (values may contain `=`, spaces and non-ASCII), `parseArgs` of the rendered argv returns exactly those pairs and the command. Validates 2.1.
### Property 2: malformed input never runs anything
For any argv with a bad assignment, no `--`, or no command, `parseArgs` throws and the message contains the offending argument. Validates 2.3.
### Property 3: exit status and environment reach the child
Spawning the script with a probe file: the child sees the variable and `with-env` exits with the child's status (0, 7). Validates 2.1, 2.2.
### Property 4: no POSIX env prefix in any tracked package.json
`git ls-files '*package.json'`; each script is matched against `/(^|&&|;|\|)\s*[A-Za-z_][A-Za-z0-9_]*=\S/`. Validates 1.1.
### Property 5: test:e2e is wired
Root `test:e2e` starts with `node scripts/with-env.mjs CI=1 --`. Validates 1.2.

## Mutation plan
Make `parseArgs` split at the last `=`; drop the exit-status return; put `CI=1` back in package.json; let a bad name through. Each must fail a property.
