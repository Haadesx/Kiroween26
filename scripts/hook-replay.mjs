#!/usr/bin/env node
// Run by .kiro/hooks/fixture-replay.json through `pnpm -s hook:fixture-replay` on every fixture save.
// Kiro records that a command hook ran but not what it printed or how it exited, so this wrapper
// appends both to .hook-runs/fixture-replay.log (git-ignored; copied into docs/kiro-evidence/ when a
// run is evidence, as for G-32) and exits with the replay's own code, so the hook still passes or
// fails exactly as `tabquest replay traces/golden --diff-only` does.
import { spawnSync } from 'node:child_process';
import { appendFileSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import process from 'node:process';

const ROOT = resolve(import.meta.dirname, '..');
const LOG_DIR = join(ROOT, '.hook-runs');
const started = new Date().toISOString();
const run = spawnSync(process.execPath, ['packages/cli/dist/bin.js', 'replay', 'traces/golden', '--diff-only'], {
  cwd: ROOT,
  encoding: 'utf8',
});
const code = run.status ?? 1;
const output = `${run.stdout ?? ''}${run.stderr ?? ''}`;
process.stdout.write(output);
// A logging failure must never change the hook's verdict: report it and keep replay's exit code.
try {
  mkdirSync(LOG_DIR, { recursive: true });
  appendFileSync(
    join(LOG_DIR, 'fixture-replay.log'),
    `=== ${started} → ${new Date().toISOString()} · exit ${code} ===\n${output}\n`,
  );
} catch (error) {
  process.stderr.write(`hook-replay: could not write ${LOG_DIR}/fixture-replay.log: ${error.message}\n`);
}
process.exit(code);
