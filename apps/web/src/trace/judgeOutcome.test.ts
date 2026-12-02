import { describe, expect, it } from 'vitest';
import type { Trace } from '@tabquest/core';
import { recordedOutcome } from './judgeOutcome';
import cursedGolden from '../../../../traces/golden/cursed-checkout.trace.json';
import fixedGolden from '../../../../traces/golden/cursed-checkout-fixed.trace.json';

const cursed = cursedGolden as Trace;
const fixed = fixedGolden as Trace;

describe('recordedOutcome', () => {
  it('says the keyboard cannot finish the cursed checkout, with the keys to the trap', () => {
    expect(recordedOutcome(cursed)).toEqual({ canOrder: false, keys: 2, kind: 'trap' });
  });

  it('says the fixed checkout completes, with the keys it took', () => {
    expect(recordedOutcome(fixed)).toEqual({ canOrder: true, keys: 7, kind: 'completed' });
  });

  it('falls back to a blocked goal, which has no keyboard route to count', () => {
    const blockedOnly = {
      ...cursed,
      findings: cursed.findings.filter((finding) => finding.kind !== 'trap'),
    } as Trace;

    expect(recordedOutcome(blockedOnly)).toEqual({ canOrder: false, keys: null, kind: 'blocked' });
  });

  it('knows nothing about a task with no trace', () => {
    expect(recordedOutcome(null)).toEqual({ canOrder: false, keys: null, kind: null });
  });
});
