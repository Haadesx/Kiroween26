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
  // A Map, then Object.fromEntries: a plain `env[key] = v` would drop `__proto__=x` (it sets the prototype).
  const pairs = new Map();
  for (const arg of argv.slice(0, sep)) {
    const eq = arg.indexOf('=');
    const key = eq < 0 ? '' : arg.slice(0, eq);
    if (!NAME.test(key)) throw new Error(`with-env: "${arg}" is not NAME=value (NAME is letters, digits, underscore; no leading digit)`);
    pairs.set(key, arg.slice(eq + 1));
  }
  const env = Object.fromEntries(pairs);
  const [command, ...args] = argv.slice(sep + 1);
  if (!command) throw new Error('with-env: no command after "--"');
  return { env, command, args };
}

// cmd.exe quoting for the one fallback that needs a shell. Doubling " is how cmd reads a literal quote
// inside quotes; % is doubled so the shell does not expand a variable out of an argument.
export function quoteForCmd(arg) {
  return `"${arg.replaceAll('"', '""').replaceAll('%', '%%')}"`;
}

// Decide how to start the command without a shell wherever possible. A shell joins argv with spaces and
// no escaping (Node DEP0190), so `two words` would become two arguments. On Windows only `pnpm` needs
// help (it is pnpm.cmd, which Node 22 refuses to start without a shell): pnpm puts its own script in
// npm_execpath, so run that with node. Without it, fall back to one quoted command line for cmd.exe.
export function resolveLaunch(command, args, { platform = process.platform, env = process.env, execPath = process.execPath } = {}) {
  if (platform !== 'win32' || command !== 'pnpm') return { file: command, args, shell: false };
  const script = env.npm_execpath ?? '';
  if (/pnpm[^\\/]*\.(c|m)?js$/i.test(script)) return { file: execPath, args: [script, ...args], shell: false };
  return { file: ['pnpm.cmd', ...args].map(quoteForCmd).join(' '), args: [], shell: true };
}

export function main(argv, opts = {}) {
  let parsed;
  try {
    parsed = parseArgs(argv);
  } catch (err) {
    process.stderr.write(`${err.message}\n`);
    return 2;
  }
  const launch = resolveLaunch(parsed.command, parsed.args, opts);
  const r = spawnSync(launch.file, launch.args, {
    stdio: 'inherit',
    env: { ...process.env, ...parsed.env },
    shell: launch.shell,
  });
  if (r.error) {
    process.stderr.write(`with-env: cannot run "${parsed.command}": ${r.error.message}\n`);
    return 1;
  }
  return r.status ?? 1;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) process.exit(main(process.argv.slice(2)));
