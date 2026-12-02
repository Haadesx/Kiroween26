// The explorer seam (G-20, hades-codex): `explore(browser, task)` and `writeTrace(trace, path)`
// from `@tabquest/explorer`. Until that branch lands the module does not export them, so this
// adapter imports lazily and fails with a readable message instead of breaking `--help`.
// The commands only depend on `Engine`, so tests inject a fake and never launch a browser.
import type { Browser } from 'playwright';
import type { TaskSpec, Trace } from '@tabquest/core';

export interface Engine {
  /** Explore one task. `task.startUrl` must already be an absolute URL. */
  explore(task: TaskSpec, options: { headed: boolean }): Promise<Trace>;
  writeTrace(trace: Trace, path: string): Promise<void>;
}

interface ExplorerModule {
  explore?: (browser: Browser, task: TaskSpec) => Promise<Trace>;
  writeTrace?: (trace: Trace, path: string) => Promise<void>;
}

async function loadExplorer(): Promise<Required<ExplorerModule>> {
  // Cast through `unknown` on purpose: until G-20 merges, `@tabquest/explorer` exports neither
  // function, and a plain assignment makes that a compile error instead of a runtime message.
  const module = (await import('@tabquest/explorer')) as unknown as ExplorerModule;
  const { explore, writeTrace } = module;
  if (typeof explore !== 'function' || typeof writeTrace !== 'function') {
    throw new Error(
      '@tabquest/explorer does not export explore()/writeTrace() yet — the engine arrives with G-20 (hades-codex).',
    );
  }
  return { explore, writeTrace };
}

/** The real engine: chromium, the explorer, and the trace writer. */
export function createEngine(): Engine {
  return {
    async explore(task, { headed }) {
      const { explore } = await loadExplorer();
      const { chromium } = await import('playwright');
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
