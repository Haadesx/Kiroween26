#!/usr/bin/env node
// Run a command with extra environment variables, on Windows and POSIX alike:
//   node scripts/with-env.mjs CI=1 FOO=a=b -- pnpm -r test:e2e
// Replaces the POSIX-only `CI=1 pnpm ...` prefix, which cmd.exe cannot run (G-67, #158).
// Spec: .kiro/specs/portable-scripts/
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;

export function parseArgs(argv) {
  const sep = argv.indexOf('--');
  if (sep < 0) throw new Error(`with-env: missing "--" before the command (got: ${argv.join(' ') || 'nothing'})`);
  const env = {};
  for (const arg of argv.slice(0, sep)) {
    const eq = arg.indexOf('=');
    const key = eq < 0 ? '' : arg.slice(0, eq);
    if (!NAME.test(key)) throw new Error(`with-env: "${arg}" is not NAME=value (NAME is letters, digits, underscore; no leading digit)`);
    env[key] = arg.slice(eq + 1);
  }
  const [command, ...args] = argv.slice(sep + 1);
  if (!command) throw new Error('with-env: no command after "--"');
  return { env, command, args };
}

export function main(argv) {
  let parsed;
  try {
    parsed = parseArgs(argv);
  } catch (err) {
    process.stderr.write(`${err.message}\n`);
    return 2;
  }
  // pnpm is pnpm.cmd on Windows, which only a shell can start.
  const r = spawnSync(parsed.command, parsed.args, {
    stdio: 'inherit',
    env: { ...process.env, ...parsed.env },
    shell: process.platform === 'win32',
  });
  if (r.error) {
    process.stderr.write(`with-env: cannot run "${parsed.command}": ${r.error.message}\n`);
    return 1;
  }
  return r.status ?? 1;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) process.exit(main(process.argv.slice(2)));
