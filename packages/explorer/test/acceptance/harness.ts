// Shared helpers for the AT1–AT4 acceptance suite. These tests need a real fixture server, so
// `test/acceptance/run.mjs` builds and serves one and passes its URL in TABQUEST_BASE_URL.
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Ajv } from 'ajv';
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

/** Throws with ajv's message when a trace does not validate against trace.v1.json (Requirement 7.6). */
export async function assertSchemaValid(trace: Trace): Promise<void> {
  const schema: unknown = JSON.parse(await readFile(resolve(repoRoot, 'packages/core/schema/trace.v1.json'), 'utf8'));
  const ajv = new Ajv({ allErrors: true });
  const validate = ajv.compile(schema as object);
  if (!validate(trace)) throw new Error(`trace fails trace.v1.json: ${ajv.errorsText(validate.errors)}`);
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
