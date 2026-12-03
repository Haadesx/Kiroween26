#!/usr/bin/env node
/* global fetch, setTimeout */
// Build the fixtures, serve them on a free port, run the AT1–AT5 + bounds suite against that server,
// then stop the server. CI and `pnpm --filter @tabquest/explorer test:acceptance` both call this.
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:net';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const explorerDir = resolve(here, '../..');
const root = resolve(here, '../../../..');
const pnpm = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm';
// Node refuses to spawn a .cmd file without a shell on Windows (spawn EINVAL, #128). Every command
// and argument below is a fixed constant or a number we picked, never user input, so going through
// the shell opens no injection path. Keep it that way.
const shell = process.platform === 'win32';

/** Run a command to completion and resolve with its exit code. */
function run(command, args, options = {}) {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(command, args, { stdio: 'inherit', shell, ...options });
    child.on('error', reject);
    child.on('exit', (code, signal) => {
      if (signal !== null) reject(new Error(`${command} stopped by ${signal}`));
      else resolvePromise(code ?? 1);
    });
  });
}

/** A port the OS says is free right now (bind 0, read it, release it). */
function freePort() {
  return new Promise((resolvePromise, reject) => {
    const server = createServer();
    server.unref();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      const port = typeof address === 'object' && address !== null ? address.port : 0;
      server.close(() => resolvePromise(port));
    });
  });
}

/** Poll the server until it answers; a retry loop, not a fixed sleep for synchronisation. */
async function waitForServer(url, preview) {
  const deadline = Date.now() + 30_000;
  for (;;) {
    if (preview.exitCode !== null) {
      throw new Error(`fixture preview exited with code ${preview.exitCode}\n${preview.stderrText()}`);
    }
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {
      // not listening yet
    }
    if (Date.now() > deadline) throw new Error(`fixture preview did not answer at ${url}\n${preview.stderrText()}`);
    await new Promise((resolvePromise) => setTimeout(resolvePromise, 100));
  }
}

// The system taskkill.exe by absolute path. A bare 'taskkill' would let Windows search the current
// directory and PATH first, so a taskkill.exe in a checkout could run in its place.
const taskkill = resolve(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'taskkill.exe');

function stop(preview) {
  if (preview.exitCode !== null) return;
  try {
    if (process.platform === 'win32') {
      // With a shell, preview.kill() would end only cmd.exe and leave pnpm and vite serving the
      // port, so on Windows take down the whole tree by pid. spawnSync reports failure in its
      // result rather than by throwing, so turn a failed cleanup into an error for the fallback.
      const result = spawnSync(taskkill, ['/pid', String(preview.pid), '/T', '/F'], { stdio: 'ignore' });
      if (result.error) throw result.error;
      if (result.status !== 0) throw new Error(`taskkill exited with ${result.status}`);
    } else {
      process.kill(-preview.pid, 'SIGTERM');
    }
  } catch (error) {
    process.stderr.write(`acceptance: tree cleanup failed (${error.message}); killing the preview process\n`);
    preview.kill('SIGTERM');
  }
}

const code = await (async () => {
  for (const filter of ['@tabquest/core', '@tabquest/fixtures']) {
    const build = await run(pnpm, ['--filter', filter, 'build'], { cwd: root });
    if (build !== 0) return build;
  }

  // A port picked by freePort() can be taken before vite binds it. Retry on a new port instead of
  // reporting vite's strictPort exit as if the fixtures build were broken.
  async function startPreview() {
    for (let attempt = 1; ; attempt++) {
      const port = await freePort();
      const base = `http://localhost:${port}/`;
      let stderr = '';
      const preview = spawn(
        pnpm,
        // --bypass-lock: another preview of the same fixtures may be running on another port (a
        // developer's own server); this run owns only the free port it just picked.
        ['--filter', '@tabquest/fixtures', 'exec', 'vite', 'preview', '--port', String(port), '--strictPort', '--bypass-lock'],
        { cwd: root, detached: process.platform !== 'win32', stdio: ['ignore', 'ignore', 'pipe'], shell },
      );
      preview.stderrText = () => stderr;
      preview.stderr.on('data', (chunk) => {
        stderr += chunk.toString();
      });
      try {
        await waitForServer(base, preview);
        return { preview, base };
      } catch (error) {
        stop(preview);
        if (attempt >= 3) throw error;
        process.stderr.write(`acceptance: preview start attempt ${attempt} failed; retrying on a new port\n`);
      }
    }
  }

  const { preview, base } = await startPreview();
  try {
    process.stderr.write(`acceptance: fixtures at ${base}\n`);
    const vitest = await run(
      pnpm,
      ['exec', 'vitest', 'run', 'test/acceptance', '--passWithNoTests', '--no-file-parallelism', '--reporter=verbose'],
      { cwd: explorerDir, env: { ...process.env, TABQUEST_BASE_URL: base } },
    );
    return vitest;
  } finally {
    stop(preview);
  }
})();

process.exit(code);
