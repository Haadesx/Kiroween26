// Reading tasks and traces, and the one exit-code rule the CLI shares across commands:
// 0 clean, 1 trap/blocked, 2 usage error or crash, 3 truncated without a verdict (INCONCLUSIVE).
// See KICKOFF §5.2 and the CLI help.
import { readFile, readdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { DEFAULT_BOUNDS } from '@tabquest/core';
import type { ExploreBounds, FindingKind, Key, Predicate, TaskSpec, Trace } from '@tabquest/core';

export class UsageError extends Error {}

/** Findings that make the audit fail: the user-facing rule for exit code 1. */
const BLOCKING_KINDS: readonly FindingKind[] = ['trap', 'blocked'];

/** Every key the explorer may press; a task naming anything else is a typo, not a no-op. */
const KEY_NAMES: readonly Key[] = ['Tab', 'Shift+Tab', 'Enter', 'Space', 'Escape'];

const BOUND_NAMES = ['maxMacroStates', 'maxTabRing', 'maxDepth', 'timeoutMs'] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  // Arrays are objects; a bounds/goal/task array must not pass a shape check by accident.
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function validatePredicate(value: unknown, path: string): Predicate {
  if (!isRecord(value) || typeof value.type !== 'string') {
    throw new UsageError(`${path} is not a goal predicate (expected an object with a type)`);
  }
  switch (value.type) {
    case 'textVisible':
      if (typeof value.text !== 'string') throw new UsageError(`${path}.text must be a string`);
      return value as unknown as Predicate;
    case 'urlMatches':
      if (typeof value.pattern !== 'string') throw new UsageError(`${path}.pattern must be a string`);
      try {
        new RegExp(value.pattern);
      } catch {
        throw new UsageError(`${path}.pattern is not a valid regular expression`);
      }
      return value as unknown as Predicate;
    case 'focused':
      if (typeof value.role !== 'string' || typeof value.name !== 'string') {
        throw new UsageError(`${path}.role and ${path}.name must be strings`);
      }
      return value as unknown as Predicate;
    case 'all':
    case 'any':
      if (!Array.isArray(value.of) || value.of.length === 0) {
        throw new UsageError(`${path}.of must be a non-empty array of predicates`);
      }
      value.of.forEach((child, index) => validatePredicate(child, `${path}.of[${index}]`));
      return value as unknown as Predicate;
    default:
      throw new UsageError(
        `${path}.type must be one of textVisible, urlMatches, focused, all, any (got ${JSON.stringify(value.type)})`,
      );
  }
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

/**
 * Validate a task value. Shared by `readTask` (a task file) and `readTrace` (the task embedded in a
 * trace), so `replay` cannot pass a malformed embedded task to the explorer and bypass these bounds.
 */
export function validateTask(value: unknown, path: string): TaskSpec {
  if (
    !isRecord(value) ||
    typeof value.id !== 'string' ||
    typeof value.startUrl !== 'string' ||
    typeof value.title !== 'string'
  ) {
    throw new UsageError(`${path} is not a task: expected id, title, startUrl`);
  }
  const goal = validatePredicate(value.goal, `${path}.goal`);
  if (!Array.isArray(value.keys) || value.keys.length === 0) {
    throw new UsageError(`${path}.keys must be a non-empty array of ${KEY_NAMES.join(', ')}`);
  }
  for (const [index, key] of value.keys.entries()) {
    if (typeof key !== 'string' || !KEY_NAMES.includes(key as Key)) {
      throw new UsageError(
        `${path}.keys[${index}] must be one of ${KEY_NAMES.join(', ')} (got ${JSON.stringify(key)})`,
      );
    }
  }
  // Absent bounds mean the documented defaults; a present one must be a positive whole number, and
  // a misspelled bound name is an error rather than a silent fallback to the default.
  const bounds: ExploreBounds = { ...DEFAULT_BOUNDS };
  if (value.bounds !== undefined) {
    if (!isRecord(value.bounds)) throw new UsageError(`${path}.bounds must be an object`);
    for (const name of Object.keys(value.bounds)) {
      if (!BOUND_NAMES.includes(name as (typeof BOUND_NAMES)[number])) {
        throw new UsageError(
          `${path}.bounds.${name} is not a known bound (expected ${BOUND_NAMES.join(', ')})`,
        );
      }
    }
    for (const name of BOUND_NAMES) {
      const raw = value.bounds[name];
      if (raw === undefined) continue;
      if (typeof raw !== 'number' || !Number.isInteger(raw) || raw <= 0) {
        throw new UsageError(`${path}.bounds.${name} must be a positive whole number`);
      }
      bounds[name] = raw;
    }
  }
  return {
    id: value.id,
    title: value.title,
    startUrl: value.startUrl,
    goal,
    keys: value.keys as Key[],
    bounds,
  };
}

/**
 * Load and validate a task file. This is deliberately stricter than the schema check: the CLI is
 * handed tasks a judge wrote by hand, and a bad bound (a missing timeout becomes NaN) or a lowercase
 * key would otherwise produce a confident, wrong verdict instead of an error.
 */
export async function readTask(path: string): Promise<TaskSpec> {
  return validateTask(await readJson(path), path);
}

/** Load and validate a trace file, including its embedded task (so replay never bypasses bounds). */
export async function readTrace(path: string): Promise<Trace> {
  const value = await readJson(path);
  if (
    !isRecord(value) ||
    value.schema !== 'tabquest.trace/v1' ||
    !isRecord(value.nodes) ||
    !Array.isArray(value.edges) ||
    !Array.isArray(value.findings) ||
    !Array.isArray(value.steps)
  ) {
    throw new UsageError(`${path} is not a tabquest.trace/v1 trace`);
  }
  const task = validateTask(value.task, `${path}.task`);
  return { ...(value as unknown as Trace), task };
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

/** 1 for a trap or blocked goal, 3 when a bound cut the run short before a verdict, else 0. */
export function exitCodeFor(trace: Pick<Trace, 'findings' | 'stats'>): number {
  if (trace.findings.some((finding) => BLOCKING_KINDS.includes(finding.kind))) return 1;
  return trace.stats.truncated ? 3 : 0;
}
