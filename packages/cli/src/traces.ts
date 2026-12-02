// Reading tasks and traces, and the one exit-code rule the CLI shares across commands:
// exit 1 means "there are trap/blocked findings", everything else is 0, and usage errors or
// crashes are 2 (KICKOFF §5.2).
import { readFile, readdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import type { FindingKind, TaskSpec, Trace } from '@tabquest/core';

export class UsageError extends Error {}

/** Findings that make the audit fail: the user-facing rule for exit code 1. */
const BLOCKING_KINDS: readonly FindingKind[] = ['trap', 'blocked'];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

async function readJson(path: string): Promise<unknown> {
  let text: string;
  try {
    text = await readFile(path, 'utf8');
  } catch {
    throw new UsageError(`cannot read ${path}`);
  }
  try {
    return JSON.parse(text) as unknown;
  } catch (error) {
    throw new UsageError(`${path} is not valid JSON (${error instanceof Error ? error.message : String(error)})`);
  }
}

/** Load and shape-check a task file. Deep validation is the schema's job (`pnpm check:schema`). */
export async function readTask(path: string): Promise<TaskSpec> {
  const value = await readJson(path);
  if (
    !isRecord(value) ||
    typeof value.id !== 'string' ||
    typeof value.startUrl !== 'string' ||
    typeof value.title !== 'string'
  ) {
    throw new UsageError(`${path} is not a task: expected id, title, startUrl`);
  }
  if (
    !isRecord(value.goal) ||
    typeof value.goal.type !== 'string' ||
    !Array.isArray(value.keys) ||
    !isRecord(value.bounds)
  ) {
    throw new UsageError(`${path} is not a task: expected goal, keys and bounds`);
  }
  return value as unknown as TaskSpec;
}

/** Load and shape-check a trace file. */
export async function readTrace(path: string): Promise<Trace> {
  const value = await readJson(path);
  if (
    !isRecord(value) ||
    value.schema !== 'tabquest.trace/v1' ||
    !isRecord(value.task) ||
    typeof value.task.id !== 'string' ||
    typeof value.task.startUrl !== 'string' ||
    !isRecord(value.nodes) ||
    !Array.isArray(value.edges) ||
    !Array.isArray(value.findings) ||
    !Array.isArray(value.steps)
  ) {
    throw new UsageError(`${path} is not a ${'tabquest.trace/v1'} trace`);
  }
  return value as unknown as Trace;
}

/** A file, or every `*.trace.json` under a directory (sorted, so diffs are stable). */
export async function collectTracePaths(target: string): Promise<string[]> {
  const absolute = resolve(target);
  const entries = await readdir(absolute, { recursive: true, withFileTypes: true }).catch(() => null);
  if (entries === null) {
    // Not a directory: the caller named a trace file.
    await readTrace(absolute);
    return [absolute];
  }
  const files = entries
    .filter((entry) => entry.isFile() && entry.name.endsWith('.trace.json'))
    .map((entry) => join(entry.parentPath, entry.name))
    .sort();
  if (files.length === 0) throw new UsageError(`no *.trace.json files under ${target}`);
  return files;
}

export function blockingFindings(trace: Trace): Trace['findings'] {
  return trace.findings.filter((finding) => BLOCKING_KINDS.includes(finding.kind));
}

/** 1 when the audit found a trap or blocked goal, else 0. */
export function exitCodeFor(findings: readonly { kind: FindingKind }[]): number {
  return findings.some((finding) => BLOCKING_KINDS.includes(finding.kind)) ? 1 : 0;
}
