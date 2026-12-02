// @vitest-environment jsdom
import fc from 'fast-check';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook } from '@testing-library/react';
import type { Trace } from '@tabquest/core';
import { toSpeed, useReplay, type Speed } from './useReplay';
import { syntheticTrace } from '../trace/syntheticTrace';
import { RUNS } from '../trace/traceArbitrary';

// Feature: web-test-hardening, Requirement 9

/** One step of the clock at 1x, the value the hook documents. */
const BASE_MS = 900;

function traceOf(steps: number): Trace {
  return syntheticTrace(
    [{ name: 'A' }, { name: 'B' }, { name: 'C' }],
    Array.from({ length: steps }, (_, index) => index % 3),
  );
}

/** Built once: a new trace object on every render would reset the replay each time (its effect keys on the trace). */
const TRACES = Array.from({ length: 9 }, (_, steps) => traceOf(steps));

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('toSpeed', () => {
  it('maps the select values and falls back to 1x', () => {
    expect(toSpeed('0.5')).toBe(0.5);
    expect(toSpeed('2')).toBe(2);
    expect(toSpeed('1')).toBe(1);
    expect(toSpeed('')).toBe(1);
    expect(toSpeed('3')).toBe(1);
  });
});

describe('useReplay', () => {
  it('advances one step per 900 / speed ms while playing and stops on the last step', () => {
    const { result } = renderHook(() => useReplay(TRACES[4]!));
    act(() => result.current.setSpeed(2));
    act(() => result.current.toggle());
    expect(result.current.playing).toBe(true);

    act(() => vi.advanceTimersByTime(BASE_MS / 2 - 1));
    expect(result.current.cursor).toBe(1);
    act(() => vi.advanceTimersByTime(1));
    expect(result.current.cursor).toBe(2);

    // One timeout per step (never an interval): each tick re-renders and schedules the next one.
    for (const expected of [3, 4, 4, 4]) {
      act(() => vi.advanceTimersByTime(BASE_MS / 2));
      expect(result.current.cursor).toBe(expected);
    }
    expect(result.current.playing).toBe(false);
  });

  it('restarts from step 1 when Summon is pressed on the last step', () => {
    const { result } = renderHook(() => useReplay(TRACES[3]!));
    act(() => result.current.goToStep(3));
    act(() => result.current.toggle());
    expect(result.current.cursor).toBe(1);
    expect(result.current.playing).toBe(true);
  });

  it('changes only the interval when the speed changes, never the cursor', () => {
    const { result } = renderHook(() => useReplay(TRACES[6]!));
    act(() => result.current.goToStep(3));
    for (const speed of [0.5, 2, 1] as Speed[]) {
      act(() => result.current.setSpeed(speed));
      expect(result.current.cursor).toBe(3);
      expect(result.current.speed).toBe(speed);
    }
  });

  it('starts a new trace at step 1, paused', () => {
    const { result, rerender } = renderHook(({ trace }) => useReplay(trace), { initialProps: { trace: traceOf(5) } });
    act(() => result.current.goToStep(4));
    act(() => result.current.toggle());
    rerender({ trace: traceOf(2) });
    expect(result.current.cursor).toBe(1);
    expect(result.current.playing).toBe(false);
  });

  it('does nothing on toggle or play without a trace, and keeps the cursor at 1', () => {
    const { result } = renderHook(() => useReplay(null));
    act(() => result.current.toggle());
    act(() => result.current.play());
    act(() => result.current.next());
    act(() => result.current.goToStep(7));
    expect(result.current.playing).toBe(false);
    expect(result.current.cursor).toBe(1);
  });

  it('Property 12: any operation sequence keeps the cursor in range, and manual cues pause', () => {
    type Op =
      | { op: 'next' | 'prev' | 'toggle' | 'play' }
      | { op: 'goToStep'; step: number }
      | { op: 'setSpeed'; speed: Speed }
      | { op: 'tick'; ms: number };
    const opArb: fc.Arbitrary<Op> = fc.oneof(
      fc.record({ op: fc.constantFrom<'next' | 'prev' | 'toggle' | 'play'>('next', 'prev', 'toggle', 'play') }),
      fc.record({
        op: fc.constant<'goToStep'>('goToStep'),
        step: fc.oneof(fc.integer({ min: -5, max: 20 }), fc.constantFrom(Number.NaN, Number.POSITIVE_INFINITY, 2.7)),
      }),
      fc.record({ op: fc.constant<'setSpeed'>('setSpeed'), speed: fc.constantFrom<Speed>(0.5, 1, 2) }),
      fc.record({ op: fc.constant<'tick'>('tick'), ms: fc.integer({ min: 0, max: 4000 }) }),
    );

    fc.assert(
      fc.property(fc.integer({ min: 0, max: 8 }), fc.array(opArb, { maxLength: 15 }), (steps, ops) => {
        const { result, unmount } = renderHook(() => useReplay(steps === 0 ? null : TRACES[steps]!));
        const upper = Math.max(steps, 1);
        try {
          for (const entry of ops) {
            act(() => {
              if (entry.op === 'goToStep') result.current.goToStep(entry.step);
              else if (entry.op === 'setSpeed') result.current.setSpeed(entry.speed);
              else if (entry.op === 'tick') vi.advanceTimersByTime(entry.ms);
              else result.current[entry.op]();
            });
            expect(result.current.cursor).toBeGreaterThanOrEqual(1);
            expect(result.current.cursor).toBeLessThanOrEqual(upper);
            expect(Number.isInteger(result.current.cursor)).toBe(true);
            if (entry.op === 'next' || entry.op === 'prev' || entry.op === 'goToStep') {
              expect(result.current.playing).toBe(false);
            }
          }
        } finally {
          unmount();
        }
      }),
      RUNS,
    );
  });
});
