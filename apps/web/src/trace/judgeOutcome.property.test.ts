import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { recordedOutcome } from './judgeOutcome';
import { RUNS, traceArb } from './traceArbitrary';

// Feature: web-test-hardening, Requirement 6

describe('recordedOutcome properties', () => {
  it('Property 7: completed beats trap beats blocked, and keys come from the deciding replay', () => {
    fc.assert(
      fc.property(traceArb({ findingCount: { min: 0, max: 5 } }), (trace) => {
        const outcome = recordedOutcome(trace);
        const first = (kind: string) => trace.findings.find((finding) => finding.kind === kind);
        const completed = first('completed');
        const trap = first('trap');
        const blocked = first('blocked');

        if (completed !== undefined) {
          expect(outcome).toEqual({ canOrder: true, keys: completed.replay.length, kind: 'completed' });
        } else if (trap !== undefined) {
          expect(outcome).toEqual({ canOrder: false, keys: trap.replay.length, kind: 'trap' });
        } else if (blocked !== undefined) {
          expect(outcome).toEqual({ canOrder: false, keys: null, kind: 'blocked' });
        } else {
          expect(outcome).toEqual({ canOrder: false, keys: null, kind: null });
        }
      }),
      RUNS,
    );
  });
});
