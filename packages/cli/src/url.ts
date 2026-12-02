// The CLI's view of a task URL. `TaskSpec.startUrl` is repo-relative (GOAL Decision 2026-12-02),
// so it must resolve UNDER a base path — `new URL('/cursed-checkout/', base)` would drop a
// deployed prefix such as `/Kiroween26/fixtures/`.
export const DEFAULT_BASE_URL = 'http://localhost:4173/';

/**
 * Join a repo-relative task path onto a base URL, keeping any query string (`?fixed=1`).
 * An already-absolute `startUrl` is returned unchanged, so hand-written traces still replay.
 */
export function resolveTaskUrl(startUrl: string, baseUrl: string): string {
  const base = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  return new URL(startUrl.replace(/^\//, ''), base).toString();
}

/** Base URL for a run: `--base-url`, else TABQUEST_BASE_URL, else the local fixture server. */
export function baseUrlFrom(options: { cliValue?: string; env: Record<string, string | undefined> }): string {
  const fromEnv = options.env.TABQUEST_BASE_URL;
  if (options.cliValue !== undefined) return options.cliValue;
  return fromEnv !== undefined && fromEnv !== '' ? fromEnv : DEFAULT_BASE_URL;
}
