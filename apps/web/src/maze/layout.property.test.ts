import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { clean, findStartNode, layoutMaze, nodeAtStep, trailNodes, wrapLabel } from './layout';
import { RUNS, traceArb } from '../trace/traceArbitrary';

// Feature: web-test-hardening, Requirement 7

describe('cursor-to-node clamping', () => {
  it('Property 8: nodeAtStep and trailNodes clamp the cursor to the recorded steps', () => {
    fc.assert(
      fc.property(
        traceArb().chain((trace) =>
          fc.record({ trace: fc.constant(trace), step: fc.integer({ min: -3, max: trace.steps.length + 3 }) }),
        ),
        ({ trace, step }) => {
          const n = trace.steps.length;
          const start = findStartNode(trace);

          if (step <= 0 || n === 0) {
            expect(nodeAtStep(trace, step)).toBe(start);
          } else {
            const record = trace.steps[Math.min(step, n) - 1]!;
            const expected = trace.nodes[record.node] === undefined ? start : record.node;
            expect(nodeAtStep(trace, step)).toBe(expected);
          }
          if (step > n) expect(nodeAtStep(trace, step)).toBe(nodeAtStep(trace, n));

          const upTo = Math.min(Math.max(step - 1, 0), n);
          const expectedTrail = trace.steps
            .slice(0, upTo)
            .map((record) => record.node)
            .filter((node) => trace.nodes[node] !== undefined);
          expect(trailNodes(trace, step)).toEqual(expectedTrail);
        },
      ),
      RUNS,
    );
  });
});

describe('wrapLabel', () => {
  const wordArb = fc.string({ minLength: 1, maxLength: 24 }).map((word) => word.replace(/\s/g, 'x'));
  const valueArb = fc.oneof(
    fc.array(wordArb, { maxLength: 10 }).map((words) => words.join(' ')),
    fc.string({ maxLength: 80 }),
  );

  it('Property 9: lines stay within the width and line count, and an un-ellipsised result loses nothing', () => {
    fc.assert(
      fc.property(
        valueArb,
        fc.integer({ min: 2, max: 30 }),
        fc.integer({ min: 1, max: 12 }),
        (value, maxChars, maxLines) => {
          const lines = wrapLabel(value, maxChars, maxLines);
          expect(lines.length).toBeGreaterThanOrEqual(1);
          expect(lines.length).toBeLessThanOrEqual(maxLines);
          for (const line of lines) expect(line.length).toBeLessThanOrEqual(maxChars);
          if (!lines.some((line) => line.includes('…'))) expect(lines.join(' ')).toBe(clean(value));
        },
      ),
      RUNS,
    );
  });
});

describe('layoutMaze coverage', () => {
  it('Property 10: tiles and folded entries partition the nodes, every step is drawn, and boxes nest', () => {
    fc.assert(
      fc.property(traceArb(), (trace) => {
        const layout = layoutMaze(trace);
        const tiled = layout.rooms.flatMap((room) => room.tiles.map((tile) => tile.node));
        const folded = layout.rooms.flatMap((room) => room.folded.map((entry) => entry.node));

        expect([...tiled, ...folded].sort()).toEqual(Object.keys(trace.nodes).sort());
        expect(new Set([...tiled, ...folded]).size).toBe(tiled.length + folded.length);
        expect([...layout.tiles.keys()].sort()).toEqual([...tiled].sort());

        for (const step of trace.steps) {
          if (trace.nodes[step.node] !== undefined) expect(layout.tiles.has(step.node)).toBe(true);
        }

        for (const room of layout.rooms) {
          expect(room.x).toBeGreaterThanOrEqual(0);
          expect(room.y).toBeGreaterThanOrEqual(0);
          expect(room.x + room.w).toBeLessThanOrEqual(layout.width);
          expect(room.y + room.h).toBeLessThanOrEqual(layout.height);
          for (const tile of room.tiles) {
            expect(tile.x).toBeGreaterThanOrEqual(room.x);
            expect(tile.y).toBeGreaterThanOrEqual(room.y);
            expect(tile.x + tile.w).toBeLessThanOrEqual(room.x + room.w);
            expect(tile.y + tile.h).toBeLessThanOrEqual(room.y + room.h);
            expect(tile.title.trim()).not.toBe('');
          }
        }

        const again = layoutMaze(trace);
        expect(again.rooms).toEqual(layout.rooms);
        expect(again.width).toBe(layout.width);
        expect(again.height).toBe(layout.height);
      }),
      RUNS,
    );
  });
});
