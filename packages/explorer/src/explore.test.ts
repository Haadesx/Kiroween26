// G-20 checks: a real Playwright exploration of a tiny local trap page, plus the trace writer.
// These run against the real wp2 recorder at ./recorder/index.js (no test double).
import { once } from 'node:events';
import { createServer, type Server } from 'node:http';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { chromium, type Browser } from 'playwright';
import type { TaskSpec, Trace } from '@tabquest/core';
import { explore } from './explore.js';
import { writeTrace } from './writeTrace.js';

function sampleTrace(): Trace {
  return {
    schema: 'tabquest.trace/v1',
    task: {
      id: 'tiny',
      title: 'Tiny',
      startUrl: 'http://127.0.0.1/',
      goal: { type: 'textVisible', text: 'Done' },
      keys: ['Tab'],
      bounds: { maxMacroStates: 1, maxTabRing: 1, maxDepth: 1, timeoutMs: 1_000 },
    },
    recordedAt: new Date(0).toISOString(),
    engine: 'playwright',
    browser: 'chromium test',
    nodes: {},
    macros: {},
    edges: [],
    steps: [],
    findings: [],
    stats: { macroStates: 0, nodes: 0, presses: 0, ms: 0, truncated: false },
  };
}

function taskFor(id: string, startUrl: string, title: string): TaskSpec {
  return {
    id,
    title,
    startUrl,
    goal: { type: 'textVisible', text: 'Dialog closed' },
    keys: ['Tab', 'Shift+Tab', 'Enter', 'Space', 'Escape'],
    bounds: { maxMacroStates: 10, maxTabRing: 20, maxDepth: 5, timeoutMs: 60_000 },
  };
}

/** AT4 compares graph and behaviour, not run metadata (time, recordedAt, step timestamps). */
function canonical(trace: Trace): string {
  return JSON.stringify({
    nodes: Object.keys(trace.nodes)
      .sort()
      .map((id) => [id, trace.nodes[id]]),
    edges: trace.edges.map((edge) => `${edge.from}|${edge.key}|${edge.to}`).sort(),
    findings: trace.findings.map((finding) => JSON.stringify({ ...finding, nodes: [...finding.nodes].sort() })).sort(),
  });
}

const FIXTURE = `<!doctype html>
<html lang="en">
  <head><meta charset="utf-8" /><title>Trap room</title></head>
  <body>
    <main>
      <h1>Trap room</h1>
      <button id="open" type="button">Open trap</button>
      <button id="other" type="button">Other</button>
    </main>
    <dialog id="modal" aria-label="Trap dialog">
      <button id="inside-a" type="button">Alpha</button>
      <button id="inside-b" type="button">Beta</button>
    </dialog>
    <script>
      var modal = document.getElementById('modal');
      var ring = [document.getElementById('inside-a'), document.getElementById('inside-b')];
      document.getElementById('open').addEventListener('click', function () {
        modal.showModal();
        ring[0].focus();
      });
      // The trap: Tab is wrapped by script and both Escape paths are swallowed.
      modal.addEventListener('cancel', function (event) { event.preventDefault(); });
      modal.addEventListener('keydown', function (event) {
        if (event.key === 'Escape') { event.preventDefault(); return; }
        if (event.key === 'Tab') {
          event.preventDefault();
          var at = ring.indexOf(document.activeElement);
          var step = event.shiftKey ? -1 : 1;
          ring[(at + step + ring.length) % ring.length].focus();
        }
      });
    </script>
  </body>
</html>`;

const VARIANT_TRAP_FIXTURE = FIXTURE.replace(
  '<button id="other" type="button">Other</button>',
  '<button id="other" type="button" onclick="this.remove()">Remove item</button>',
);

const VARIANT_LOOP_FIXTURE = VARIANT_TRAP_FIXTURE.replace(
  "if (event.key === 'Escape') { event.preventDefault(); return; }",
  "if (event.key === 'Escape') { event.preventDefault(); modal.close(); return; }",
)
  .replace('</main>', '<a href="/arrival">Continue</a></main>')
  .replace(
    'var at = ring.indexOf',
    "if (event.shiftKey && !document.getElementById('other')) return;\n          var at = ring.indexOf",
  );

const INLINE_GOAL_FIXTURE = `<!doctype html>
<button id="save" type="button">Save</button>
<p role="status" id="status"></p>
<script>
  document.getElementById('save').addEventListener('click', () => {
    document.getElementById('status').textContent = 'Settings saved';
  });
</script>`;

