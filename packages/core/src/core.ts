import type { CoreApi } from './types.js';
import { stateHash } from './stateHash.js';
import { buildGraph } from './graph.js';
import { scc } from './scc.js';
import { classify } from './classify.js';
import { evaluate } from './predicate.js';
import { shortestReplay } from './replayPlan.js';

// Plain object, no class, no module state, no cache: core is a pure function of its inputs.
// `index.ts` points at this in G-16; the name keeps the spec's wording.
export const kiroCore = { stateHash, buildGraph, scc, classify, evaluate, shortestReplay } satisfies CoreApi;
