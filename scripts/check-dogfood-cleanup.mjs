#!/usr/bin/env node
/* global setTimeout */
// Cleanup checks for the dogfood's throwaway scoped site. Both runs point
// TABQUEST_DOGFOOD_OUT at a temp path, so the real traces/dogfood output is never
// read, written, or removed by this checker.
//   1. SIGTERM after the scoped preview is up: exit 143 and no .dogfood-site-*.
//   2. A directory at the trace output path (EISDIR): fail before allocating the
//      copy, leave no .dogfood-site-*, and print the clear trace-clearing error.
// Run with: node scripts/check-dogfood-cleanup.mjs
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import process from 'node:process';

const ROOT = resolve(import.meta.dirname, '..');
const WEB = resolve(ROOT, 'apps/web');
const DOGFOOD = resolve(ROOT, 'scripts/dogfood.mjs');
const CHECK_ROOT = mkdtempSync(join(tmpdir(), 'tq-dogfood-check-'));
const SIGNAL_OUT = join(CHECK_ROOT, 'signal.trace.json');
const EISDIR_OUT = join(CHECK_ROOT, 'eisdir.trace.json');

const scopeDirs = () => readdirSync(WEB).filter((name) => name.startsWith('.dogfood-site-'));

function spawnDogfood(detached, outPath) {
  const child = spawn(process.execPath, [DOGFOOD], {
    cwd: ROOT,
    stdio: ['ignore', 'pipe', 'pipe'],
    detached,
    env: { ...process.env, TABQUEST_DOGFOOD_OUT: outPath },
  });
  const state = { output: '' };
  child.stdout.on('data', (chunk) => {
    state.output += chunk;
    process.stdout.write(chunk);
  });
  child.stderr.on('data', (chunk) => {
    state.output += chunk;
    process.stderr.write(chunk);
  });
  return { child, state };
}

const waitFor = async (predicate, ms) => {
  const deadline = Date.now() + ms;
  while (Date.now() < deadline) {
    if (predicate()) return true;
    await new Promise((resolvePromise) => setTimeout(resolvePromise, 200));
  }
  return false;
};

const killGroup = (child, signal) => {
  if (child.exitCode !== null) return;
  if (process.platform === 'win32') child.kill(signal);
  else {
    try {
      process.kill(-child.pid, signal);
    } catch {
      child.kill(signal);
    }
  }
};

async function signalCase() {
  const { child, state } = spawnDogfood(process.platform !== 'win32', SIGNAL_OUT);
  try {
    const ready = await waitFor(() => state.output.includes('is serving the scoped dogfood copy'), 180_000);
    if (!ready) {
      console.error('signal check: dogfood never reached the scoped preview');
      return false;
    }
    if (scopeDirs().length === 0) {
      console.error('signal check: no .dogfood-site-* while the preview was up');
      return false;
    }
    const exited = new Promise((resolveExit) => {
      child.on('close', (code, signal) => resolveExit({ code, signal }));
    });
    killGroup(child, 'SIGTERM');
    const result = await exited;
    const after = scopeDirs();
    console.log(`signal check: exit=${result.code ?? result.signal} scope-dirs-after=${after.length}`);
    if (result.code !== 143) {
      console.error(`signal check: expected exit 143, got ${result.code ?? result.signal}`);
      return false;
    }
    if (after.length !== 0) {
      console.error(`signal check: scoped dir left behind: ${after.join(', ')}`);
      return false;
    }
    return true;
  } finally {
    killGroup(child, 'SIGKILL');
  }
}

async function eisdirCase() {
  mkdirSync(EISDIR_OUT, { recursive: true });
  const { child, state } = spawnDogfood(false, EISDIR_OUT);
  const code = await new Promise((resolveExit) => {
    child.on('close', (exitCode, signal) => resolveExit(exitCode ?? signal));
  });
  const after = scopeDirs();
  console.log(`eisdir check: exit=${code} scope-dirs-after=${after.length}`);
  if (code === 0 || code === 'SIGTERM') {
    console.error('eisdir check: expected a non-zero failure');
    return false;
  }
  if (!state.output.includes('could not clear the previous trace')) {
    console.error('eisdir check: missing the clear trace-clearing error');
    return false;
  }
  if (after.length !== 0) {
    console.error(`eisdir check: scoped dir left behind: ${after.join(', ')}`);
    return false;
  }
  return true;
}

let signalOk = false;
let eisdirOk = false;
try {
  signalOk = await signalCase();
  eisdirOk = await eisdirCase();
} finally {
  // Only the checker's own temp fixture is removed; the real trace path was never used.
  rmSync(CHECK_ROOT, { recursive: true, force: true });
}

if (!signalOk || !eisdirOk) process.exit(1);
console.log('cleanup check: PASS');