const IFRAME_FIXTURE = `<!doctype html>
<button id="open-preview" aria-expanded="false" aria-controls="preview"
  onclick="this.setAttribute('aria-expanded', 'true'); document.getElementById('preview').hidden = false">Open preview</button>
<iframe id="preview" hidden title="Embedded preview"
  srcdoc="<button>First</button><button>Second</button><button>Third</button>"></iframe>
<button onclick="document.getElementById('status').textContent = 'Settings saved'">Save</button>
<p id="status" role="status"></p>
<script>
  document.addEventListener('keydown', (event) => {
    if (event.code === 'Space' && document.activeElement === document.body) {
      document.getElementById('open-preview').setAttribute('aria-expanded', 'true');
    }
  });
</script>`;

const ONE_WAY_FIXTURE = `<!doctype html>
<html lang="en">
  <head><meta charset="utf-8" /><title>One-way room</title></head>
  <body>
    <main>
      <h1>One-way room</h1>
      <button id="open" type="button">Open one-way</button>
      <button id="other" type="button">Other</button>
    </main>
    <div id="modal" role="dialog" aria-modal="true" aria-label="One-way dialog" hidden>
      <button id="a" type="button">Alpha</button>
      <button id="b" type="button">Beta</button>
    </div>
    <script>
      var modal = document.getElementById('modal');
      var ring = [document.getElementById('a'), document.getElementById('b')];
      var open = false;
      document.getElementById('open').addEventListener('click', function () {
        open = true;
        modal.hidden = false;
        ring[0].focus();
      });
      // Tab only moves forwards; Shift+Tab is swallowed, so the reverse ring is not the mirror.
      document.addEventListener('keydown', function (event) {
        if (!open || event.key !== 'Tab') return;
        event.preventDefault();
        if (event.shiftKey) return;
        var at = ring.indexOf(document.activeElement);
        ring[(at + 1) % ring.length].focus();
      });
    </script>
  </body>
</html>`;

const trapRegressionFiles = [
  'shop.html',
  'terms.html',
  'spa-view.html',
  'link-exit.html',
  'toggle-trap.html',
  'blur-escape.html',
  'onload-modal.html',
  'banner-first.html',
  'radio.html',
  'dismiss-blur.html',
  'nondialog-blur.html',
  'shopchat.html',
  'help.html',
  'native-dialog.html',
  'initial-in-dialog.html',
  'menu-skip.html',
  'dialog-to-page2.html',
  'page2.html',
  'blur-start.html',
  'blur-modal.html',
  'showmodal-close.html',
  'anchor-exit.html',
  'spa-push.html',
  'double-trap.html',
  'double-trap2.html',
  'escape-reveal.html',
  'reset-blur.html',
  'rerender-blur.html',
  'shadow-blur.html',
  'native-trap.html',
  'nav-blur.html',
  'nav-blur2.html',
  'skiplink-ring.html',
  'trap.js',
];

describe('writeTrace', () => {
  it('creates parent directories and writes JSON with a trailing newline', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'tabquest-explorer-'));
    try {
      const trace = sampleTrace();
      const path = join(dir, 'nested', 'trace.json');
      await writeTrace(trace, path);
      const text = await readFile(path, 'utf8');
      expect(text.endsWith('\n')).toBe(true);
      expect(JSON.parse(text)).toEqual(trace);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});

