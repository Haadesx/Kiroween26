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
});
