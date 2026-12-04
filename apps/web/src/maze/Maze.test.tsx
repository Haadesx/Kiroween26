// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { core, type Edge, type FocusSnapshot, type Trace } from '@tabquest/core';
import { Maze } from './Maze';
import { layoutMaze } from './layout';

import sampleJson from '../../../../traces/sample/cursed.sample.trace.json';
import cursedGoldenJson from '../../../../traces/golden/cursed-checkout.trace.json';
// The fixture predates the generated types: `key` widens to string in JSON inference.
const sample = sampleJson as unknown as Trace;

afterEach(() => {
  cleanup();
});

function renderMaze(step: number, reducedMotion = false) {
  const view = render(<Maze trace={sample} step={step} reducedMotion={reducedMotion} />);
  return { ...view, svg: screen.getByTestId('maze-svg') };
}

/** The map is collapsed by default; tests that assert on the whole graph open it first. */
function openFullGraph(): void {
  fireEvent.click(screen.getByTestId('maze-full-graph-toggle'));
}

function tileCoords(svg: Element): string[] {
  return Array.from(svg.querySelectorAll('[data-testid="maze-tile"]')).map(
    (tile) => `${tile.getAttribute('data-node')}@${tile.getAttribute('data-x')},${tile.getAttribute('data-y')}`,
  );
}

describe('maze accessibility', () => {
  it('is an image labelled by its title and described by the trace list', () => {
    const { svg } = renderMaze(0);

    expect(svg.getAttribute('role')).toBe('img');
    expect(svg.getAttribute('aria-labelledby')).toBe('maze-title');
    expect(svg.getAttribute('aria-describedby')).toBe('trace-list');
    expect(svg.getAttribute('tabindex')).toBeNull();

    const title = svg.querySelector('#maze-title');
    expect(title?.textContent).toContain('2 rooms');
    expect(title?.textContent).toContain('8 places the keyboard reaches');
    expect(title?.textContent).toContain('keyboard trap');
    expect(title?.textContent).toContain('goal not reached');
  });

  it('gives every tile, room and finding marker a <title>', () => {
    const { svg } = renderMaze(9);

    const groups = Array.from(
      svg.querySelectorAll('[data-testid="maze-tile"], [data-testid="maze-room"], [data-testid="finding-marker"]'),
    );
    expect(groups.length).toBe(8 + 2 + 2);
    for (const group of groups) {
      const title = Array.from(group.children).find((child) => child.tagName.toLowerCase() === 'title');
      expect(title?.textContent?.trim().length).toBeGreaterThan(0);
    }
  });

  it('labels findings with text as well as an icon shape', () => {
    const { svg } = renderMaze(9);

    const room = svg.querySelector('[data-room="5544bfb9"]');
    expect(room?.getAttribute('data-label')).toBe('Join the Coven');
    expect(within(room as unknown as HTMLElement).getByText('No keyboard exit')).toBeTruthy();
    expect(room?.querySelector('[data-testid="finding-marker"]')?.getAttribute('data-kind')).toBe('trap');

    const blocked = svg.querySelector('[data-testid="finding-marker"][data-kind="blocked"]');
    // (d) the badge repeats the recorded outcome and the goal, and reports the trap separately.
    expect(blocked?.querySelector('title')?.textContent).toContain('never reached');
    expect(blocked?.textContent).toContain('Goal not reached');
    expect(blocked?.textContent).toContain('‘Order placed’ never appeared');
    expect(blocked?.querySelector('title')?.textContent).toContain('Separately, a keyboard trap');
  });
});

describe('will-o-wisp', () => {
  it('sits on the start node before the first press', () => {
    const { svg } = renderMaze(0);

    expect(svg.getAttribute('data-current-node')).toBe('5061ba0a#0');
    expect(screen.getByTestId('wisp').getAttribute('data-node')).toBe('5061ba0a#0');
    expect(svg.querySelectorAll('[data-testid="maze-trail"] circle')).toHaveLength(0);
  });

  it('sits on the step-9 node and leaves a trail plus a three-step tail', () => {
    const { svg } = renderMaze(9);

    expect(screen.getByTestId('wisp').getAttribute('data-node')).toBe('5544bfb9#0');
    const trail = Array.from(svg.querySelectorAll('[data-testid="maze-trail"] circle'));
    // Eight presses before step 9, but the trail is one dot per tile and the wisp already marks
    // the current tile, so six unique earlier tiles remain.
    expect(trail).toHaveLength(6);
    expect(svg.querySelectorAll('[data-testid="wisp-tail"] circle')).toHaveLength(3);
  });

  it('has no tail before the first press', () => {
    const { svg } = renderMaze(0);

    expect(svg.querySelectorAll('[data-testid="wisp-tail"] circle')).toHaveLength(0);
  });

  it('animates only when motion is allowed', () => {
    renderMaze(4);
    expect(screen.getByTestId('maze-svg').querySelector('[data-animated="true"]')).toBeTruthy();

    cleanup();
    renderMaze(4, true);
    const wisp = screen.getByTestId('wisp');
    expect(wisp.getAttribute('data-animated')).toBe('false');
    expect(screen.getByTestId('maze-svg').querySelector('[data-animated="true"]')).toBeNull();
    // The wisp still marks the current node: the reduced-motion version is a static highlight.
    expect(wisp.getAttribute('data-node')).toBe('5061ba0a#4');
  });
});

