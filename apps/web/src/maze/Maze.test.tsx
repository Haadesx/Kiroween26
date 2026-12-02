// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import type { Trace } from '@tabquest/core';
import { Maze } from './Maze';
import { layoutMaze } from './layout';

import sampleJson from '../../../../traces/sample/cursed.sample.trace.json';
// The fixture predates the generated types: `key` widens to string in JSON inference.
const sample = sampleJson as unknown as Trace;

afterEach(() => {
  cleanup();
});

function renderMaze(step: number, reducedMotion = false) {
  const view = render(<Maze trace={sample} step={step} reducedMotion={reducedMotion} />);
  return { ...view, svg: screen.getByTestId('maze-svg') };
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
    expect(title?.textContent).toContain('8 focus positions');
    expect(title?.textContent).toContain('keyboard trap');
    expect(title?.textContent).toContain('blocked goal');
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
    expect(blocked?.querySelector('title')?.textContent).toContain('Goal unreachable');
    expect(blocked?.textContent).toContain('Goal unreachable');
    expect(blocked?.textContent).toContain('no keyboard route from the page start');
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
    expect(svg.textContent).toContain('Warded loop — keyboard exit');
    const loopDecor = Array.from(svg.querySelectorAll('[data-testid="finding-decor"][data-kind="intentional-loop"]'));
    expect(loopDecor.map((group) => group.textContent).join(' ')).toContain('exit');
    expect(svg.textContent).toContain('Completed: lantern path to the exit');
    expect(svg.textContent).toContain('Focus lost: no visible focus');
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
    expect(tile?.querySelector('title')?.textContent).toContain('no visible focus indicator');
    expect(svg.querySelector('#maze-title')?.textContent).toContain('1 with no visible focus indicator');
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

describe('warded loop exits', () => {
  it('shows an Esc door when Escape is the edge that leaves', () => {
    render(<Maze trace={loopFixture('Escape')} step={1} reducedMotion />);
    const svg = screen.getByTestId('maze-svg');
    const marker = svg.querySelector('[data-testid="finding-marker"][data-kind="intentional-loop"]');

    expect(marker?.getAttribute('data-label')).toBe('Warded loop — Esc door');
    expect(marker?.querySelector('title')?.textContent).toContain('Escape leaves it');
    const decor = Array.from(svg.querySelectorAll('[data-testid="finding-decor"][data-kind="intentional-loop"]'));
    expect(decor.map((group) => group.textContent).join(' ')).toContain('Esc');
  });

  it('shows the Enter glyph when Enter on a button is what leaves', () => {
    render(<Maze trace={loopFixture('Enter', 'button')} step={1} reducedMotion />);
    const svg = screen.getByTestId('maze-svg');
    const marker = svg.querySelector('[data-testid="finding-marker"][data-kind="intentional-loop"]');

    expect(marker?.getAttribute('data-label')).toBe('Warded loop — Enter door');
    expect(marker?.querySelector('title')?.textContent).toContain('Enter leaves it');
    const decor = Array.from(svg.querySelectorAll('[data-testid="finding-decor"][data-kind="intentional-loop"]'));
    expect(decor.map((group) => group.textContent).join(' ')).toContain('⏎');
  });

  it('stays neutral when Enter on a textbox is not a real exit', () => {
    render(<Maze trace={loopFixture('Enter', 'textbox')} step={1} reducedMotion />);
    const svg = screen.getByTestId('maze-svg');
    const marker = svg.querySelector('[data-testid="finding-marker"][data-kind="intentional-loop"]');

    expect(marker?.getAttribute('data-label')).toBe('Warded loop — keyboard exit');
    expect(marker?.querySelector('title')?.textContent).toContain('shows a keyboard exit');
  });

  it('counts every proven exit instead of naming one', () => {
    const trace = loopFixture('Escape');
    const second = loopFixture('Space');
    const both: Trace = {
      ...trace,
      edges: [...trace.edges, ...second.edges.filter((edge) => edge.key === 'Space')],
    };
    render(<Maze trace={both} step={1} reducedMotion />);
    const svg = screen.getByTestId('maze-svg');
    const marker = svg.querySelector('[data-testid="finding-marker"][data-kind="intentional-loop"]');

    expect(marker?.getAttribute('data-label')).toBe('Warded loop — 2 exits');
    expect(marker?.querySelector('title')?.textContent).toContain('Escape, Space');
  });
});

describe('scaling to real traces', () => {
  it('wraps the drawing in a focusable scroll viewport and never shrinks the type', () => {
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
    const svg = screen.getByTestId('maze-svg');
    const room = svg.querySelector('[data-testid="maze-room"]');

    expect(room?.getAttribute('data-variants')).toBe('2');
    expect(room?.getAttribute('data-folded')).toBe('2');
    expect(svg.querySelectorAll('[data-testid="maze-variant"]')).toHaveLength(2);
    expect(svg.querySelectorAll('[data-testid="maze-variant"]')[0]?.getAttribute('data-visited')).toBe('true');
    expect(svg.querySelectorAll('[data-testid="maze-variant"]')[1]?.getAttribute('data-visited')).toBe('false');

    const folded = svg.querySelector('[data-testid="maze-folded"]');
    expect(folded?.textContent).toContain('+2 variants');
    expect(folded?.querySelector('title')?.textContent).toContain('2 near-duplicate');
    expect(svg.querySelector('#maze-title')?.textContent).toContain('2 near-duplicate variants folded');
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
    expect(folded?.querySelector('desc')?.textContent).toContain('Folded focus positions');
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
