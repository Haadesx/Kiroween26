// The one URL rule every environment shares: a repo-relative task path resolves UNDER the base
// path, so the same task file works locally, in CI and on a deployed prefix.
import { describe, expect, it } from 'vitest';
import { baseUrlFrom, DEFAULT_BASE_URL, resolveTaskUrl } from './url.js';

describe('resolveTaskUrl', () => {
  it('joins a root-relative task path onto a bare origin', () => {
    expect(resolveTaskUrl('/cursed-checkout/', 'http://localhost:4173/')).toBe(
      'http://localhost:4173/cursed-checkout/',
    );
  });

  it('keeps the query string', () => {
    expect(resolveTaskUrl('/cursed-checkout/?fixed=1', 'http://localhost:4173/')).toBe(
      'http://localhost:4173/cursed-checkout/?fixed=1',
    );
  });

  it('stays under a deployed base path', () => {
    expect(resolveTaskUrl('/cursed-checkout/?fixed=1', 'http://localhost:4173/Kiroween26/fixtures/')).toBe(
      'http://localhost:4173/Kiroween26/fixtures/cursed-checkout/?fixed=1',
    );
  });

  it('adds the missing trailing slash instead of treating the base as a file', () => {
    expect(resolveTaskUrl('/cursed-checkout/', 'https://haadesx.github.io/Kiroween26/fixtures')).toBe(
      'https://haadesx.github.io/Kiroween26/fixtures/cursed-checkout/',
    );
  });

  it('leaves an already-absolute startUrl alone, so hand-written traces stay replayable', () => {
    expect(resolveTaskUrl('http://example.test/other/', 'http://localhost:4173/')).toBe('http://example.test/other/');
  });

  it('accepts a task path without a leading slash', () => {
    expect(resolveTaskUrl('haunted-settings/', 'http://localhost:4173/')).toBe(
      'http://localhost:4173/haunted-settings/',
    );
  });
});

describe('baseUrlFrom', () => {
  it('prefers --base-url, then the environment, then the local fixture server', () => {
    expect(baseUrlFrom({ cliValue: 'http://cli.test/', env: { TABQUEST_BASE_URL: 'http://env.test/' } })).toBe(
      'http://cli.test/',
    );
    expect(baseUrlFrom({ env: { TABQUEST_BASE_URL: 'http://env.test/' } })).toBe('http://env.test/');
    expect(baseUrlFrom({ env: {} })).toBe(DEFAULT_BASE_URL);
    expect(DEFAULT_BASE_URL).toBe('http://localhost:4173/');
  });
});