describe('finding markers', () => {
  it('draws every finding kind with a shape, a text label and a title', () => {
    const withAllKinds: Trace = {
      ...sample,
      findings: [
        { kind: 'trap', nodes: ['5544bfb9#0'], container: 'Join the Coven', replay: [], explanation: 'trap' },
        {
          kind: 'intentional-loop',
          nodes: ['5544bfb9#1'],
          container: 'Join the Coven',
          replay: [],
          explanation: 'loop',
        },
        { kind: 'blocked', nodes: ['5061ba0a#0'], container: null, replay: [], explanation: 'blocked' },
        { kind: 'completed', nodes: ['5061ba0a#5'], container: null, replay: [], explanation: 'done' },
        { kind: 'focus-lost', nodes: ['5061ba0a#0'], container: null, replay: [], explanation: 'fog' },
      ],
    };
    render(<Maze trace={withAllKinds} step={5} reducedMotion />);
    const svg = screen.getByTestId('maze-svg');

    const markers = Array.from(svg.querySelectorAll('[data-testid="finding-marker"]'));
    expect(markers.map((marker) => marker.getAttribute('data-kind')).sort()).toEqual([
      'blocked',
      'completed',
      'focus-lost',
      'intentional-loop',
      'trap',
    ]);
    expect(svg.textContent).toContain('No keyboard exit');
    // This synthetic loop has no edge leaving it, so the drawing must not promise a key.
    expect(svg.textContent).toContain('Loop with a way out');
    const loopDecor = Array.from(svg.querySelectorAll('[data-testid="finding-decor"][data-kind="intentional-loop"]'));
    expect(loopDecor.map((group) => group.textContent).join(' ')).toContain('exit');
    expect(svg.textContent).toContain('Completed: path to the exit');
    expect(svg.textContent).toContain('Keyboard lost');
    for (const marker of markers) {
      expect(marker.querySelector('title')?.textContent?.trim().length).toBeGreaterThan(0);
    }

    // Decorations the text labels point at: a warded circle with a key-labelled door (this loop
    // proves no key, so the door stays neutral), lanterns and an exit door, a fog patch, and the
    // trap's carved rune.
    const loop = Array.from(svg.querySelectorAll('[data-testid="finding-decor"][data-kind="intentional-loop"]'));
    expect(loop.some((group) => group.querySelector('ellipse') !== null)).toBe(true);
    expect(loop.map((group) => group.textContent).join(' ')).toContain('exit');
    const completed = svg.querySelector('[data-testid="finding-decor"][data-kind="completed"]');
    expect(completed?.querySelectorAll('circle').length).toBeGreaterThan(0);
    expect(completed?.querySelector('rect')).toBeTruthy();
    expect(svg.querySelector('[data-testid="finding-decor"][data-kind="focus-lost"] ellipse')).toBeTruthy();

    const trap = svg.querySelector('[data-testid="finding-marker"][data-kind="trap"]');
    expect(trap?.querySelectorAll('circle').length).toBeGreaterThan(0);
    expect(trap?.querySelector('line')).toBeTruthy();
    expect(trap?.textContent).toContain('No keyboard exit');
  });
});

describe('invisible focus ghosts (G-35)', () => {
  it('draws a faded ghost tile and says so in the title, but never for the body', () => {
    const ghosted = structuredClone(sample);
    const target = ghosted.nodes['5061ba0a#3'];
    expect(target).toBeDefined();
    if (target !== undefined) target.focus.visibleFocus = false;
    render(<Maze trace={ghosted} step={4} reducedMotion />);
    const svg = screen.getByTestId('maze-svg');

    const tile = svg.querySelector('[data-node="5061ba0a#3"]');
    expect(tile?.getAttribute('data-ghost')).toBe('true');
    expect(tile?.querySelector('title')?.textContent).toContain('no outline');
    expect(svg.querySelector('#maze-title')?.textContent).toContain('1 control with no outline');
    // The body node also has visibleFocus:false in the sample; it is not a ghost.
    expect(svg.querySelector('[data-node="5061ba0a#0"]')?.getAttribute('data-ghost')).toBe('false');
  });
});

describe('backwards focus arrow', () => {
  // Pull node #3 up beside the page start so step 3 (#2 → #3, Tab) moves against reading order.
  const jumped = structuredClone(sample);
  const target = jumped.nodes['5061ba0a#3'];
  if (target?.focus.rect) target.focus.rect = { ...target.focus.rect, x: 620, y: 10 };

  it('draws the arrow, with its title, on tiles that took part in a backwards step', () => {
    render(<Maze trace={jumped} step={4} reducedMotion />);
    const svg = screen.getByTestId('maze-svg');

    for (const node of ['5061ba0a#2', '5061ba0a#3']) {
      const titles = Array.from(svg.querySelectorAll(`[data-node="${node}"] title`)).map((title) => title.textContent);
      expect(titles).toContain('Focus jumped backwards');
    }
  });

  it('leaves every other tile without the arrow', () => {
    render(<Maze trace={jumped} step={4} reducedMotion />);
    const svg = screen.getByTestId('maze-svg');

    const marked = Array.from(svg.querySelectorAll('[data-testid="maze-tile"]'))
      .filter((tile) => tile.textContent?.includes('Focus jumped backwards'))
      .map((tile) => tile.getAttribute('data-node'));
    expect(marked.sort()).toEqual(['5061ba0a#2', '5061ba0a#3']);
  });

  it('draws none for the unmodified sample trace', () => {
    renderMaze(4);

    expect(screen.getByTestId('maze-svg').textContent).not.toContain('Focus jumped backwards');
  });
});

interface ScreenSpec {
  url: string;
  dialog: string | null;
  variants: { macro: string; names: string[] }[];
}

