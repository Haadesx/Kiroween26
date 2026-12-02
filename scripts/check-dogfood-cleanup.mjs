#!/usr/bin/env node
/* global setTimeout */
// Cleanup checks for the dogfood's throwaway scoped site:
//   1. SIGTERM after the scoped preview is up: exit 143 and no .dogfood-site-*.
//   2. A directory at the trace output path (EISDIR): fail before allocating the
//      copy, leave no .dogfood-site-*, and print the clear trace-clearing error.
// Run with: node scripts/check-dogfood-cleanup.mjs
import { spawn } from 'node:child_process';
import { mkdirSync, readdirSync, rmSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import process from 'node:process';

const ROOT = resolve(import.meta.dirname, '..');
const WEB = resolve(ROOT, 'apps/web');
const DOGFOOD = resolve(ROOT, 'scripts/dogfood.mjs');
const OUT = resolve(ROOT, 'traces/dogfood/tabquest-ui.trace.json');

const scopeDirs = () => readdirSync(WEB).filter((name) => name.startsWith('.dogfood-site-'));

function spawnDogfood(detached) {
  const child = spawn(process.execPath, [DOGFOOD], {
    cwd: ROOT,
    stdio: ['ignore', 'pipe', 'pipe'],
    detached,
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
  const { child, state } = spawnDogfood(process.platform !== 'win32');
  let ok = true;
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
      ok = false;
    }
    if (after.length !== 0) {
      console.error(`signal check: scoped dir left behind: ${after.join(', ')}`);
      ok = false;
    }
    return ok;
  } finally {
    killGroup(child, 'SIGKILL');
  }
}

async function eisdirCase() {
  mkdirSync(dirname(OUT), { recursive: true });
  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(OUT, { recursive: true });
  try {
    const { child, state } = spawnDogfood(false);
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
  } finally {
    rmSync(OUT, { recursive: true, force: true });
  }
}

const signalOk = await signalCase();
const eisdirOk = await eisdirCase();
if (!signalOk || !eisdirOk) process.exit(1);
console.log('cleanup check: PASS');
