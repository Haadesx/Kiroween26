#!/usr/bin/env node
// Explore one task file with a real browser and write its trace.
//
//   node scripts/explore-task.mjs tasks/cursed-checkout.task.json \
//     [--base-url http://localhost:4173/] [--out traces/golden/cursed-checkout.trace.json]
//
// The task's repo-relative startUrl is joined under --base-url (query preserved), so the same task
// file works against a local preview, CI, or a deployed prefix. Exit 0 when the trace was produced
// and conclusive: trap/blocked findings are data, not a failure. Exit 3 when the CLI reports a
// truncated (inconclusive) run, so a golden recording cannot silently publish a partial trace.
// Exit 2 on a usage error or a crashed run.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const bin = resolve(root, 'packages/cli/dist/bin.js');
const DEFAULT_BASE_URL = 'http://localhost:4173/';

function usage(message) {
  const text = `${message}\n\nusage: node scripts/explore-task.mjs <task.json> [--base-url <url>] [--out <trace.json>] [--headed]`;
  process.stderr.write(`${text}\n`);
  process.exit(2);
}

const argv = process.argv.slice(2);
const positionals = [];
let baseUrl;
let out;
let headed = false;

for (let index = 0; index < argv.length; index += 1) {
  const arg = argv[index];
  if (arg === '-h' || arg === '--help') {
    process.stdout.write(
      'usage: node scripts/explore-task.mjs <task.json> [--base-url <url>] [--out <trace.json>] [--headed]\n',
    );
    process.exit(0);
  }
  if (arg === '--headed') {
    headed = true;
    continue;
  }
  if (arg === '--base-url' || arg === '--base' || arg === '--out') {
    const value = argv[index + 1];
    if (value === undefined) usage(`${arg} needs a value`);
    if (arg === '--out') out = value;
    else baseUrl = value;
    index += 1;
    continue;
  }
  if (arg.startsWith('--base-url=') || arg.startsWith('--base=')) {
    baseUrl = arg.slice(arg.indexOf('=') + 1);
    continue;
  }
  if (arg.startsWith('--out=')) {
    out = arg.slice('--out='.length);
    continue;
  }
  if (arg.startsWith('-')) usage(`unknown option ${arg}`);
  positionals.push(arg);
}

if (positionals.length !== 1) usage('exactly one task file is required');
if (!existsSync(bin)) {
  process.stderr.write(
    `explore-task: ${bin} is missing — build the workspace first: pnpm --filter @tabquest/cli build\n`,
  );
  process.exit(2);
}

const cliArgs = [bin, 'explore', positionals[0], '--base', baseUrl ?? DEFAULT_BASE_URL];
if (out !== undefined) cliArgs.push('--out', out);
if (headed) cliArgs.push('--headed');

const child = spawn(process.execPath, cliArgs, { cwd: root, stdio: 'inherit' });
child.on('error', (error) => {
  process.stderr.write(`explore-task: ${error.message}\n`);
  process.exit(2);
});
child.on('exit', (code, signal) => {
  if (signal !== null) {
    process.stderr.write(`explore-task: explorer stopped by ${signal}\n`);
    process.exit(2);
  }
  // 0 = no blocking findings, 1 = trap/blocked findings (data), 3 = truncated without a verdict.
  process.exit(code === 0 || code === 1 ? 0 : code === 3 ? 3 : 2);
});