/** A small trace shaped like a real recording: one screen, several focusable-set variants. */
function syntheticTrace(screens: ScreenSpec[], stepNodes: string[]): Trace {
  const nodes: Trace['nodes'] = {};
  const macros: Trace['macros'] = {};
  const edges: Trace['edges'] = [];
  for (const screen of screens) {
    for (const variant of screen.variants) {
      macros[variant.macro] = {
        url: screen.url,
        openDialogs: screen.dialog === null ? [] : [screen.dialog],
        expanded: [],
        focusableHash: `${variant.macro}-hash`,
      };
      variant.names.forEach((name, index) => {
        const node = `${variant.macro}#${index}`;
        nodes[node] = {
          macro: variant.macro,
          focus: {
            selector: `#${node}`,
            role: 'button',
            name,
            tag: 'button',
            inDialog: screen.dialog,
            rect: null,
            visibleFocus: true,
            isBody: false,
          },
        };
        if (index > 0) edges.push({ from: `${variant.macro}#${index - 1}`, key: 'Tab', to: node });
      });
      edges.push({ from: `${variant.macro}#${variant.names.length - 1}`, key: 'Tab', to: `${variant.macro}#0` });
    }
  }
  return {
    schema: 'tabquest.trace/v1',
    task: {
      id: 'synthetic',
      title: 'Synthetic screens',
      startUrl: '/',
      goal: { type: 'textVisible', text: 'done' },
      keys: ['Tab', 'Shift+Tab', 'Enter', 'Space', 'Escape'],
      bounds: { maxMacroStates: 40, maxTabRing: 80, maxDepth: 25, timeoutMs: 90000 },
    },
    recordedAt: '2026-12-02T00:00:00.000Z',
    engine: 'playwright',
    browser: 'test',
    nodes,
    macros,
    edges,
    steps: stepNodes.map((node, index) => ({ i: index + 1, key: 'Tab' as const, node, t: index * 100 })),
    findings: [],
    stats: {
      macroStates: Object.keys(macros).length,
      nodes: Object.keys(nodes).length,
      presses: stepNodes.length,
      ms: 0,
      truncated: false,
    },
  };
}

/** A two-node dialog ring with one edge leaving it, to prove the ward names the real key. */
function loopFixture(exitKey: 'Escape' | 'Enter' | 'Space' | null, exitRole: 'button' | 'textbox' = 'button'): Trace {
  const trace = syntheticTrace(
    [
      { url: '/coven/', dialog: 'Join the Coven', variants: [{ macro: 'v0', names: ['Email', 'Join'] }] },
      { url: '/coven/', dialog: null, variants: [{ macro: 'page', names: ['Logo'] }] },
    ],
    ['v0#0'],
  );
  const nodes = structuredClone(trace.nodes);
  const email = nodes['v0#0'];
  if (email !== undefined) email.focus.role = exitRole;
  const edges = [...trace.edges];
  if (exitKey !== null) edges.push({ from: 'v0#0', key: exitKey, to: 'page#0' });
  return {
    ...trace,
    nodes,
    edges,
    findings: [
      {
        kind: 'intentional-loop',
        nodes: ['v0#0', 'v0#1'],
        container: 'Join the Coven',
        replay: [],
        explanation: 'loop',
      },
    ],
  };
}

/** A focus snapshot for the ward-label graph; only the fields classify() reads are meaningful. */
function focus(
  name: string,
  role: string,
  options: { inDialog?: string | null; isBody?: boolean } = {},
): FocusSnapshot {
  return {
    selector: `#${name}`,
    role,
    name,
    tag: role === 'textbox' ? 'input' : 'button',
    inDialog: options.inDialog ?? null,
    rect: null,
    visibleFocus: true,
    isBody: options.isBody ?? false,
  };
}

describe('blur and re-entry (codex graph)', () => {
  it('never names the key or a count in the badge, title or ward, even when Enter is the only recovery', () => {
    // Escape blurs to body, Tab from body re-enters the dialog, Enter on "Join" reaches the goal.
    // Core proves Enter; a single-edge check would also list Escape, so nothing may name a key.
    const nodes: Trace['nodes'] = {
      'd#0': { macro: 'd', focus: focus('Email', 'textbox', { inDialog: 'Join the Coven' }) },
      'd#1': { macro: 'd', focus: focus('Join', 'button', { inDialog: 'Join the Coven' }) },
      'p#0': { macro: 'p', focus: focus('body', 'body', { isBody: true }) },
      'p#1': { macro: 'p', focus: focus('Opener', 'button') },
      'p#2': { macro: 'p', focus: focus('Goal', 'button') },
    };
    const edges: Edge[] = [
      { from: 'd#0', key: 'Tab', to: 'd#1' },
      { from: 'd#1', key: 'Tab', to: 'd#0' },
      { from: 'd#1', key: 'Shift+Tab', to: 'd#0' },
      { from: 'd#0', key: 'Shift+Tab', to: 'd#1' },
      { from: 'd#0', key: 'Escape', to: 'p#0' },
      { from: 'p#0', key: 'Tab', to: 'd#0' },
      { from: 'd#1', key: 'Enter', to: 'p#2' },
      { from: 'p#1', key: 'Tab', to: 'p#2' },
      { from: 'p#1', key: 'Enter', to: 'd#0' },
    ];
    const findings = core.classify(core.buildGraph(nodes, edges), 'p#1', new Set(['p#2']), nodes, false);
    const loop = findings.find((finding) => finding.kind === 'intentional-loop');
    expect(loop, 'the graph must classify as an intentional loop').toBeDefined();
    expect(loop?.explanation).toContain('Enter');

    const trace: Trace = {
      schema: 'tabquest.trace/v1',
      task: {
        id: 'blur-graph',
        title: 'Blur graph',
        startUrl: '/',
        goal: { type: 'textVisible', text: 'Goal' },
        keys: ['Tab', 'Shift+Tab', 'Enter', 'Space', 'Escape'],
        bounds: { maxMacroStates: 40, maxTabRing: 80, maxDepth: 25, timeoutMs: 90000 },
      },
      recordedAt: '2026-12-02T00:00:00.000Z',
      engine: 'playwright',
      browser: 'test',
      nodes,
      macros: {
        // A dialog name containing the words the classifier uses, the case that broke the parser.
        d: { url: '/', openDialogs: ['Offer but Escape on the other side'], expanded: [], focusableHash: 'd' },
        p: { url: '/', openDialogs: [], expanded: [], focusableHash: 'p' },
      },
      edges,
      // The replay never enters the dialog; its room still draws the loop the finding names.
      steps: [{ i: 1, key: 'Tab', node: 'p#2', t: 0 }],
      findings,
      stats: { macroStates: 2, nodes: 5, presses: 1, ms: 0, truncated: false },
    };

    render(<Maze trace={trace} step={1} reducedMotion />);
    const svg = screen.getByTestId('maze-svg');
    // G-74: the unvisited loop room draws its Tab loop inside the warded circle, not an empty box.
    const room = svg.querySelector('[data-testid="maze-room"][data-room="d"]');
    expect(room?.querySelectorAll('[data-testid="maze-tile"]')).toHaveLength(2);
    expect(room?.textContent).toContain('Popup · 2 stops');
    const ward = room?.querySelector('[data-testid="finding-decor"][data-kind="intentional-loop"]');
    expect(ward, 'the unvisited loop room draws the warded circle').toBeTruthy();
    const door = svg.querySelector('[data-testid="finding-decor"][data-kind="intentional-loop"] text');
    expect(door?.textContent).toBe('exit');

    const marker = svg.querySelector('[data-testid="finding-marker"][data-kind="intentional-loop"]');
    const label = marker?.getAttribute('data-label') ?? '';
    const title = marker?.querySelector('title')?.textContent ?? '';
    expect(label).toBe('Loop with a way out');
    expect(label).not.toMatch(/\d/);
    expect(title).toContain('a key leaves it');
    // The dialog name deliberately contains "Escape"; only the clause after the room name is the
    // claim, and that clause names no key.
    const clause = title.slice(title.indexOf(': ') + 2);
    expect(clause).not.toMatch(/\b(Escape|Enter|Space|Tab)\b/);
    expect(title).not.toMatch(/\d/);
  });
});

