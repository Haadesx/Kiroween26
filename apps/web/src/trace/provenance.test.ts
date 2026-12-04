import { describe, expect, it } from 'vitest';
import { provenanceLine } from './provenance';
import { syntheticTrace } from './syntheticTrace';

// Feature: web-test-hardening, Requirement 14.3

describe('provenanceLine', () => {
  const trace = syntheticTrace([{ name: 'A' }, { name: 'B' }, { name: 'C' }]);

  it('says a recorded run was made in a real browser, with its date and press count', () => {
    expect(provenanceLine({ trace: { ...trace, browser: 'chromium 141' }, source: 'golden' })).toBe(
      'Recorded on 2 Dec 2026 in a real browser; 3 key presses tried.',
    );
  });

  it('never claims a recording for a hand-written sample', () => {
    const line = provenanceLine({ trace, source: 'sample' });
    expect(line).toBe('Recorded on 2 Dec 2026 from a hand-written sample, not from our automated test yet.');
    expect(line).not.toContain('real browser');
  });

  it('says a real-library recording was made locally, not by our automated test', () => {
    const line = provenanceLine({ trace: { ...trace, browser: 'chromium 159' }, source: 'real-world' });
    expect(line).toContain('on a local copy of the published library');
    expect(line).toContain('in a real browser');
    expect(line).not.toContain('from our automated test');
  });
});
