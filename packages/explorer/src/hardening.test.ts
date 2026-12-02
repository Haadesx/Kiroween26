// Adversarial-review hardening (G-20): a Tab that moves into an iframe or a shadow root is invisible
// to the recorder (document.activeElement stays on the iframe/host), so the explorer must stop and
// disclose the boundary instead of reporting a confident trap/blocked. And a dialog that exits to the
// same page with only a query string different is the same loop, not two.
import { once } from 'node:events';
import { createServer, type Server } from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { chromium, type Browser } from 'playwright';
import type { TaskSpec } from '@tabquest/core';
import { explore } from './explore.js';

const TEST_TIMEOUT = 60_000;

const SHADOW = `<!doctype html><html lang="en"><body>
  <x-toolbar></x-toolbar>
  <button id="finish" onclick="document.getElementById('msg').textContent='Done'">Finish</button>
  <p id="msg"></p>
  <script>
    customElements.define('x-toolbar', class extends HTMLElement {
      connectedCallback() {
        this.attachShadow({ mode: 'open' }).innerHTML = '<button>Bold</button><button>Italic</button>';
      }
    });
  </script>
</body></html>`;

const IFRAME = `<!doctype html><html lang="en"><body>
  <iframe title="ad" srcdoc="<button>One</button><button>Two</button>"></iframe>
  <button id="finish" onclick="document.getElementById('msg').textContent='Done'">Finish</button>
  <p id="msg"></p>
</body></html>`;

const CLOSED_SHADOW = `<!doctype html><html lang="en"><body>
  <x-closed></x-closed>
  <button id="finish" onclick="document.getElementById('msg').textContent='Done'">Finish</button>
  <p id="msg"></p>
  <script>
    customElements.define('x-closed', class extends HTMLElement {
      connectedCallback() {
        // A closed root is invisible from the page: host.shadowRoot stays null.
        this.attachShadow({ mode: 'closed' }).innerHTML = '<button>Bold</button><button>Italic</button>';
      }
    });
  </script>
</body></html>`;

const BRANCH = `<!doctype html><html lang="en"><body>
  <a href="/frame.html">Frame branch</a>
  <a href="/details.html">Details</a>
</body></html>`;

const FRAME = `<!doctype html><html lang="en"><body>
  <iframe title="ad" srcdoc="<button>One</button><button>Two</button>"></iframe>
</body></html>`;

const DETAILS = `<!doctype html><html lang="en"><body>
  <button id="save" onclick="document.getElementById('msg').textContent='Done'">Save</button>
  <p id="msg"></p>
</body></html>`;

const LINK_EXIT = `<!doctype html><html lang="en"><body>
  <main>
    <button id="open">Open offer</button>
    <button id="buy" onclick="document.getElementById('msg').textContent='Done'">Buy</button>
    <p id="msg"></p>
  </main>
  <div id="m" role="dialog" aria-modal="true" aria-label="Offer" hidden>
    <button>Join</button>
    <a href="/link-exit.html?left=1">No thanks</a>
  </div>
  <script>
    const m = document.getElementById('m');
    m.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') { event.preventDefault(); return; }
      if (event.key !== 'Tab') return;
      event.preventDefault();
      const ring = [...m.querySelectorAll('button, a')];
      const at = ring.indexOf(document.activeElement);
      ring[(at + (event.shiftKey ? -1 : 1) + ring.length) % ring.length].focus();
    });
    document.getElementById('open').onclick = () => {
      m.hidden = false;
      m.querySelector('button').focus();
    };
  </script>
</body></html>`;

function task(id: string, startUrl: string): TaskSpec {
  return {
    id,
    title: id,
    startUrl,
    goal: { type: 'textVisible', text: 'Done' },
    keys: ['Tab', 'Shift+Tab', 'Enter', 'Space', 'Escape'],
    bounds: { maxMacroStates: 20, maxTabRing: 20, maxDepth: 10, timeoutMs: 30_000 },
  };
}