describe('focus stops come from observed Tab navigation (hades-codex #191 finding 2)', () => {
  it('an autofocus button on an Enter-only task reads 0 focus stops and stays drawn', () => {
    const nodes: Trace['nodes'] = { 'p#0': { macro: 'p', focus: focus('Cast spell', 'button') } };
    const edges: Edge[] = [{ from: 'p#0', key: 'Enter', to: 'p#0' }];
    const trace: Trace = {
      schema: 'tabquest.trace/v1',
      task: {
        id: 'enter-only',
        title: 'Enter only',
        startUrl: '/',
        goal: { type: 'textVisible', text: 'Spell cast' },
        keys: ['Enter'],
        bounds: { maxMacroStates: 40, maxTabRing: 80, maxDepth: 25, timeoutMs: 90000 },
      },
      recordedAt: '2026-12-02T00:00:00.000Z',
      engine: 'playwright',
      browser: 'test',
      nodes,
      macros: { p: { url: '/', openDialogs: [], expanded: [], focusableHash: 'p' } },
      edges,
      steps: [{ i: 1, key: 'Enter', node: 'p#0', t: 0 }],
      findings: core.classify(core.buildGraph(nodes, edges), 'p#0', new Set(), nodes, false),
      stats: { macroStates: 1, nodes: 1, presses: 1, ms: 0, truncated: false },
    };

    render(<Maze trace={trace} step={1} reducedMotion />);
    const room = screen.getByTestId('maze-svg').querySelector('[data-testid="maze-room"]');
    expect(room?.querySelectorAll('[data-testid="maze-tile"]')).toHaveLength(1);
    expect(room?.textContent).toContain('Page · 0 stops');
    expect(room?.querySelector('title')?.textContent).toContain('0 stops, plus 1 place not on the loop');
  });
});

describe('warded loop badge', () => {
  it('names no key and no exit count, whatever the graph proves', () => {
    // The old badge named the leaves it found (Escape, Enter, "2 exits"); a single edge out of the
    // ring does not prove recovery, so the badge is neutral and the finding keeps the reasoning.
    for (const fixture of [loopFixture('Escape'), loopFixture('Enter', 'button'), loopFixture('Space')]) {
      render(<Maze trace={fixture} step={1} reducedMotion />);
      const svg = screen.getByTestId('maze-svg');
      const marker = svg.querySelector('[data-testid="finding-marker"][data-kind="intentional-loop"]');
      const title = marker?.querySelector('title')?.textContent ?? '';
      const label = marker?.getAttribute('data-label') ?? '';

      expect(label).toBe('Loop with a way out');
      expect(label).not.toMatch(/\d/);
      expect(title).toContain('a key leaves it');
      // The room name may contain a key word; only the clause after it is the claim.
      const clause = title.slice(title.indexOf(': ') + 2);
      expect(clause).not.toMatch(/\b(Escape|Enter|Space|Tab)\b/);
      expect(title).not.toMatch(/\d/);
      const decor = Array.from(svg.querySelectorAll('[data-testid="finding-decor"][data-kind="intentional-loop"]'));
      const door = decor.map((group) => group.textContent).join(' ');
      expect(door).toContain('exit');
      expect(door).not.toContain('Esc');
      cleanup();
    }
  });
});

