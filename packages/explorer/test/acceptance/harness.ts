// Shared helpers for the AT1–AT4 acceptance suite. These tests need a real fixture server, so
// `test/acceptance/run.mjs` builds and serves one and passes its URL in TABQUEST_BASE_URL.
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { TaskSpec, Trace } from '@tabquest/core';

/** Repo root: packages/explorer/test/acceptance → ../../../.. */
export const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..');

/** Fixture server URL. The harness always sets it; the default matches `pnpm preview`. */
export const baseUrl = (process.env.TABQUEST_BASE_URL ?? 'http://localhost:4173/').replace(/\/?$/, '/');

export async function readTask(id: string): Promise<TaskSpec> {
  const path = resolve(repoRoot, 'tasks', `${id}.task.json`);
  return JSON.parse(await readFile(path, 'utf8')) as TaskSpec;
}

/**
 * The explorer follows absolute URLs; the task file is repo-relative (GOAL Decision 2026-12-02).
 * Join it under the base path instead of `new URL('/x', base)`, which would drop a deployed prefix.
 */
export function navigable(task: TaskSpec, base = baseUrl): TaskSpec {
  return { ...task, startUrl: new URL(task.startUrl.replace(/^\//, ''), base).toString() };
}

/**
 * AT4 compares the node set, the edge set and the findings — the claims the trace makes — and
 * deliberately ignores recordedAt, stats.ms and steps[].t, which are wall-clock noise.
 */
export function canonical(trace: Trace): string {
  return JSON.stringify({
    nodes: Object.keys(trace.nodes).sort(),
    edges: trace.edges.map((edge) => `${edge.from}|${edge.key}|${edge.to}`).sort(),
    findings: trace.findings
      .map((finding) =>
        JSON.stringify({
          kind: finding.kind,
          nodes: [...finding.nodes].sort(),
          container: finding.container,
          replay: finding.replay,
          explanation: finding.explanation,
        }),
      )
      .sort(),
  });
}
