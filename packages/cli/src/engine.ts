// The explorer seam (G-20, hades-codex): `explore(browser, task)` and `writeTrace(trace, path)` from
// `@tabquest/explorer`. Loaded lazily so `--help`, `replay`'s diffing and `codegen` never start a
// browser, and so the commands stay testable through an injected `Engine`.
import type { Browser } from 'playwright';
import type { TaskSpec, Trace } from '@tabquest/core';

export interface Engine {
  /** Explore one task. `task.startUrl` must already be an absolute URL. */
  explore(task: TaskSpec, options: { headed: boolean }): Promise<Trace>;
  writeTrace(trace: Trace, path: string): Promise<void>;
}

type Explore = (browser: Browser, task: TaskSpec) => Promise<Trace>;
type WriteTrace = (trace: Trace, path: string) => Promise<void>;

async function loadExplorer(): Promise<{ explore: Explore; writeTrace: WriteTrace }> {
  const { explore, writeTrace } = await import('@tabquest/explorer');
  return { explore, writeTrace };
}

/** The real engine: chromium, the explorer, and the trace writer. */
export function createEngine(): Engine {
  return {
    async explore(task, { headed }) {
      const [{ explore }, { chromium }] = await Promise.all([loadExplorer(), import('playwright')]);
      const browser = await chromium.launch({ headless: !headed });
      try {
        return await explore(browser, task);
      } finally {
        await browser.close();
      }
    },
    async writeTrace(trace, path) {
      const { writeTrace } = await loadExplorer();
      await writeTrace(trace, path);
    },
  };
}
