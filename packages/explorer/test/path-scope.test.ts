// A task audits one fixture. A key that navigates to another directory is recorded as a single leaf
// (the navigation happened) but the destination is never explored or goal-checked — otherwise a
// footer link drags the graph into another page, which is what issue #10 was about.
import { once } from 'node:events';
import { createServer, type Server } from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { chromium, type Browser } from 'playwright';
import type { TaskSpec } from '@tabquest/core';
import { explore } from '../src/explore.js';

const TEST_TIMEOUT = 60_000;

const INSIDE = `<!doctype html><html lang="en"><body>
  <a id="leave" href="/outside/">Leave the fixture</a>
  <button id="stay" type="button">Stay</button>
</body></html>`;

// "Done" is the task goal, but it lives outside the task's directory: reaching it must not count.
const OUTSIDE = `<!doctype html><html lang="en"><body>
  <p>Done</p>
  <a id="back" href="/cursed/">Back</a>
</body></html>`;

describe('path-prefix scoping', () => {
  let server: Server;
  let browser: Browser;
  let baseUrl = '';

  beforeAll(async () => {
    server = createServer((request, response) => {
      const path = request.url ?? '/';
      if (path.startsWith('/outside/')) {
        response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
        response.end(OUTSIDE);
        return;
      }
      response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      response.end(INSIDE);
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const address = server.address();
    if (address === null || typeof address === 'string') throw new Error('test server has no port');
    baseUrl = `http://127.0.0.1:${address.port}/cursed/`;
    browser = await chromium.launch();
  }, TEST_TIMEOUT);

  afterAll(async () => {
    await browser.close();
    const running = server;
    await new Promise<void>((resolve, reject) => running.close((error) => (error ? reject(error) : resolve())));
  });

  it(
    'records a leaving edge as a leaf and does not explore or goal-check the outside page',
    async () => {
      const task: TaskSpec = {
        id: 'scope',
        title: 'Scope',
        startUrl: baseUrl,
        goal: { type: 'textVisible', text: 'Done' },
        keys: ['Tab', 'Enter'],
        bounds: { maxMacroStates: 5, maxTabRing: 10, maxDepth: 5, timeoutMs: 20_000 },
      };
      const trace = await explore(browser, task);

      expect(trace.stats.truncated).toBe(false);
      // The goal text exists only on the outside page, which is not audited.
      expect(trace.findings.filter((finding) => finding.kind === 'completed')).toHaveLength(0);

      const outside = Object.entries(trace.macros).filter(([, signature]) => signature.url.startsWith('/outside/'));
      expect(outside).toHaveLength(1);
      const outsideId = outside[0]![0];
      const outsideNodes = Object.entries(trace.nodes).filter(([, node]) => node.macro === outsideId);
      expect(outsideNodes).toHaveLength(1);
      // Evidence of the navigation, but no edges out of the outside leaf: it was not explored.
      expect(trace.edges.some((edge) => edge.to === outsideNodes[0]![0])).toBe(true);
      expect(trace.edges.filter((edge) => edge.from === outsideNodes[0]![0])).toHaveLength(0);
    },
    TEST_TIMEOUT,
  );
});
