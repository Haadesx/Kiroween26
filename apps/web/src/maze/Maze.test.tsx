// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import type { Trace } from '@tabquest/core';
import { Maze } from './Maze';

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
    expect(svg.textContent).toContain('Warded loop — Esc door');
    expect(svg.textContent).toContain('Completed: lantern path to the exit');
    expect(svg.textContent).toContain('Focus lost: no visible focus');
    for (const marker of markers) {
      expect(marker.querySelector('title')?.textContent?.trim().length).toBeGreaterThan(0);
    }

    // Decorations the text labels point at: a warded circle with an Esc door, lanterns and an exit
    // door, a fog patch, and the trap's carved rune.
    const loop = Array.from(svg.querySelectorAll('[data-testid="finding-decor"][data-kind="intentional-loop"]'));
    expect(loop.some((group) => group.querySelector('ellipse') !== null)).toBe(true);
    expect(loop.map((group) => group.textContent).join(' ')).toContain('Esc');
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
