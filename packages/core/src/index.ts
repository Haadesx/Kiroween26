export * from './types.js';
import type { CoreApi } from './types.js';
import { stubCore } from './stub.js';

// The single switch point between implementations: G-16 points this at the Kiro-authored core
// and deletes stub.ts. Everything downstream (explorer, cli, web) imports `core` from here.
export const core: CoreApi = stubCore;