describe('explorer hardening', () => {
  let server: Server;
  let browser: Browser;
  let baseUrl = '';

  beforeAll(async () => {
    server = createServer((request, response) => {
      response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      const path = (request.url ?? '/').split('?')[0];
      const page =
        path === '/shadow.html'
          ? SHADOW
          : path === '/iframe.html'
            ? IFRAME
            : path === '/shadow-closed.html'
              ? CLOSED_SHADOW
              : path === '/branch.html'
                ? BRANCH
                : path === '/frame.html'
                  ? FRAME
                  : path === '/details.html'
                    ? DETAILS
                    : LINK_EXIT;
      response.end(page);
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const address = server.address();
    if (address === null || typeof address === 'string') throw new Error('test server has no port');
    baseUrl = `http://127.0.0.1:${address.port}`;
    browser = await chromium.launch();
  }, TEST_TIMEOUT);

  afterAll(async () => {
    await browser.close();
    const running = server;
    await new Promise<void>((resolve, reject) => running.close((error) => (error ? reject(error) : resolve())));
  });

  it(
    'stops at a shadow-root boundary instead of reporting a trap',
    async () => {
      const trace = await explore(browser, task('shadow', `${baseUrl}/shadow.html`));
      expect(trace.stats.truncated).toBe(true);
      expect(trace.findings.filter((finding) => finding.kind === 'trap')).toHaveLength(0);
      expect(trace.findings.filter((finding) => finding.kind === 'blocked')).toHaveLength(0);
      const boundary = trace.findings.find((finding) => finding.kind === 'focus-lost');
      expect(boundary?.explanation).toContain('shadow-root boundary');
      expect(boundary?.explanation).toContain('indeterminate');
      // The witness reaches the host and ends with the key that crossed the boundary.
      expect(['Tab', 'Shift+Tab']).toContain(boundary?.replay.at(-1));
    },
    TEST_TIMEOUT,
  );

  it(
    'stops at an iframe boundary instead of reporting a blocked goal',
    async () => {
      const trace = await explore(browser, task('iframe', `${baseUrl}/iframe.html`));
      expect(trace.stats.truncated).toBe(true);
      expect(trace.findings.filter((finding) => finding.kind === 'trap')).toHaveLength(0);
      expect(trace.findings.filter((finding) => finding.kind === 'blocked')).toHaveLength(0);
      const boundary = trace.findings.find((finding) => finding.kind === 'focus-lost');
      expect(boundary?.explanation).toContain('iframe boundary');
      expect(boundary?.explanation).toContain('indeterminate');
      expect(['Tab', 'Shift+Tab']).toContain(boundary?.replay.at(-1));
      // The forward walk stopped at the frame, but the reverse walk from the entry still reaches
      // Finish, so the partial trace must keep the observable completion.
      expect(trace.findings.find((finding) => finding.kind === 'completed')).toBeDefined();
    },
    TEST_TIMEOUT,
  );

  it(
    'detects a closed shadow-root boundary',
    async () => {
      const trace = await explore(browser, task('shadow-closed', `${baseUrl}/shadow-closed.html`));
      expect(trace.stats.truncated).toBe(true);
      expect(trace.findings.filter((finding) => finding.kind === 'trap')).toHaveLength(0);
      expect(trace.findings.filter((finding) => finding.kind === 'blocked')).toHaveLength(0);
      const boundary = trace.findings.find((finding) => finding.kind === 'focus-lost');
      expect(boundary?.explanation).toContain('shadow-root boundary');
      expect(boundary?.explanation).toContain('indeterminate');
    },
    TEST_TIMEOUT,
  );

  it(
    'keeps exploring a later ordinary branch after a boundary on an earlier one',
    async () => {
      // /frame.html is enqueued first and stops at its iframe; /details.html is a later macro and
      // still has to be probed, because its Save button is the only keyboard-operable completion.
      const trace = await explore(browser, task('branch-after-boundary', `${baseUrl}/branch.html`));
      expect(trace.stats.truncated).toBe(true);
      const completed = trace.findings.find((finding) => finding.kind === 'completed');
      expect(completed).toBeDefined();
      const node = completed!.nodes[0]!;
      expect(trace.macros[trace.nodes[node]!.macro]!.url).toBe('/details.html');
    },
    TEST_TIMEOUT,
  );

  it(
    'keeps two dialog loops whose URLs differ only by a query string',
    async () => {
      const trace = await explore(browser, task('link-exit', `${baseUrl}/link-exit.html`));
      const loops = trace.findings.filter((finding) => finding.kind === 'intentional-loop');
      // The reviewer's rule: a query is part of the finding's identity unless there is positive
      // evidence the two views are the same. Two independent witnesses beat one silently dropped.
      expect(loops).toHaveLength(2);
      expect(new Set(loops.map((loop) => loop.container))).toEqual(new Set(['Offer']));
      const loopUrls = new Set(
        loops.flatMap((loop) => loop.nodes.map((node) => trace.macros[trace.nodes[node]!.macro]!.url)),
      );
      expect(loopUrls).toEqual(new Set(['/link-exit.html', '/link-exit.html?left=1']));
    },
    TEST_TIMEOUT,
  );
});
