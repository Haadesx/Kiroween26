import { describe, expect, it } from 'vitest';
import type { Trace } from '@tabquest/core';
import { tourFacts } from './tourFacts';
import { syntheticTrace } from './syntheticTrace';
import cursedGolden from '../../../../traces/golden/cursed-checkout.trace.json';
import fixedGolden from '../../../../traces/golden/cursed-checkout-fixed.trace.json';

const cursed = cursedGolden as Trace;
const fixed = fixedGolden as Trace;

describe('tourFacts', () => {
  it('reads the trap entry and the Escape that stays inside from the golden cursed trace', () => {
    expect(tourFacts(cursed)).toEqual({
      trapContainer: 'Join the Coven',
      enterStep: 2,
      escapeStep: 5,
      escapeName: 'Email',
    });
  });

  it('returns null when the recording has no trap finding', () => {
    expect(tourFacts(fixed)).toBeNull();
    expect(tourFacts(null)).toBeNull();
  });

  it('reports no Escape step when the trace has no Escape inside the dialog', () => {
    const trace = syntheticTrace([
      {
        name: 'Email',
        role: 'textbox',
        inDialog: 'Join the Coven',
        visibleFocus: true,
      },
    ]);
    trace.findings = [
      {
        kind: 'trap',
        nodes: ['synthetic#0'],
        container: 'Join the Coven',
        replay: ['Enter'],
        explanation: 'trap',
      },
    ];

    expect(tourFacts(trace)).toEqual({
      trapContainer: 'Join the Coven',
      enterStep: 1,
      escapeStep: null,
      escapeName: null,
    });
  });

  it('falls back to the trap nodes when the finding names no container', () => {
    const trace = syntheticTrace([{ name: 'Loose control', visibleFocus: true }]);
    trace.findings = [
      { kind: 'trap', nodes: ['synthetic#0'], container: null, replay: [], explanation: 'trap without a container' },
    ];

    expect(tourFacts(trace)).toEqual({
      trapContainer: 'the dialog',
      enterStep: 1,
      escapeStep: null,
      escapeName: null,
    });
  });
});
