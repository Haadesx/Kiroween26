#!/usr/bin/env node
/* global AbortSignal, clearTimeout, fetch, setTimeout */
// G-31 dogfood: TabQuest audits its own UI. Builds the web app with a root base,
// serves the production bundle on a dedicated port, and runs the real explorer.
//
// Exit codes: 0 clean (no trap/blocked), 1 trap/blocked or the run could not start.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { readFile, rm } from 'node:fs/promises';
import { resolve } from 'node:path';
import process from 'node:process';

const ROOT = resolve(import.meta.dirname, '..');
const WEB = resolve(ROOT, 'apps/web');
const VITE = resolve(ROOT, 'node_modules/.bin/vite');
const PORT = 4275;
const BASE = `http://127.0.0.1:${PORT}/`;
const TASK = 'tasks/tabquest-ui.task.json';
const OUT = 'traces/dogfood/tabquest-ui.trace.json';
const BUDGET_MS = 90_000;
const SERVER_TIMEOUT_MS = 30_000;
// A hung browser action must not hang CI: the explorer's own timeout is the
// contract, this is the backstop.
const CLI_TIMEOUT_MS = 120_000;
const PNPM = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm';

function run(command, args, options = {}) {
  return new Promise((resolvePromise) => {
    const child = spawn(command, args, { cwd: ROOT, stdio: 'inherit', ...options });
    child.on('error', (error) => resolvePromise({ code: 1, error }));
    child.on('close', (code) => resolvePromise({ code: code ?? 1 }));
  });
}

function runWithTimeout(command, args, timeoutMs) {
  return new Promise((resolvePromise) => {
    const child = spawn(command, args, { cwd: ROOT, stdio: 'inherit' });
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill('SIGKILL');
    }, timeoutMs);
    child.on('error', (error) => {
      clearTimeout(timer);
      resolvePromise({ code: 1, timedOut, error });
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      resolvePromise({ code: code ?? 1, timedOut });
    });
  });
}

function fail(message) {
  console.error(`dogfood: ${message}`);
  process.exitCode = 1;
}

async function waitForServer(child, log) {
  const deadline = Date.now() + SERVER_TIMEOUT_MS;
  let lastError = 'no response yet';
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error(`preview server exited with code ${child.exitCode}\n${log()}`);
    try {
      const response = await fetch(BASE, { signal: AbortSignal.timeout(1_000) });
      if (response.ok) return;
      lastError = `HTTP ${response.status}`;
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
    }
    await new Promise((resolvePromise) => setTimeout(resolvePromise, 100));
  }
  throw new Error(`preview server did not answer ${BASE} in ${SERVER_TIMEOUT_MS}ms (${lastError})\n${log()}`);
}

if (!existsSync(VITE)) {
  fail('apps/web is not installed — run `pnpm install` first');
  process.exit();
}
if (!existsSync(resolve(ROOT, 'packages/cli/dist/bin.js')) || !existsSync(resolve(ROOT, 'packages/explorer/dist/index.js'))) {
  fail('packages/cli or packages/explorer is not built — run `pnpm build` first');
  process.exit();
}
if (!existsSync(resolve(ROOT, TASK))) {
  fail(`missing task file ${TASK}`);
  process.exit();
}

// Assemble the production-shaped site (web at /, fixtures under /fixtures/, traces
// under /traces/). The possess panel embeds /fixtures/cursed-checkout/; serving only
// apps/web/dist would let the SPA fallback answer that URL and the iframe would load
// a second copy of the app instead of the fixture.
const build = await run(process.execPath, ['scripts/build-site.mjs'], {
  env: { ...process.env, BASE: '/' },
});
if (build.code !== 0) {
  fail('site build failed');
  process.exit();
}

await rm(resolve(ROOT, OUT), { force: true });
let serverLog = '';
const preview = spawn(VITE, ['preview', '--port', String(PORT), '--strictPort', '--host', '127.0.0.1'], {
  cwd: WEB,
  stdio: ['ignore', 'pipe', 'pipe'],
});
preview.stdout.on('data', (chunk) => {
  serverLog += chunk;
  process.stdout.write(chunk);
});
preview.stderr.on('data', (chunk) => {
  serverLog += chunk;
  process.stderr.write(chunk);
});

try {
  await waitForServer(preview, () => serverLog);
  console.log(`dogfood: ${BASE} is serving apps/web/dist`);

  const started = Date.now();
  const result = await runWithTimeout(
    process.execPath,
    ['packages/cli/dist/bin.js', 'explore', TASK, '--base', BASE, '--out', OUT],
    CLI_TIMEOUT_MS,
  );
  const elapsed = Date.now() - started;

  if (result.timedOut) {
    fail(`explorer did not finish within ${CLI_TIMEOUT_MS}ms`);
  } else if (!existsSync(resolve(ROOT, OUT))) {
    fail(`the explorer exited ${result.code} without writing ${OUT}`);
  } else {
    const trace = JSON.parse(await readFile(resolve(ROOT, OUT), 'utf8'));
    const findings = Array.isArray(trace.findings) ? trace.findings : [];
    const blocking = findings.filter((finding) => finding.kind === 'trap' || finding.kind === 'blocked');
    console.log(`dogfood: ${findings.length} finding(s), ${elapsed}ms, trace ${OUT}`);
    for (const finding of findings) {
      console.log(`dogfood: - ${finding.kind}: ${finding.explanation}`);
    }
    // classify() suppresses trap/blocked on a truncated graph, so a truncated
    // trace can exit 0 without ever proving the goal. Reject it explicitly.
    if (trace.stats?.truncated === true) {
      fail('exploration was truncated before the goal was proven; a truncated trace is not clean');
    }
    if (!findings.some((finding) => finding.kind === 'completed')) {
      fail('no completed finding — the goal was never reached');
    }
    if (blocking.length > 0) {
      fail(`${blocking.length} trap/blocked finding(s) in TabQuest's own UI`);
    }
    if (result.code !== 0) {
      fail(`explorer exited ${result.code}`);
    }
    if (elapsed > BUDGET_MS) {
      fail(`run took ${elapsed}ms, over the ${BUDGET_MS}ms budget`);
    }
  }
} catch (error) {
  fail(error instanceof Error ? error.message : String(error));
} finally {
  preview.kill('SIGTERM');
}

if (process.exitCode === undefined) process.exitCode = 0;
