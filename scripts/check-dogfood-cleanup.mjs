#!/usr/bin/env node
/* global setTimeout */
// Signal-exit check for the dogfood's throwaway scoped site: after the scoped
// preview is up, send SIGTERM to the dogfood process group and assert that
// apps/web/.dogfood-site-* is gone and the wrapper exited 143. Run with:
//   node scripts/check-dogfood-cleanup.mjs
import { spawn } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import process from 'node:process';

const ROOT = resolve(import.meta.dirname, '..');
const WEB = resolve(ROOT, 'apps/web');
const DOGFOOD = resolve(ROOT, 'scripts/dogfood.mjs');

const scopeDirs = () =>
  readdirSync(WEB).filter((name) => name.startsWith('.dogfood-site-'));

const child = spawn(process.execPath, [DOGFOOD], {
  cwd: ROOT,
  stdio: ['ignore', 'pipe', 'pipe'],
  // Own group so the SIGTERM reaches the wrapper and its CLI child.
  detached: process.platform !== 'win32',
});
let output = '';
child.stdout.on('data', (chunk) => {
  output += chunk;
  process.stdout.write(chunk);
});
child.stderr.on('data', (chunk) => {
  output += chunk;
  process.stderr.write(chunk);
});

const deadline = Date.now() + 180_000;
const waitFor = async (predicate) => {
  while (Date.now() < deadline) {
    if (predicate()) return true;
    await new Promise((resolvePromise) => setTimeout(resolvePromise, 200));
  }
  return false;
};

let failed = false;
try {
  const ready = await waitFor(() => output.includes('is serving the scoped dogfood copy'));
  if (!ready) {
    console.error('cleanup check: dogfood never reached the scoped preview');
    failed = true;
  } else {
    const before = scopeDirs();
    if (before.length === 0) {
      console.error('cleanup check: no .dogfood-site-* directory while the preview was up');
      failed = true;
    } else {
      const exited = new Promise((resolveExit) => {
        child.on('close', (code, signal) => resolveExit({ code, signal }));
      });
      if (process.platform === 'win32') child.kill('SIGTERM');
      else process.kill(-child.pid, 'SIGTERM');
      const result = await exited;
      const after = scopeDirs();
      console.log(`cleanup check: exit=${result.code ?? result.signal} scope-dirs-after=${after.length}`);
      if (result.code !== 143) {
        console.error(`cleanup check: expected exit 143, got ${result.code ?? result.signal}`);
        failed = true;
      }
      if (after.length !== 0) {
        console.error(`cleanup check: scoped dir left behind: ${after.join(', ')}`);
        failed = true;
      }
    }
  }
} finally {
  if (child.exitCode === null) {
    if (process.platform === 'win32') child.kill('SIGKILL');
    else {
      try {
        process.kill(-child.pid, 'SIGKILL');
      } catch {
        child.kill('SIGKILL');
      }
    }
  }
}

if (failed) process.exit(1);
console.log('cleanup check: PASS');
