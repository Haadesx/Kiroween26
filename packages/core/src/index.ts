export * from './types.js';
import type { CoreApi } from './types.js';
import { kiroCore } from './core.js';

// Single switch point for the package: everything downstream (explorer, cli, web) imports `core`
// from here. G-16 removed the temporary stub after pinning its behaviour as fixtures.
export const core: CoreApi = kiroCore;

// URL-aware companion to `core.classify` for callers that hold the trace's macro table (explorer).
// It is deliberately not part of the frozen CoreApi.
export { classifyWithMacros } from './classify.js';
