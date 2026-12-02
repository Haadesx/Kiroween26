export * from './types.js';
import type { CoreApi } from './types.js';
import { kiroCore } from './core.js';

// Single switch point for the package: everything downstream (explorer, cli, web) imports `core`
// from here. G-16 removed the temporary stub after pinning its behaviour as fixtures.
export const core: CoreApi = kiroCore;