describe('scaling to real traces', () => {
  it('owns the focusable scroll region and never shrinks the type', () => {
    const { svg } = renderMaze(0);
    const viewport = screen.getByTestId('maze-viewport');
    const layout = layoutMaze(sample);

    expect(viewport.getAttribute('tabindex')).toBe('0');
    expect(viewport.getAttribute('role')).toBe('group');
    expect(viewport.getAttribute('aria-label')).toMatch(/scroll/i);
    // width:100% with min-width = the viewBox width means the scale never drops below 1:1.
    expect(svg.style.minWidth).toBe(`${layout.width}px`);
  });

  it('draws variant rings and folds near-duplicates behind a +N badge', () => {
    const trace = syntheticTrace(
      [
        {
          url: '/checkout/',
          dialog: 'Join the Coven',
          variants: [
            { macro: 'v0', names: ['Email', 'Join'] },
            { macro: 'v1', names: ['Email', 'Join', 'Close'] },
            { macro: 'v2', names: ['Email', 'Join', 'Close', 'Cancel'] },
            { macro: 'v3', names: ['Email', 'Join', 'Close', 'Cancel', 'Back'] },
          ],
        },
      ],
      ['v0#0', 'v0#1'],
    );
    render(<Maze trace={trace} step={2} reducedMotion />);
    openFullGraph();
    const svg = screen.getByTestId('maze-svg');
    const room = svg.querySelector('[data-testid="maze-room"]');

    expect(room?.getAttribute('data-variants')).toBe('2');
    expect(room?.getAttribute('data-folded')).toBe('2');
    expect(svg.querySelectorAll('[data-testid="maze-variant"]')).toHaveLength(2);
    expect(svg.querySelectorAll('[data-testid="maze-variant"]')[0]?.getAttribute('data-visited')).toBe('true');
    expect(svg.querySelectorAll('[data-testid="maze-variant"]')[1]?.getAttribute('data-visited')).toBe('false');

    const folded = svg.querySelector('[data-testid="maze-folded"]');
    expect(folded?.textContent).toContain('2 more keyboard loops');
    expect(folded?.textContent).toContain('9 stops not shown');
    expect(folded?.querySelector('title')?.textContent).toContain('2 more keyboard loops');
    expect(svg.querySelector('#maze-title')?.textContent).toContain('more keyboard loop');
    expect(svg.querySelector('#maze-title')?.textContent).toContain('behind Show the whole map');
  });

  it('keeps a <title> for every node, including the folded ones', () => {
    const trace = syntheticTrace(
      [
        {
          url: '/checkout/',
          dialog: null,
          variants: [
            { macro: 'a', names: ['Logo', 'Checkout'] },
            { macro: 'b', names: ['Logo', 'Checkout', 'Promo'] },
            { macro: 'c', names: ['Logo', 'Checkout', 'Promo', 'Close'] },
          ],
        },
      ],
      ['a#0', 'a#1'],
    );
    render(<Maze trace={trace} step={2} reducedMotion />);
    openFullGraph();
    const svg = screen.getByTestId('maze-svg');

    for (const node of Object.keys(trace.nodes)) {
      const group = svg.querySelector(`[data-node="${node}"]`);
      expect(group, `node ${node} must be present in the drawing`).toBeTruthy();
      expect(group?.querySelector('title')?.textContent?.trim().length, `node ${node} needs a title`).toBeGreaterThan(
        0,
      );
    }
    // The folded variant is drawn as a badge plus one described group per hidden node.
    const layout = layoutMaze(trace);
    const foldedNodes = layout.rooms.reduce((total, room) => total + room.hiddenNodes, 0);
    expect(foldedNodes).toBeGreaterThan(0);
    expect(svg.querySelectorAll('[data-testid="maze-folded-node"]')).toHaveLength(foldedNodes);
    const folded = svg.querySelector('[data-testid="maze-folded"]');
    expect(folded?.querySelector('desc')?.textContent).toContain('Folded places');
  });

  it('keeps the wisp on the step node across rooms on a multi-screen trace', () => {
    const trace = syntheticTrace(
      [
        { url: '/checkout/', dialog: null, variants: [{ macro: 'page', names: ['Logo', 'Checkout'] }] },
        { url: '/checkout/', dialog: 'Join the Coven', variants: [{ macro: 'coven', names: ['Email', 'Join'] }] },
      ],
      ['page#0', 'page#1', 'coven#0', 'coven#1'],
    );
    render(<Maze trace={trace} step={3} reducedMotion />);
    const wisp = screen.getByTestId('wisp');

    expect(wisp.getAttribute('data-node')).toBe('coven#0');
    expect(wisp.getAttribute('data-macro')).toBe('coven');
    const room = screen.getByTestId('maze-svg').querySelector('[data-room="coven"]');
    expect(room).toBeTruthy();
    expect(room?.querySelector('[data-node="coven#0"]')).toBeTruthy();
  });
});

describe('deterministic layout', () => {
  it('produces identical tile coordinates across two renders', () => {
    const first = renderMaze(6).svg;
    const firstCoords = tileCoords(first);
    cleanup();
    const second = renderMaze(6).svg;

    expect(tileCoords(second)).toEqual(firstCoords);
    expect(firstCoords).toHaveLength(8);
  });

  it('scales through the viewBox rather than fixed pixel sizes', () => {
    const { svg } = renderMaze(1);

    expect(svg.getAttribute('width')).toBeNull();
    expect(svg.getAttribute('height')).toBeNull();
    expect(svg.getAttribute('viewBox')).toMatch(/^0 0 \d+(\.\d+)? \d+(\.\d+)?$/);
  });
});