describe('explore on a local trap fixture', () => {
  let server: Server | undefined;
  let browser: Browser | undefined;
  let baseUrl = '';
  let stalledRouteVisits = 0;

  beforeAll(async () => {
    const regressionFiles = new Map<string, Buffer>(await Promise.all(trapRegressionFiles.map(async (file) => [
      `/trap-regression/${file}`,
      await readFile(new URL(`../test/fixtures/trap-soundness/${file}`, import.meta.url)),
    ] as const)));
    server = createServer((request, response) => {
      if (request.url === '/favicon.ico') {
        response.writeHead(204).end();
        return;
      }
      const path = request.url?.split('?')[0] ?? '';
      const fixture = regressionFiles.get(path);
      if (fixture) {
        const type = path.endsWith('.js') ? 'text/javascript' : 'text/html';
        response.writeHead(200, { 'content-type': `${type}; charset=utf-8` }).end(fixture);
        return;
      }
      if (request.url === '/stall-on-reset' && ++stalledRouteVisits > 1) return;
      response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      if (request.url === '/inline-goal') response.end(INLINE_GOAL_FIXTURE);
      else if (request.url === '/iframe') response.end(IFRAME_FIXTURE);
      else if (request.url === '/variant-trap') response.end(VARIANT_TRAP_FIXTURE);
      else if (request.url === '/variant-loop') response.end(VARIANT_LOOP_FIXTURE);
      else if (request.url === '/arrival') response.end('<!doctype html><h1>Arrived</h1>');
      else if (request.url === '/same-document') {
        response.end(
          `<!doctype html><button onclick="history.pushState({}, '', '/arrival'); this.remove()">Continue</button>`,
        );
      } else response.end(request.url === '/one-way' ? ONE_WAY_FIXTURE : FIXTURE);
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const address = server.address();
    if (address === null || typeof address === 'string') throw new Error('test server has no port');
    baseUrl = `http://127.0.0.1:${address.port}/`;
    browser = await chromium.launch();
  }, 60_000);

  afterAll(async () => {
    if (browser) await browser.close();
    if (server) {
      const running = server;
      await new Promise<void>((resolve, reject) => running.close((error) => (error ? reject(error) : resolve())));
    }
  });

  it.each([
    ['shop', '/trap-regression/terms.html'],
    ['spa-view', '/trap-regression/spa-view.html'],
  ])('does not trap the ordinary page-level ring reached from %s', async (page, destination) => {
    if (!browser) throw new Error('browser did not start');
    const task = taskFor(page, `${baseUrl}trap-regression/${page}.html`, page);
    task.goal = { type: 'textVisible', text: 'Done' };
    const trace = await explore(browser, task);
    expect(trace.stats.truncated).toBe(false);
    expect(trace.findings.map(({ kind }) => kind)).toContain('completed');
    expect(trace.findings.map(({ kind }) => kind)).not.toContain('trap');
    const viewedPage = Object.entries(trace.macros).find(([id, macro]) =>
      macro.url === destination &&
      Object.values(trace.nodes).some(({ macro: nodeMacro, focus }) => nodeMacro === id && focus.name === 'Print'),
    );
    expect(viewedPage).toBeDefined();
    expect(viewedPage?.[1].openDialogs).toEqual([]);
  }, 120_000);

  it.each([
    ['toggle-trap', 'Offer'],
    ['blur-escape', 'Offer'],
    ['onload-modal', 'Newsletter'],
    ['banner-first', null],
  ])('finds the real trap in %s', async (page, container) => {
    if (!browser) throw new Error('browser did not start');
    const task = taskFor(page, `${baseUrl}trap-regression/${page}.html`, page);
    task.goal = { type: 'textVisible', text: 'Done' };
    const trace = await explore(browser, task);
    expect(trace.stats.truncated).toBe(false);
    const traps = trace.findings.filter(({ kind }) => kind === 'trap');
    expect(traps).toEqual([expect.objectContaining({ container })]);
    expect(trace.findings.map(({ kind }) => kind)).not.toContain('intentional-loop');
    if (page === 'onload-modal') expect(traps[0]?.replay).toEqual([]);
  }, 120_000);

  it('keeps a link to a different page state as an intentional dialog exit', async () => {
    if (!browser) throw new Error('browser did not start');
    const task = taskFor('link-exit', `${baseUrl}trap-regression/link-exit.html`, 'Offer with a link to leave');
    task.goal = { type: 'textVisible', text: 'Done' };
    const trace = await explore(browser, task);
    expect(trace.stats.truncated).toBe(false);
    expect(trace.findings.map(({ kind }) => kind)).not.toContain('trap');
    expect(trace.findings).toContainEqual(expect.objectContaining({ kind: 'intentional-loop', container: 'Offer' }));
  }, 120_000);

  it('reports the arrow-key limit when the goal depends on a radio group', async () => {
    if (!browser) throw new Error('browser did not start');
    const task = taskFor('radio', `${baseUrl}trap-regression/radio.html`, 'Choose express shipping');
    task.goal = { type: 'textVisible', text: 'Express chosen' };
    const trace = await explore(browser, task);
    expect(trace.stats.truncated).toBe(false);
    expect(trace.findings.map(({ kind }) => kind)).toEqual(['blocked']);
    expect(trace.findings[0]?.explanation).toMatch(/arrow keys may be needed for the radio/i);
  }, 120_000);

  it.each(['blur-start', 'blur-modal'])('keeps distinct body origins and escapes %s', async (id) => {
    if (!browser) throw new Error('browser did not start');
    const task = taskFor(id, `${baseUrl}trap-regression/${id}.html`, id);
    task.goal = { type: 'textVisible', text: 'Done' };
    const trace = await explore(browser, task);
    expect(trace.stats.truncated).toBe(false);
    expect(trace.findings.map(({ kind }) => kind)).not.toContain('trap');
    const blurDestinations = new Set(trace.edges
      .filter(({ from, key, to }) => key === 'Escape' && !trace.nodes[from]?.focus.isBody && trace.nodes[to]?.focus.isBody)
      .map(({ to }) => to));
    expect(blurDestinations.size).toBe(2);
    expect(trace.edges.some(({ from, key, to }) =>
      blurDestinations.has(from) && key === 'Tab' && trace.nodes[to]?.focus.name === 'Buy',
    )).toBe(true);
    expect(trace.findings).toContainEqual(expect.objectContaining({ kind: 'completed' }));
    if (id === 'blur-modal') {
      expect(trace.findings).toContainEqual(expect.objectContaining({ kind: 'intentional-loop', container: 'Offer' }));
    }
  }, 120_000);

  it.each(['reset-blur', 'rerender-blur'])('marks untested routes through body inconclusive on %s', async (id) => {
    if (!browser) throw new Error('browser did not start');
    const task = taskFor(id, `${baseUrl}trap-regression/${id}.html`, id);
    task.goal = { type: 'textVisible', text: 'Done' };
    const trace = await explore(browser, task);

    expect(trace.stats.truncated).toBe(true);
    expect(trace.findings.map(({ kind }) => kind)).not.toContain('trap');
    expect(trace.findings.map(({ kind }) => kind)).not.toContain('blocked');
    const inconclusive = trace.findings.find(({ explanation }) => explanation.includes('same page body position'));
    expect(inconclusive?.kind).toBe('focus-lost');
    const body = inconclusive?.nodes[0];
    expect(body && trace.nodes[body]?.focus.isBody).toBe(true);
    const routes = trace.edges.filter(({ from, to }) => from !== to && to === body);
    expect(routes.map(({ key }) => key)).toEqual(expect.arrayContaining(['Enter', 'Escape']));
  }, 120_000);

  it('reports shadow-blur as inconclusive at the shadow-root boundary', async () => {
    if (!browser) throw new Error('browser did not start');
    const task = taskFor('shadow-blur', `${baseUrl}trap-regression/shadow-blur.html`, 'Shadow blur');
    task.goal = { type: 'textVisible', text: 'Done' };
    const trace = await explore(browser, task);

    expect(trace.stats.truncated).toBe(true);
    expect(trace.findings.map(({ kind }) => kind)).not.toContain('trap');
    expect(trace.findings.map(({ kind }) => kind)).not.toContain('blocked');
    expect(trace.findings).toContainEqual(expect.objectContaining({
      kind: 'focus-lost',
      explanation: expect.stringContaining('shadow-root boundary'),
    }));
  }, 120_000);

  it.each([
    ['nav-blur', 'completed', 0],
    ['skiplink-ring', 'completed', 0],
    ['native-trap', 'blocked', 1],
    ['showmodal-close', 'completed', 0],
    ['anchor-exit', 'completed', 0],
    ['spa-push', 'completed', 0],
    ['double-trap', 'blocked', 2],
    ['escape-reveal', 'completed', 1],
  ] as const)('preserves the expected verdict on %s', async (id, expected, traps) => {
    if (!browser) throw new Error('browser did not start');
    const task = taskFor(id, `${baseUrl}trap-regression/${id}.html`, id);
    task.goal = { type: 'textVisible', text: 'Done' };
    const trace = await explore(browser, task);
    expect(trace.stats.truncated).toBe(false);
    expect(trace.findings.map(({ kind }) => kind)).toContain(expected);
    expect(trace.findings.filter(({ kind }) => kind === 'trap')).toHaveLength(traps);
  }, 120_000);

  it.each([
    ['dismiss-blur', 'Saved', false],
    ['nondialog-blur', 'Done', true],
  ] as const)('tests both Tab directions after blur on %s', async (id, goal, trapped) => {
    if (!browser) throw new Error('browser did not start');
    const task = taskFor(id, `${baseUrl}trap-regression/${id}.html`, id);
    task.goal = { type: 'textVisible', text: goal };
    const trace = await explore(browser, task);
    const bodyEdge = trace.edges.find((edge) =>
      !trace.nodes[edge.from]?.focus.isBody && trace.nodes[edge.to]?.focus.isBody &&
      (edge.key === 'Enter' || edge.key === 'Escape'),
    );
    expect(trace.stats.truncated).toBe(false);
    expect(bodyEdge).toBeDefined();
    const fromBody = trace.edges.filter((edge) => edge.from === bodyEdge?.to);
    expect(fromBody.map((edge) => edge.key)).toEqual(expect.arrayContaining(['Tab', 'Shift+Tab']));
    expect(trace.findings.map(({ kind }) => kind)).toContain('blocked');
    expect(trace.findings.some(({ kind }) => kind === 'trap')).toBe(trapped);
  }, 120_000);

  it.each([
    ['shopchat', 'completed'],
    ['native-dialog', 'intentional-loop'],
    ['initial-in-dialog', 'intentional-loop'],
    ['menu-skip', 'completed'],
    ['dialog-to-page2', 'intentional-loop'],
  ])('sees an ordinary route out on %s', async (id, expected) => {
    if (!browser) throw new Error('browser did not start');
    const task = taskFor(id, `${baseUrl}trap-regression/${id}.html`, id);
    task.goal = { type: 'textVisible', text: 'Done' };
    const trace = await explore(browser, task);
    expect(trace.stats.truncated).toBe(false);
    const kinds = trace.findings.map(({ kind }) => kind);
    expect(kinds).toContain(expected);
    expect(kinds).not.toContain('trap');
    if (id === 'shopchat') {
      expect(Object.values(trace.macros)).toContainEqual(expect.objectContaining({
        url: '/trap-regression/help.html',
        openDialogs: [],
      }));
    }
  }, 120_000);

  it('observes the swallow-Escape dialog as a trap, with every edge backed by real nodes', async () => {
    if (!browser) throw new Error('browser did not start');
    const trace = await explore(browser, taskFor('trap-room', baseUrl, 'Trap room: reach "Dialog closed"'));
    expect(trace.stats.macroStates).toBeGreaterThanOrEqual(2);
    expect(trace.stats.truncated).toBe(false);
    const trap = trace.findings.find((finding) => finding.kind === 'trap');
    expect(trap?.container).toBe('Trap dialog');
    for (const edge of trace.edges) {
      expect(trace.nodes[edge.from]).toBeDefined();
      expect(trace.nodes[edge.to]).toBeDefined();
    }
    expect(trace.steps.length).toBeGreaterThan(0);
    expect(trace.steps[0]?.i).toBe(1);
    for (const step of trace.steps) expect(trace.nodes[step.node]).toBeDefined();
  }, 120_000);

  it('reports one trap with a complete replay when the same dialog opens over two page states', async () => {
    if (!browser) throw new Error('browser did not start');
    const task = taskFor('variant-trap', `${baseUrl}variant-trap`, 'Trap with a removable item');
    const trace = await explore(browser, task);
    expect(Object.values(trace.macros).filter((macro) => macro.openDialogs.length > 0)).toHaveLength(2);
    const traps = trace.findings.filter((finding) => finding.kind === 'trap' && finding.container === 'Trap dialog');
    expect(traps).toHaveLength(1);
    const [trap] = traps;
    expect(trap?.replay).toEqual(['Tab', 'Enter']);
    expect(trace.steps[trap!.replay.length - 1]?.node).toBe(trap!.nodes[0]);
  }, 120_000);

  it('reports one escapable loop and keeps same-page focus loss separate from navigation', async () => {
    if (!browser) throw new Error('browser did not start');
    const trace = await explore(browser, taskFor('variant-loop', `${baseUrl}variant-loop`, 'Escapable dialog'));
    expect(trace.stats.truncated).toBe(false);
    expect(Object.values(trace.macros).filter((macro) => macro.openDialogs.length > 0)).toHaveLength(2);
    const loops = trace.findings.filter((finding) => finding.kind === 'intentional-loop');
    expect(loops).toHaveLength(1);
    expect(loops[0]?.replay).toEqual(['Tab', 'Enter']);
    expect(loops[0]?.explanation).toContain('Reverse-ring mismatch');

    const urlOf = (node: string) => trace.macros[trace.nodes[node]!.macro]!.url;
    expect(trace.edges.some((edge) => urlOf(edge.from) === '/variant-loop' && urlOf(edge.to) === '/arrival')).toBe(true);
    const lost = trace.findings.find((finding) => finding.kind === 'focus-lost');
    expect(lost?.nodes.map(urlOf)).toEqual(['/variant-loop']);
    expect(lost?.replay).toHaveLength(3);
  }, 120_000);

  it('keeps focus loss when a same-document route change moves focus to the body', async () => {
    if (!browser) throw new Error('browser did not start');
    const task = taskFor('same-document', `${baseUrl}same-document`, 'Change route');
    task.keys = ['Tab', 'Enter'];
    const trace = await explore(browser, task);
    expect(trace.stats.truncated).toBe(false);
    const lost = trace.findings.find((finding) => finding.kind === 'focus-lost');
    expect(lost?.replay).toEqual(['Tab', 'Enter']);
    expect(lost?.nodes.map((node) => trace.macros[trace.nodes[node]!.macro]!.url)).toEqual(['/arrival']);
  }, 120_000);

  it('stops at an iframe boundary without calling it a keyboard trap', async () => {
    if (!browser) throw new Error('browser did not start');
    const task = taskFor('iframe', `${baseUrl}iframe`, 'Save settings alongside a preview');
    task.goal = { type: 'textVisible', text: 'Settings saved' };
    const trace = await explore(browser, task);
    expect(trace.stats.truncated).toBe(true);
    const hasFrameSelfEdge = trace.edges.some(
      (edge) => edge.key === 'Tab' && edge.to === edge.from && trace.nodes[edge.from]?.focus.tag === 'iframe',
    );
    expect(hasFrameSelfEdge).toBe(true);
    const changesWhileOnBody = trace.edges.some((edge) => {
      const { from, to } = edge;
      return (
        edge.key === 'Space' && trace.nodes[from]!.focus.isBody && trace.nodes[to]!.focus.isBody &&
        trace.nodes[from]!.macro !== trace.nodes[to]!.macro
      );
    });
    expect(changesWhileOnBody).toBe(true);
    const completed = trace.findings.find(({ kind }) => kind === 'completed');
    expect(completed).toBeDefined();
    expect(completed?.explanation).not.toContain('Reverse-ring mismatch');
    expect(trace.findings.map(({ kind }) => kind)).not.toContain('trap');
    // A Tab into the frame is invisible to the recorder: the run is inconclusive and says why.
    const boundary = trace.findings.find(({ kind }) => kind === 'focus-lost');
    expect(boundary?.explanation).toContain('iframe boundary');
  }, 120_000);

  it('records an inline goal at the focus position limit without adding a focus position', async () => {
    if (!browser) throw new Error('browser did not start');
    const task = taskFor('inline-goal', `${baseUrl}inline-goal`, 'Save settings');
    task.goal = { type: 'textVisible', text: 'Settings saved' };
    task.keys = ['Tab', 'Enter'];
    task.bounds.maxTabRing = 2;

    const trace = await explore(browser, task);
    const completed = trace.findings.find((finding) => finding.kind === 'completed');
    expect(trace.stats.truncated).toBe(false);
    expect(completed?.replay).toEqual(['Tab', 'Enter']);
    expect(trace.steps.map((step) => step.key)).toEqual(completed?.replay);
  }, 120_000);

  it('discloses a one-way Tab ring inside the existing trap finding', async () => {
    if (!browser) throw new Error('browser did not start');
    const trace = await explore(browser, taskFor('one-way', `${baseUrl}one-way`, 'One-way dialog'));
    expect(trace.stats.truncated).toBe(false);
    const trap = trace.findings.find((finding) => finding.kind === 'trap');
    expect(trap?.container).toBe('One-way dialog');
    expect(trap?.explanation).toContain('Reverse-ring mismatch');
  }, 120_000);

  it('returns a partial trace and closes the context when a reset stalls', async () => {
    if (!browser) throw new Error('browser did not start');
    const task = taskFor('stalled-reset', `${baseUrl}stall-on-reset`, 'Stalled reset');
    task.bounds.timeoutMs = 1_500;
    const trace = await explore(browser, task);
    expect(stalledRouteVisits).toBe(2);
    expect(trace.stats.truncated).toBe(true);
    expect(trace.stats.nodes).toBe(1);
    expect(trace.stats.ms).toBeLessThan(2_500);
    expect(browser.contexts()).toHaveLength(0);
  });

  it('is reproducible: 5 runs give identical node, edge and finding sets', async () => {
    if (!browser) throw new Error('browser did not start');
    const runs: string[] = [];
    for (let run = 0; run < 5; run++) {
      runs.push(canonical(await explore(browser, taskFor('trap-room', baseUrl, 'Trap room: reach "Dialog closed"'))));
    }
    expect(new Set(runs).size).toBe(1);
  }, 300_000);
});
