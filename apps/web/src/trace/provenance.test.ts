import { describe, expect, it } from 'vitest';
import { provenanceLine } from './provenance';
import { syntheticTrace } from './syntheticTrace';

// Feature: web-test-hardening, Requirement 14.3

describe('provenanceLine', () => {
  const trace = syntheticTrace([{ name: 'A' }, { name: 'B' }, { name: 'C' }]);

  it('names real Playwright in CI, the browser and the press count for a golden trace', () => {
    expect(provenanceLine({ trace: { ...trace, browser: 'chromium 141' }, source: 'golden' })).toBe(
      'Recorded 2026-12-02 by real Playwright in CI (chromium 141); 3 key presses mapped.',
    );
  });

  it('never claims a CI recording for a hand-written sample', () => {
    const line = provenanceLine({ trace, source: 'sample' });
    expect(line).toBe('Recorded 2026-12-02 from a hand-written sample, not yet a CI recording.');
    expect(line).not.toContain('real Playwright');
  });

  it('says a real-library recording was made locally, never in CI', () => {
    const line = provenanceLine({ trace: { ...trace, browser: 'chromium 159' }, source: 'real-world' });
    expect(line).toContain('on a local copy of the published library (chromium 159), not in CI');
    expect(line).not.toContain('Playwright in CI');
  });
});