describe('keeping the wisp in view on a narrow screen (G-30)', () => {
  const twoRooms = () =>
    syntheticTrace(
      [
        { url: '/checkout/', dialog: null, variants: [{ macro: 'page', names: ['Logo', 'Checkout'] }] },
        { url: '/checkout/', dialog: 'Join the Coven', variants: [{ macro: 'coven', names: ['Email', 'Join'] }] },
      ],
      ['page#0', 'page#1', 'coven#0', 'coven#1'],
    );

  interface PaneScroll {
    node: string | null;
    room: string | null;
    options: ScrollToOptions | undefined;
  }

  let scrolls: PaneScroll[] = [];
  let intoViewCalls = 0;
  const originalScrollBy = Element.prototype.scrollBy;
  const originalScrollIntoView = Element.prototype.scrollIntoView;
  const originalRect = Element.prototype.getBoundingClientRect;

  /** The pane sits at the top of the page; every maze tile sits far below it. */
  function stubGeometry(): void {
    scrolls = [];
    intoViewCalls = 0;
    Element.prototype.getBoundingClientRect = function rect(this: Element) {
      const width = this.getAttribute('data-testid') === 'maze-viewport' ? 320 : 100;
      return this.getAttribute('data-testid') === 'maze-viewport'
        ? ({ top: 0, left: 0, right: 320, bottom: 500, width: 320, height: 500 } as DOMRect)
        : ({ top: 900, left: 0, right: width, bottom: 1000, width, height: 100 } as DOMRect);
    };
    const fakeScrollBy = function (this: Element, options?: ScrollToOptions): void {
      scrolls.push({
        node: this.getAttribute('data-node'),
        room: this.getAttribute('data-room'),
        options,
      });
    };
    Element.prototype.scrollBy = fakeScrollBy as unknown as typeof Element.prototype.scrollBy;
    Element.prototype.scrollIntoView = function scrollIntoView() {
      intoViewCalls += 1;
    };
  }

  afterEach(() => {
    Element.prototype.getBoundingClientRect = originalRect;
    if (originalScrollBy === undefined) delete (Element.prototype as { scrollBy?: unknown }).scrollBy;
    else Element.prototype.scrollBy = originalScrollBy;
    if (originalScrollIntoView === undefined) delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView;
    else Element.prototype.scrollIntoView = originalScrollIntoView;
  });

  it('scrolls the pane by the wisp tile overflow, and never the document', () => {
    stubGeometry();
    render(<Maze trace={twoRooms()} step={3} reducedMotion={false} />);

    const last = scrolls.at(-1);
    // The tile's left edge sits inside the 28px fog band, so the pane also nudges it 28px right;
    // 500 becomes 536 because the 36px top band is part of the usable box now.
    expect(last?.options).toEqual({ left: -28, top: 536, behavior: 'smooth' });
    // scrollIntoView would also scroll the page: that is the regression this guards.
    expect(intoViewCalls).toBe(0);
  });

  it('scrolls instantly instead of animating when motion is reduced', () => {
    stubGeometry();
    render(<Maze trace={twoRooms()} step={3} reducedMotion />);

    expect(scrolls.at(-1)?.options).toEqual({ left: -28, top: 536, behavior: 'auto' });
  });

  it('leaves the pane alone when the wisp is already visible and clear of the fog', () => {
    stubGeometry();
    // Inside the pane's box AND outside the 28x36 fog bands: nothing to scroll.
    Element.prototype.getBoundingClientRect = function rect(this: Element) {
      return this.getAttribute('data-testid') === 'maze-viewport'
        ? ({ top: 0, left: 0, right: 320, bottom: 500, width: 320, height: 500 } as DOMRect)
        : ({ top: 40, left: 40, right: 140, bottom: 140, width: 100, height: 100 } as DOMRect);
    };
    render(<Maze trace={twoRooms()} step={3} reducedMotion={false} />);

    expect(scrolls).toHaveLength(0);
  });

  it('scrolls again when the replay moves to another room', () => {
    stubGeometry();
    const trace = twoRooms();
    const view = render(<Maze trace={trace} step={1} reducedMotion />);
    const afterFirst = scrolls.length;
    expect(afterFirst).toBeGreaterThan(0);

    view.rerender(<Maze trace={trace} step={4} reducedMotion />);
    expect(scrolls.length).toBeGreaterThan(afterFirst);
  });
});

describe('show full graph toggle (G-30)', () => {
  const hiddenVariants = () =>
    syntheticTrace(
      [
        {
          url: '/checkout/',
          dialog: 'Join the Coven',
          variants: [
            { macro: 'v0', names: ['Email', 'Join'] },
            { macro: 'v1', names: ['Email', 'Join', 'Close'] },
            { macro: 'v2', names: ['Email', 'Join', 'Close', 'Cancel'] },
          ],
        },
      ],
      ['v0#0'],
    );

  it('is a real button, collapsed by default, that controls the map region', () => {
    render(<Maze trace={hiddenVariants()} step={1} reducedMotion />);
    const toggle = screen.getByTestId('maze-full-graph-toggle');
    const viewport = screen.getByTestId('maze-viewport');

    expect(toggle.tagName).toBe('BUTTON');
    expect(toggle.getAttribute('type')).toBe('button');
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(toggle.getAttribute('aria-controls')).toBe(viewport.id);
    expect(toggle.textContent).toContain('Show the whole map');
    expect(viewport.getAttribute('data-full-graph')).toBe('false');
  });

  it('hides the parts this replay never reached until it is pressed', () => {
    render(<Maze trace={hiddenVariants()} step={1} reducedMotion />);
    const svg = screen.getByTestId('maze-svg');

    expect(svg.querySelectorAll('[data-testid="maze-variant"]')).toHaveLength(1);
    expect(svg.querySelector('[data-testid="maze-folded"]')).toBeNull();
    expect(svg.textContent).not.toContain('Keyboard loop 2');
    // Nothing drawn mentions the hidden loops; the titles say they sit behind the toggle.
    const drawnText = Array.from(svg.querySelectorAll('text'), (node) => node.textContent).join(' ');
    expect(drawnText).not.toContain('more keyboard loops');
    expect(svg.querySelector('#maze-title')?.textContent).toContain('behind Show the whole map');

    fireEvent.click(screen.getByTestId('maze-full-graph-toggle'));
    const expanded = screen.getByTestId('maze-svg');

    expect(screen.getByTestId('maze-full-graph-toggle').getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByTestId('maze-viewport').getAttribute('data-full-graph')).toBe('true');
    expect(expanded.querySelectorAll('[data-testid="maze-variant"]')).toHaveLength(2);
    expect(expanded.querySelector('[data-testid="maze-folded"]')).toBeTruthy();
    expect(expanded.textContent).toContain('Keyboard loop 2');
  });

  it('uses plain words instead of engine terms', () => {
    render(<Maze trace={hiddenVariants()} step={1} reducedMotion />);
    fireEvent.click(screen.getByTestId('maze-full-graph-toggle'));
    const svg = screen.getByTestId('maze-svg');
    const text = svg.textContent ?? '';

    expect(text).not.toMatch(/\bring \d/i);
    expect(text).not.toContain('tiles folded');
    expect(text).not.toMatch(/\d+ tiles/);
    expect(text).toContain('stops');
    expect(text).toContain('keyboard loops');
  });

  it('collapses again when the chosen trace changes', () => {
    const first = hiddenVariants();
    const second = syntheticTrace(
      [{ url: '/settings/', dialog: null, variants: [{ macro: 'panel', names: ['Save settings'] }] }],
      ['panel#0'],
    );
    const view = render(<Maze trace={first} step={1} reducedMotion />);
    fireEvent.click(screen.getByTestId('maze-full-graph-toggle'));
    expect(screen.getByTestId('maze-full-graph-toggle').getAttribute('aria-expanded')).toBe('true');

    view.rerender(<Maze trace={second} step={1} reducedMotion />);

    // A new task starts collapsed, as the button promises; it does not inherit the last disclosure.
    expect(screen.getByTestId('maze-full-graph-toggle').getAttribute('aria-expanded')).toBe('false');
    expect(screen.getByTestId('maze-viewport').getAttribute('data-full-graph')).toBe('false');
  });

  it('keeps a room that holds a finding even when the replay never stood in it', () => {
    const trace = hiddenVariants();
    const withTrap: Trace = {
      ...trace,
      findings: [
        { kind: 'trap', nodes: ['v0#0', 'v0#1'], container: 'Join the Coven', replay: [], explanation: 'trap' },
      ],
    };
    render(<Maze trace={withTrap} step={1} reducedMotion />);

    expect(screen.getByTestId('maze-svg').querySelector('[data-testid="finding-marker"]')).toBeTruthy();
  });
});

