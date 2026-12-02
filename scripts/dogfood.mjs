#!/usr/bin/env node
/* global AbortSignal, clearTimeout, fetch, setTimeout */
// G-31 dogfood: TabQuest audits its own UI. Builds the web app with a root base,
// serves a scoped copy on a dedicated port, and runs the real explorer.
//
// Exit codes: 0 clean (no trap/blocked), 1 trap/blocked, the run could not start, or the CLI
// reported a truncated (inconclusive) run (CLI exit 3).
import { spawn } from 'node:child_process';
import { cpSync, existsSync, readFileSync } from 'node:fs';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import process from 'node:process';

const ROOT = resolve(import.meta.dirname, '..');
const WEB = resolve(ROOT, 'apps/web');
const VITE = resolve(ROOT, 'node_modules/.bin/vite');
const PORT = 4275;
const BASE = `http://127.0.0.1:${PORT}/`;
const TASK = 'tasks/tabquest-ui.task.json';
// The cleanup checker overrides OUT with a temp path so its EISDIR fixture never
// touches the real trace output.
const OUT = process.env.TABQUEST_DOGFOOD_OUT ?? 'traces/dogfood/tabquest-ui.trace.json';
const SERVER_TIMEOUT_MS = 30_000;
// The budget is per task: the task's timeoutMs bounds the exploration, and the
// wall clock additionally covers the site build and server startup. A hung
// browser action gets CLI_TIMEOUT_MS as a backstop; the clean-trace guard still
// rejects a truncated trace.
const TASK_SPEC = JSON.parse(readFileSync(resolve(ROOT, TASK), 'utf8'));
const BUDGET_MS = TASK_SPEC.bounds.timeoutMs + 30_000;
const CLI_TIMEOUT_MS = TASK_SPEC.bounds.timeoutMs + 60_000;

function run(command, args, options = {}) {
  return new Promise((resolvePromise) => {
    const child = spawn(command, args, { cwd: ROOT, stdio: 'inherit', ...options });
    child.on('error', (error) => resolvePromise({ code: 1, error }));
    child.on('close', (code) => resolvePromise({ code: code ?? 1 }));
  });
}

function runWithTimeout(command, args, timeoutMs) {
  return new Promise((resolvePromise) => {
    // Reduced motion is a supported product state and stops the startup autoplay from
    // mutating the replay between a probe's replay and observation.
    const child = spawn(command, args, {
      cwd: ROOT,
      stdio: 'inherit',
      env: { ...process.env, TABQUEST_REDUCED_MOTION: 'reduce' },
    });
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

const delay = (ms) => new Promise((resolvePromise) => setTimeout(resolvePromise, ms));

/** True when something already answers on the dogfood port. */
async function portAnswers(url) {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(500) });
    return response.ok;
  } catch {
    return false;
  }
}

/** Stop the preview and wait until its port is free, so back-to-back runs cannot collide. */
async function stopPreview(child) {
  if (child.pid === undefined) return;
  const group = process.platform === 'win32' ? undefined : -child.pid;
  const signal = (name) => {
    if (group === undefined) child.kill(name);
    else {
      try {
        process.kill(group, name);
      } catch {
        child.kill(name);
      }
    }
  };
  signal('SIGTERM');
  for (let attempt = 0; attempt < 50; attempt += 1) {
    if (!(await portAnswers(BASE))) return;
    await delay(100);
  }
  signal('SIGKILL');
  await delay(200);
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

// One cleanup path for normal exit, failures during copy/scope preparation, and
// SIGINT/SIGTERM. The promise is shared so a signal during cleanup waits for the
// same teardown instead of exiting early and leaving the scope dir behind.
let preview;
let scopeDir;
let cleanupPromise;
function cleanup() {
  if (cleanupPromise === undefined) {
    cleanupPromise = (async () => {
      // Remove the throwaway copy first, then stop the preview that was serving it.
      // The finally guarantees the preview is stopped even if the copy removal throws.
      try {
        if (scopeDir !== undefined) await rm(scopeDir, { recursive: true, force: true });
      } finally {
        if (preview !== undefined) await stopPreview(preview);
      }
    })();
  }
  return cleanupPromise;
}

const shutdown = (code) => {
  void cleanup().finally(() => process.exit(code));
};
process.once('SIGINT', () => shutdown(130));
process.once('SIGTERM', () => shutdown(143));

// A stale preview from an earlier run would answer the readiness check while our
// own server fails to bind; fail before assembling anything.
if (await portAnswers(BASE)) {
  fail(`port ${PORT} is already serving; stop the stale preview before running the dogfood`);
  process.exit();
}

// Clear the previous trace BEFORE allocating the scoped copy. If a directory sits
// at the output path, rm(force) throws EISDIR; failing here leaves no copy to clean up.
try {
  await rm(resolve(ROOT, OUT), { force: true });
} catch (error) {
  fail(
    `could not clear the previous trace at ${OUT}: ${error instanceof Error ? error.message : String(error)}`,
  );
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

// Dogfood scope: the Possess demo embeds the intentionally trapped Cursed Checkout
// fixture. #109's iframe-boundary verdict is honest, but the host self-audit must not
// fail on the embedded demo. Serve a throwaway copy with only that iframe hidden; the
// deployment dist (apps/web/dist) and the generic explorer are never modified.
scopeDir = await mkdtemp(join(WEB, '.dogfood-site-'));
try {
  cpSync(resolve(WEB, 'dist'), scopeDir, { recursive: true });
  const indexPath = join(scopeDir, 'index.html');
  const scopeStyle = '<style data-dogfood-scope>[data-testid="possess-frame"]{display:none!important}</style>';
  const indexHtml = await readFile(indexPath, 'utf8');
  if (!indexHtml.includes('</head>')) {
    throw new Error('assembled index.html has no </head>; cannot apply the dogfood iframe scope');
  }
  await writeFile(indexPath, indexHtml.replace('</head>', `  ${scopeStyle}\n</head>`), 'utf8');
  console.log(`dogfood: scoped copy at ${scopeDir} hides the embedded possess fixture iframe`);
} catch (error) {
  fail(error instanceof Error ? error.message : String(error));
  await cleanup();
  process.exit();
}

let serverLog = '';
preview = spawn(VITE, [
  'preview',
  '--port',
  String(PORT),
  '--strictPort',
  '--host',
  '127.0.0.1',
  '--outDir',
  scopeDir,
  '--bypass-lock',
], {
  cwd: WEB,
  stdio: ['ignore', 'pipe', 'pipe'],
  // Own process group so the whole preview tree can be stopped reliably.
  detached: process.platform !== 'win32',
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
  console.log(`dogfood: ${BASE} is serving the scoped dogfood copy`);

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
  await cleanup();
}

if (process.exitCode === undefined) process.exitCode = 0;
