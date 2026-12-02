// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { JudgesTour } from './JudgesTour';

afterEach(cleanup);

function renderTour(fixedTraceBundled: boolean) {
  render(
    <JudgesTour repoUrl="https://example.test/repo" fixturesUrl="/fixtures/" fixedTraceBundled={fixedTraceBundled} />,
  );
  const items = screen.getAllByRole('listitem');
  return items[items.length - 1]?.textContent ?? '';
}

describe('JudgesTour', () => {
  it('promises the fixed replay only when a fixed trace is bundled', () => {
    const bundled = renderTour(true);

    expect(bundled).toContain('replay the fixed recording');
    expect(bundled).not.toContain('not bundled');
  });

  it('says the fixed recording is missing instead of promising it', () => {
    const missing = renderTour(false);

    expect(missing).toContain('not bundled in this build');
    expect(missing).not.toContain('replay the fixed recording');
  });
});