describe('tile labels are shown in full (G-30)', () => {
  it('wraps a long control name onto three lines instead of cutting it', () => {
    const trace = syntheticTrace(
      [
        {
          url: '/checkout/',
          dialog: null,
          variants: [{ macro: 'cart', names: ['Gift-wrap in cobwebs (+2 galleons)'] }],
        },
      ],
      ['cart#0'],
    );
    render(<Maze trace={trace} step={1} reducedMotion />);
    const tile = screen.getByTestId('maze-svg').querySelector('[data-testid="maze-tile"]');
    const drawn = Array.from(tile?.querySelectorAll('text') ?? [])
      .map((line) => line.textContent ?? '')
      .filter((line) => line.length > 0);

    expect(drawn.slice(0, 3).join(' ')).toBe('Gift-wrap in cobwebs (+2 galleons)');
    expect(tile?.textContent).not.toContain('…');
  });

  it('keeps the role line whole, without pushing it out of the tile', () => {
    const base = syntheticTrace(
      [{ url: '/checkout/', dialog: null, variants: [{ macro: 'cart', names: ['Gift-wrap'] }] }],
      ['cart#0'],
    );
    const nodes = structuredClone(base.nodes);
    nodes['cart#0'] = {
      macro: 'cart',
      focus: { ...nodes['cart#0']!.focus, role: 'checkbox', tag: 'input', visibleFocus: false },
    };
    const trace: Trace = { ...base, nodes };
    render(<Maze trace={trace} step={1} reducedMotion />);
    const tile = screen.getByTestId('maze-svg').querySelector('[data-testid="maze-tile"]');

    const drawn = Array.from(tile?.querySelectorAll('text') ?? []).map((line) => line.textContent ?? '');

    expect(drawn).toContain('checkbox');
    expect(drawn.join(' ')).not.toContain('no visible focu');
  });
});

describe('blocked finding stays inside the recorded evidence (G-30)', () => {
  function blockedTrace(goal: { type: 'textVisible'; text: string }): Trace {
    const trace = syntheticTrace(
      [{ url: '/checkout/', dialog: null, variants: [{ macro: 'page', names: ['Checkout'] }] }],
      ['page#0'],
    );
    return {
      ...trace,
      task: { ...trace.task, goal },
      findings: [
        {
          kind: 'blocked',
          nodes: ['page#0'],
          container: null,
          replay: [],
          explanation:
            'The goal was never reached in 1 reachable focus position; the target is likely not keyboard-focusable.',
        },
        { kind: 'trap', nodes: ['page#0'], container: 'Join the Coven', replay: [], explanation: 'trap' },
      ],
    };
  }

  it('says the goal was never reached, in the predicate own words', () => {
    render(<Maze trace={blockedTrace({ type: 'textVisible', text: 'Order placed' })} step={1} reducedMotion />);
    const badge = screen.getByTestId('maze-svg').querySelector('[data-testid="finding-marker"][data-kind="blocked"]');

    expect(badge?.textContent).toContain('Goal not reached');
    expect(badge?.textContent).toContain('‘Order placed’ never appeared');
  });

  it('reports a separately observed trap without blaming it for the blocked goal', () => {
    render(<Maze trace={blockedTrace({ type: 'textVisible', text: 'Order placed' })} step={1} reducedMotion />);
    const badge = screen.getByTestId('maze-svg').querySelector('[data-testid="finding-marker"][data-kind="blocked"]');
    const title = badge?.querySelector('title')?.textContent ?? '';

    expect(title).toContain('Separately, a keyboard trap');
    expect(title).not.toContain('holds focus');
    expect(title).not.toContain('not a button');
  });
});

