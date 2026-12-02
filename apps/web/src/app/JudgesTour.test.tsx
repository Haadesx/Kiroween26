// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { JudgesTour } from './JudgesTour';
import { tourFacts, type TourFacts } from '../trace/tourFacts';
import cursedGolden from '../../../../traces/golden/cursed-checkout.trace.json';
import type { Trace } from '@tabquest/core';

afterEach(cleanup);

const GOLDEN_TRAP: TourFacts = {
  trapContainer: 'Join the Coven',
  enterStep: 2,
  escapeStep: 5,
  escapeName: 'Email',
};

function renderTour(fixedTraceBundled: boolean, trap: TourFacts | null = GOLDEN_TRAP) {
  render(
    <JudgesTour
      repoUrl="https://example.test/repo"
      fixturesUrl="/fixtures/"
      fixedTraceBundled={fixedTraceBundled}
      trap={trap}
    />,
  );
  const items = screen.getAllByRole('listitem');
  return { last: items[items.length - 1]?.textContent ?? '', trap: items[2]?.textContent ?? '' };
}

describe('JudgesTour', () => {
  it('promises the fixed replay only when a fixed trace is bundled', () => {
    const { last } = renderTour(true);

    expect(last).toContain('replay the fixed recording');
    expect(last).not.toContain('not bundled');
  });

  it('says the fixed recording is missing instead of promising it', () => {
    const { last } = renderTour(false);

    expect(last).toContain('not bundled in this build');
    expect(last).not.toContain('replay the fixed recording');
  });

  it('quotes the step numbers the bundled trace actually has', () => {
    const { trap } = renderTour(true);

    expect(trap).toContain('At step 2 focus enters the');
    expect(trap).toContain('Join the Coven');
    expect(trap).toContain('the Escape at step 5 leaves focus on');
    expect(trap).toContain('Email');
    expect(trap).not.toContain('step 6');
  });

  it('quotes no numbers when the trace has no trap to point at', () => {
    const { trap } = renderTour(true, null);

    expect(trap).toContain('Somewhere in the replay focus enters the');
    expect(trap).not.toMatch(/step \d/i);
  });

  it('drops the Escape clause when no Escape stays inside the dialog', () => {
    const { trap } = renderTour(true, { ...GOLDEN_TRAP, escapeStep: null, escapeName: null });

    expect(trap).toContain('At step 2 focus enters the');
    expect(trap).not.toContain('the Escape at step');
  });
});

describe('JudgesTour against the bundled golden trace', () => {
  it('quotes the numbers the shipped recording actually has', () => {
    const facts = tourFacts(cursedGolden as Trace);
    expect(facts).not.toBeNull();

    render(<JudgesTour repoUrl="https://example.test/repo" fixturesUrl="/fixtures/" fixedTraceBundled trap={facts} />);

    const trapItem = screen.getAllByRole('listitem')[2]?.textContent ?? '';
    expect(trapItem).toContain('At step 2 focus enters the');
    expect(trapItem).toContain('the Escape at step 5 leaves focus on');
    expect(trapItem).not.toMatch(/step 6/);
  });
});
