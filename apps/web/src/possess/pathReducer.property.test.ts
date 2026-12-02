import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { FocusStop } from './describe';
import { addStop, EMPTY_PATH, PATH_LIMIT, type PathState } from './pathReducer';
import { RUNS } from '../trace/traceArbitrary';

// Feature: web-test-hardening, Requirement 12.1

const stopArb: fc.Arbitrary<FocusStop> = fc.record({
  role: fc.constantFrom('button', 'textbox', 'link'),
  name: fc.constantFrom('Email', 'Join', 'Checkout'),
  inDialog: fc.constantFrom<string | null>(null, 'Join the Coven', 'Choose your familiar'),
});

describe('addStop properties', () => {
  it('Property 13: the path is bounded, never mutates earlier states, and only names the dialog focus is in', () => {
    fc.assert(
      fc.property(fc.array(stopArb, { maxLength: 30 }), (stops) => {
        const states: PathState[] = [EMPTY_PATH];
        const snapshots: string[] = [JSON.stringify(EMPTY_PATH)];
        for (const stop of stops) {
          const next = addStop(states[states.length - 1]!, stop);
          states.push(next);
          snapshots.push(JSON.stringify(next));
        }
        // Earlier states are untouched by later additions.
        states.forEach((state, index) => expect(JSON.stringify(state)).toBe(snapshots[index]));

        const last = states[states.length - 1]!;
        expect(last.stops).toHaveLength(Math.min(stops.length, PATH_LIMIT));
        expect(last.stops).toEqual(stops.slice(0, PATH_LIMIT));

        for (const state of states) {
          const tail = state.stops[state.stops.length - 1];
          if (state.stuckDialog !== null) expect(tail?.inDialog).toBe(state.stuckDialog);
          if (tail === undefined || tail.inDialog === null) expect(state.stuckDialog).toBeNull();
        }
      }),
      RUNS,
    );
  });

  it('stops growing at PATH_LIMIT for any stop', () => {
    fc.assert(
      fc.property(stopArb, (stop) => {
        let state = EMPTY_PATH;
        for (let index = 0; index < PATH_LIMIT + 3; index += 1) state = addStop(state, stop);
        expect(state.stops).toHaveLength(PATH_LIMIT);
      }),
      { numRuns: 200 },
    );
  });
});
