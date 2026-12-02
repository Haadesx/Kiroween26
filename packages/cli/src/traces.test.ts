// Task loading is the CLI's first line of defence: a hand-written task with a bad bound, a
// lowercase key or a typo in the goal type must fail loudly (exit 2) instead of producing a
// confident wrong verdict. These tests pin the validation and the exit-code rule.
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { DEFAULT_BOUNDS } from '@tabquest/core';
import type { FindingKind, Trace } from '@tabquest/core';
import { exitCodeFor, readTask, readTrace, UsageError } from './traces.js';

const dirs: string[] = [];

afterEach(async () => {
  await Promise.all(dirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

async function taskFile(value: unknown): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'tabquest-task-'));
  dirs.push(dir);
  const path = join(dir, 'task.json');
  await writeFile(path, JSON.stringify(value), 'utf8');
  return path;
}

const baseTask = {
  id: 't',
  title: 'T',
  startUrl: '/lost.html',
  goal: { type: 'textVisible', text: 'Done' },
  keys: ['Tab', 'Shift+Tab', 'Enter', 'Space', 'Escape'],
};

describe('readTask bounds', () => {
  it('fills an absent or empty bounds object with the documented defaults', async () => {
    for (const bounds of [undefined, {}]) {
      const task = await readTask(await taskFile({ ...baseTask, bounds }));
      expect(task.bounds).toEqual(DEFAULT_BOUNDS);
    }
  });

  it('fills only the absent fields and keeps the present ones', async () => {
    const task = await readTask(await taskFile({ ...baseTask, bounds: { timeoutMs: 15000 } }));
    expect(task.bounds).toEqual({ ...DEFAULT_BOUNDS, timeoutMs: 15_000 });
  });

  it.each([
    ['zero', 0],
    ['negative', -1],
    ['fractional', 1.5],
    ['a string', '90000'],
    ['NaN', Number.NaN],
  ])('rejects a %s bound with a field-specific UsageError', async (_label, value) => {
    const path = await taskFile({ ...baseTask, bounds: { timeoutMs: value } });
    await expect(readTask(path)).rejects.toThrow(UsageError);
    await expect(readTask(path)).rejects.toThrow(/bounds\.timeoutMs must be a positive whole number/);
  });

  it('rejects an array as bounds instead of treating it as an empty object', async () => {
    await expect(readTask(await taskFile({ ...baseTask, bounds: [] }))).rejects.toThrow(/bounds must be an object/);
  });

  it('rejects a misspelled bound name instead of silently using the default', async () => {
    const path = await taskFile({ ...baseTask, bounds: { maxTabRng: 10 } });
    await expect(readTask(path)).rejects.toThrow(/bounds\.maxTabRng is not a known bound/);
  });
});

describe('readTask keys and goal', () => {
  it('rejects keys outside the Key union instead of pressing nothing', async () => {
    const path = await taskFile({ ...baseTask, keys: ['tab', 'enter'] });
    await expect(readTask(path)).rejects.toThrow(/keys\[0\] must be one of Tab, Shift\+Tab, Enter, Space, Escape/);
  });

  it('rejects an empty keys array', async () => {
    await expect(readTask(await taskFile({ ...baseTask, keys: [] }))).rejects.toThrow(/keys must be a non-empty array/);
  });

  it('rejects a goal type that is not in the union, case included', async () => {
    const path = await taskFile({ ...baseTask, goal: { type: 'textvisible', text: 'Done' } });
    await expect(readTask(path)).rejects.toThrow(/goal\.type must be one of textVisible, urlMatches, focused, all, any/);
  });

  it('rejects an invalid urlMatches pattern at load time', async () => {
    const path = await taskFile({ ...baseTask, goal: { type: 'urlMatches', pattern: '(' } });
    await expect(readTask(path)).rejects.toThrow(/not a valid regular expression/);
  });

  it('accepts nested all/any predicates', async () => {
    const goal = { type: 'all', of: [{ type: 'textVisible', text: 'Done' }, { type: 'focused', role: 'button', name: 'Buy' }] };
    const task = await readTask(await taskFile({ ...baseTask, goal }));
    expect(task.goal).toEqual(goal);
  });

  it('returns a TaskSpec with only the contract fields', async () => {
    const task = await readTask(await taskFile({ ...baseTask, extra: 'ignored' }));
    expect(task).toEqual({ ...baseTask, bounds: DEFAULT_BOUNDS });
    expect((task as unknown as Record<string, unknown>).extra).toBeUndefined();
  });
});

const traceWithTask = (task: unknown) => ({
  schema: 'tabquest.trace/v1',
  task,
  recordedAt: '2026-12-02T00:00:00.000Z',
  engine: 'playwright',
  browser: 'chromium test',
  nodes: {},
  macros: {},
  edges: [],
  steps: [],
  findings: [],
  stats: { macroStates: 0, nodes: 0, presses: 0, ms: 0, truncated: false },
});

async function traceFile(task: unknown): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'tabquest-trace-'));
  dirs.push(dir);
  const path = join(dir, 't.trace.json');
  await writeFile(path, JSON.stringify(traceWithTask(task)), 'utf8');
  return path;
}

describe('readTrace validates the embedded task', () => {
  it('fills absent bounds from the defaults, so replay uses a real deadline', async () => {
    const loaded = await readTrace(await traceFile({ ...baseTask, bounds: {} }));
    expect(loaded.task.bounds).toEqual(DEFAULT_BOUNDS);
  });

  it('rejects an embedded task with invalid bounds, keys or goal, so replay cannot bypass validation', async () => {
    await expect(readTrace(await traceFile({ ...baseTask, bounds: [] }))).rejects.toThrow(/bounds must be an object/);
    await expect(readTrace(await traceFile({ ...baseTask, keys: ['tab'] }))).rejects.toThrow(/keys\[0\]/);
    await expect(readTrace(await traceFile({ ...baseTask, goal: { type: 'textvisible' } }))).rejects.toThrow(
      /goal\.type/,
    );
  });
});

describe('exitCodeFor', () => {
  const trace = (kinds: FindingKind[], truncated: boolean): Pick<Trace, 'findings' | 'stats'> => ({
    findings: kinds.map((kind) => ({ kind, nodes: [], container: null, replay: [], explanation: '' })),
    stats: { macroStates: 1, nodes: 1, presses: 0, ms: 0, truncated },
  });

  it('is 0 for a clean, complete run', () => {
    expect(exitCodeFor(trace(['completed'], false))).toBe(0);
  });

  it('is 1 for a trap or blocked finding, even when truncated', () => {
    expect(exitCodeFor(trace(['trap'], false))).toBe(1);
    expect(exitCodeFor(trace(['blocked', 'trap'], true))).toBe(1);
  });

  it('is 3 for a truncated run with no blocking finding', () => {
    expect(exitCodeFor(trace([], true))).toBe(3);
    expect(exitCodeFor(trace(['completed'], true))).toBe(3);
  });
});
