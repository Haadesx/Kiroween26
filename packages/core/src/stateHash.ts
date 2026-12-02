import type { DomSignature, MacroId } from './types.js';

// FNV-1a, 32-bit. The stub's wire format is JSON.stringify of the four fields, so traces recorded
// before G-16 hash to the same macro IDs and stay interpretable.
function fnv1a(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

export function stateHash(sig: DomSignature): MacroId {
  return fnv1a(JSON.stringify([sig.url, sig.openDialogs, sig.expanded, sig.focusableHash]));
}
