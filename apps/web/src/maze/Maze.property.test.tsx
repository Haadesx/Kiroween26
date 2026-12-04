// @vitest-environment jsdom
import fc from 'fast-check';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Maze } from './Maze';
import { nodeAtStep } from './layout';
import { RUNS, traceArb } from '../trace/traceArbitrary';

// Feature: web-test-hardening, Requirement 8.1, 8.2

afterEach(cleanup);

describe('Maze properties', () => {
  it('Property 11: the drawing is described, every node has a title, and the wisp sits on the cursor node', () => {
    fc.assert(
      fc.property(
        traceArb().chain((trace) =>
          fc.record({
            trace: fc.constant(trace),
            step: fc.integer({ min: 0, max: trace.steps.length + 1 }),
            reducedMotion: fc.boolean(),
          }),
        ),
        ({ trace, step, reducedMotion }) => {
          const { unmount } = render(<Maze trace={trace} step={step} reducedMotion={reducedMotion} />);
          try {
            const expectedNode = nodeAtStep(trace, step);
            const wispBefore = screen.getByTestId('wisp');
            expect(wispBefore.getAttribute('data-node')).toBe(expectedNode);
            expect(wispBefore.getAttribute('data-animated')).toBe(reducedMotion ? 'false' : 'true');

            fireEvent.click(screen.getByTestId('maze-full-graph-toggle'));
            const svg = screen.getByTestId('maze-svg');
            expect(svg.getAttribute('role')).toBe('img');
            expect(svg.getAttribute('aria-labelledby')).toBe('maze-title');
            expect(svg.getAttribute('aria-describedby')).toBe('trace-list');
            expect(svg.querySelector('title#maze-title')?.textContent?.trim()).not.toBe('');

            for (const node of Object.keys(trace.nodes)) {
              const drawn = svg.querySelector(
                `[data-testid="maze-tile"][data-node="${node}"], [data-testid="maze-folded-node"][data-node="${node}"]`,
              );
              expect(drawn, `node ${node} is drawn`).not.toBeNull();
              expect(drawn?.querySelector('title')?.textContent?.trim(), `node ${node} has a title`).toBeTruthy();
            }

            expect(screen.getByTestId('wisp').getAttribute('data-node')).toBe(expectedNode);
          } finally {
            unmount();
          }
        },
      ),
      RUNS,
    );
    // 200 full Maze renders under jsdom take more than vitest's 5 s default on the CI runner.
  }, 60_000);

  // Feature: maze-copy, Requirement 1.1-1.4. The reference is the DOM, not the set the component uses.
  it('Property 12: the viewport label says what is hidden behind Show the whole map, and never claims every room while it is', () => {
    fc.assert(
      fc.property(
        traceArb().chain((trace) =>
          fc.record({ trace: fc.constant(trace), step: fc.integer({ min: 0, max: trace.steps.length + 1 }) }),
        ),
        ({ trace, step }) => {
          const { unmount } = render(<Maze trace={trace} step={step} reducedMotion />);
          try {
            const viewport = screen.getByTestId('maze-viewport');
            const drawnTiles = () =>
              new Set(
                [...viewport.querySelectorAll('[data-testid="maze-tile"]')].map((tile) =>
                  tile.getAttribute('data-node'),
                ),
              );
            const rooms = () => viewport.querySelectorAll('[data-testid="maze-room"]').length;
            const drawn = drawnTiles();
            const collapsed = viewport.getAttribute('aria-label') ?? '';
            expect(collapsed).toMatch(new RegExp(`^Map, ${rooms()} of \\d+ rooms?\\.`));
            fireEvent.click(screen.getByTestId('maze-full-graph-toggle'));
            const drawnFull = drawnTiles();
            // What the toggle really draws, from the DOM before and after it: the rest stays folded.
            const reveal = Object.keys(trace.nodes).filter((node) => !drawn.has(node) && drawnFull.has(node)).length;
            const folded = Object.keys(trace.nodes).filter((node) => !drawnFull.has(node)).length;
            const noun = (n: number) => `${n} place${n === 1 ? '' : 's'} the keyboard reaches`;
            if (reveal > 0 && folded === 0) {
              expect(collapsed).toContain(
                `${noun(reveal)} ${reveal === 1 ? 'is' : 'are'} not drawn; press Show the whole map to draw`,
              );
            } else if (reveal > 0) {
              expect(collapsed).toContain(
                `${noun(reveal + folded)} ${reveal + folded === 1 ? 'is' : 'are'} not drawn;`,
              );
              expect(collapsed).toContain(
                `press Show the whole map to draw ${reveal} of them. The other ${folded} stay folded into summaries.`,
              );
            } else if (folded > 0) {
              expect(collapsed).toContain(
                `${noun(folded)} ${folded === 1 ? 'is' : 'are'} folded into summaries and not drawn;`,
              );
              expect(collapsed).not.toContain('press Show the whole map to draw');
            }
            if (reveal + folded > 0) {
              expect(collapsed).toContain('Show the whole map');
              expect(collapsed).not.toContain('every room');
            } else {
              expect(collapsed).toContain('every room');
            }
            // The label never promises that the toggle draws folded positions. Scoped to the promise:
            // the folded-only label legitimately says "Show the whole map does not draw them."
            if (folded > 0) expect(collapsed).not.toMatch(/press Show the whole map to draw (them|it)\./);
            const full = viewport.getAttribute('aria-label') ?? '';
            expect(full).toContain('every room');
            expect(full).not.toContain('not drawn');
            expect(full).toMatch(new RegExp(`^Map, ${rooms()} of ${rooms()} rooms?\\.`));
            // The positions still omitted after the toggle are the folded ones, each with a title.
            expect(viewport.querySelectorAll('[data-testid="maze-folded-node"]').length).toBe(folded);
          } finally {
            unmount();
          }
        },
      ),
      RUNS,
    );
  }, 60_000);

  // Feature: maze-copy, Requirement 2.2: "no exit" is the trap's wording only.
  it('Property 13: the maze says "no exit" only when the trace has a trap', () => {
    fc.assert(
      fc.property(traceArb(), (trace) => {
        const { unmount } = render(<Maze trace={trace} step={0} reducedMotion />);
        try {
          fireEvent.click(screen.getByTestId('maze-full-graph-toggle'));
          const text = screen.getByTestId('maze-svg').textContent ?? '';
          if (/no (keyboard )?exit/i.test(text)) {
            expect(trace.findings.map((finding) => finding.kind)).toContain('trap');
          }
        } finally {
          unmount();
        }
      }),
      RUNS,
    );
  }, 60_000);
});