describe('maze copy is truthful (maze-copy, #122)', () => {
  it('Requirement 1.1: collapsed, the label separates positions the toggle draws from positions it only summarises', () => {
    // The golden replay walks 5 steps of a much larger graph, so the collapsed map hides rooms.
    const golden = cursedGoldenJson as unknown as Trace;
    render(<Maze trace={golden} step={0} reducedMotion />);
    const viewport = screen.getByTestId('maze-viewport');
    const tiles = () =>
      new Set(
        [...viewport.querySelectorAll('[data-testid="maze-tile"]')].map((tile) => tile.getAttribute('data-node')),
      );
    const all = Object.keys(golden.nodes);
    const before = tiles();
    const label = viewport.getAttribute('aria-label') ?? '';
    openFullGraph();
    const after = tiles();
    const reveal = all.filter((node) => !before.has(node) && after.has(node)).length;
    const folded = all.filter((node) => !after.has(node)).length;
    // Only useful if the toggle both draws some positions and leaves others folded; counts come from the DOM.
    expect(reveal).toBeGreaterThan(0);
    expect(folded).toBeGreaterThan(0);
    const places = (n: number) => `${n} place${n === 1 ? '' : 's'} the keyboard reaches`;
    expect(label).toContain(
      `${places(reveal + folded)} are not drawn; press Show the whole map to draw ${reveal} of them. The other ${folded} stay folded into summaries.`,
    );
    expect(label).not.toContain('every room');
    expect(label).not.toMatch(/press Show the whole map to draw (them|it)\./);
    expect(viewport.getAttribute('aria-label')).toContain('Scroll inside this region to see every room.');
    // After the toggle the folded positions are still omitted, each as a titled summary entry.
    expect(viewport.querySelectorAll('[data-testid="maze-folded-node"]').length).toBe(folded);
  });

  it('Requirement 1.3: when the cap folds every hidden position, the label says Show the whole map draws none', () => {
    // Two visited variants fill the room's cap, so the third stays folded and the toggle draws nothing new.
    const trace = syntheticTrace(
      [
        {
          url: '/checkout/',
          dialog: null,
          variants: [
            { macro: 'v0', names: ['Logo', 'Checkout'] },
            { macro: 'v1', names: ['Logo', 'Checkout', 'Promo'] },
            { macro: 'v2', names: ['Logo', 'Checkout', 'Promo', 'Close'] },
          ],
        },
      ],
      ['v0#0', 'v1#0'],
    );
    render(<Maze trace={trace} step={2} reducedMotion />);
    const viewport = screen.getByTestId('maze-viewport');
    const tiles = () =>
      new Set(
        [...viewport.querySelectorAll('[data-testid="maze-tile"]')].map((tile) => tile.getAttribute('data-node')),
      );
    const before = tiles();
    const label = viewport.getAttribute('aria-label') ?? '';
    openFullGraph();
    const after = tiles();
    const all = Object.keys(trace.nodes);
    const reveal = all.filter((node) => !before.has(node) && after.has(node)).length;
    const folded = all.filter((node) => !after.has(node)).length;
    expect(reveal).toBe(0);
    expect(folded).toBe(4);
    expect(after.size).toBe(before.size);
    expect(label).toContain(
      `${folded} places the keyboard reaches are folded into summaries and not drawn; Show the whole map does not draw them.`,
    );
    expect(label).not.toMatch(/press Show the whole map to draw/);
    expect(label).not.toContain('every room');
    expect(viewport.querySelectorAll('[data-testid="maze-folded-node"]').length).toBe(folded);
  });

  it('Requirement 2.1: the blocked tombstone reads GOAL / UNREACHED and never "exit"', () => {
    const blockedOnly: Trace = { ...sample, findings: sample.findings.filter((finding) => finding.kind === 'blocked') };
    render(<Maze trace={blockedOnly} step={0} reducedMotion />);
    const stone = screen.getByTestId('maze-svg').querySelector('[class*="tombstone"]');
    expect(stone, 'blocked marker draws a tombstone').not.toBeNull();
    const words = [...(stone?.querySelectorAll('text') ?? [])].map((text) => text.textContent);
    expect(words).toEqual(['GOAL', 'UNREACHED']);
    expect(screen.getByTestId('maze-svg').textContent ?? '').not.toMatch(/no (keyboard )?exit/i);
  });
});

describe('red string', () => {
  it('follows the recorded route through a revisit instead of skipping it', async () => {
    const golden = (await import('../../../../traces/golden/cursed-checkout.trace.json')).default as unknown as Trace;
    // Steps 1-5 visit #6, then 48796dfc #0, #1, #0, #0: the string runs #6 → #0 → #1 → #0, three
    // segments. Repeats in a row (step 4 to 5) add none.
    render(<Maze trace={golden} step={5} reducedMotion />);
    const d = screen.getByTestId('maze-string').getAttribute('d') ?? '';
    expect(d.match(/M/g)).toHaveLength(3);
    // Each earlier tile's dot lands on that tile's own edge, not on another tile along the route.
    const tiles = layoutMaze(golden, 'replay').tiles; // the view the maze renders by default
    const dots = Array.from(document.querySelectorAll('[data-testid="maze-trail"] circle'));
    expect(dots.map((dot) => dot.getAttribute('data-node'))).toEqual(['4caa2012#6', '48796dfc#1']);
    for (const dot of dots) {
      const tile = tiles.get(dot.getAttribute('data-node')!)!;
      const x = Number(dot.getAttribute('cx'));
      const y = Number(dot.getAttribute('cy'));
      expect(x).toBeGreaterThanOrEqual(tile.x);
      expect(x).toBeLessThanOrEqual(tile.x + tile.w);
      expect(y).toBeGreaterThanOrEqual(tile.y);
      expect(y).toBeLessThanOrEqual(tile.y + tile.h);
    }
  });
});
