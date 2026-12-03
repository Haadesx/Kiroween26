# Design Document

## Overview
A 40-line Node script with a pure `parseArgs` and a thin `main`, plus a test that scans every package.json.

## `parseArgs(argv)`
Returns `{ env: Record<string,string>, command: string, args: string[] }` or throws an `Error` whose message
names the bad argument. Everything before the first `--` is an assignment, everything after is the command.

## `main(argv)`
Spawns with `spawnSync(file, args, { stdio: 'inherit', env: {...process.env, ...env}, shell })` where `{ file, args, shell }`
comes from `resolveLaunch`. Returns the child's status; a spawn error returns 1.

## `resolveLaunch(command, args, { platform, env, execPath })`
A shell joins argv with spaces and no escaping (Node DEP0190), so `two words` would split. So `shell` is false for
everything except one case: `pnpm` on `win32` is `pnpm.cmd`, which Node 22 will not start without a shell.
There it runs `node <npm_execpath> args` when `npm_execpath` is pnpm's script (pnpm sets it for every script it runs);
otherwise it builds one command line, `"pnpm.cmd" "arg" ...`, with `quoteForCmd` (`"` doubled, `%` doubled).
`platform`, `env` and `execPath` are parameters so the Windows path runs in a test on any OS.
`parseArgs` collects pairs in a `Map` and builds `env` with `Object.fromEntries`, because `env['__proto__'] = v` sets the prototype and loses the variable.

## Properties (scripts/__tests__/portable-scripts.test.mjs)
### Property 1: round trip
For any list of valid names and values (values may contain `=`, spaces and non-ASCII), `parseArgs` of the rendered argv returns exactly those pairs and the command. Validates 2.1.
### Property 6: names special on a plain object stay variables
`__proto__`, `constructor`, `toString`, `hasOwnProperty` each come back as an own property of `env`, and a spawned child lists `__proto__` in its environment. Validates 2.1.
### Property 7: no shell, arguments intact
`resolveLaunch` for `node` on any platform returns the argv unchanged with `shell: false`. For `pnpm` with `platform: 'win32'` and a fake `pnpm.cjs` as `npm_execpath`, spawning the result delivers `two words`, `say "hi"`, `100%`, an empty string and `--` unchanged. Without pnpm's script the fallback is one fully quoted `pnpm.cmd` line. Validates 2.4.
### Property 2: malformed input never runs anything
For any argv with a bad assignment, no `--`, or no command, `parseArgs` throws and the message contains the offending argument. Validates 2.3.
### Property 3: exit status and environment reach the child
Spawning the script with a probe file: the child sees the variable and `with-env` exits with the child's status (0, 7). Validates 2.1, 2.2.
### Property 4: no POSIX env prefix in any tracked package.json
`git ls-files '*package.json'`; each script is matched against `/(^|&&|;|\|)\s*[A-Za-z_][A-Za-z0-9_]*=/`, so an empty value (`CI= pnpm x`) is caught. A fixture list of positive and negative commands pins the guard itself. Validates 1.1.
### Property 5: test:e2e is wired
Root `test:e2e` starts with `node scripts/with-env.mjs CI=1 --`. Validates 1.2.

## Mutation plan
Make `parseArgs` split at the last `=`; drop the exit-status return; put `CI=1` back in package.json; let a bad name through; assign onto a plain object; start with `shell: true` on Windows; require `\S` after `=` in the guard. Each must fail a property.
