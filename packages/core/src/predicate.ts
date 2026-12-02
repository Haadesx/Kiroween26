import type { Predicate, PredicateContext } from './types.js';

// `urlMatches` builds a RegExp per call on purpose: a typo in a task file must fail loudly at
// load (the constructor throws with the pattern in the message), never silently never match.
export function evaluate(p: Predicate, ctx: PredicateContext): boolean {
  switch (p.type) {
    case 'textVisible':
      return ctx.visibleText.includes(p.text);
    case 'urlMatches':
      return new RegExp(p.pattern).test(ctx.url);
    case 'focused':
      return ctx.focus.role === p.role && ctx.focus.name === p.name;
    case 'all':
      return p.of.every((child) => evaluate(child, ctx));
    case 'any':
      return p.of.some((child) => evaluate(child, ctx));
  }
}
