// Trace writer (G-20). Kept dependency-free: the trace is plain JSON, so the CLI, CI and the
// web app can all read it without knowing the explorer internals.
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import type { Trace } from '@tabquest/core';

/** Write a schema-shaped trace as JSON (2-space indent, trailing newline) and create parents. */
export async function writeTrace(trace: Trace, path: string): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, `${JSON.stringify(trace, null, 2)}\n`, 'utf8');
}
