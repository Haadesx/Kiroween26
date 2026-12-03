import type { DomSignature, FocusSnapshot } from '@tabquest/core';

export type PageCommand =
  | { kind: 'install'; logFocus: boolean }
  | { kind: 'snapshot' }
  | { kind: 'signature' }
  | { kind: 'text' }
  | { kind: 'log' }
  | { kind: 'state' };

export type PageResult =
  | { kind: 'install' }
  | { kind: 'snapshot'; focus: FocusSnapshot }
  | { kind: 'signature'; signature: DomSignature }
  | { kind: 'text'; text: string }
  | { kind: 'state'; signature: DomSignature; text: string; timeOrigin: number; bodyOrigin: string | null }
  | { kind: 'log'; log: string[] };

/**
 * `window` extras the recorder owns: the focus log and the way to detach its listener again.
 * Types only — the function below ships to the page as source.
 */
interface FocusLogWindow {
  __tq?: string[];
  __tqUnbind?: () => void;
  __tqBodyOrigin?: string | null;
}

/** role+name index for one snapshot/signature, built on first use and then reused. */
interface SelectorNames {
  byKey: Map<string, Element[]> | null;
}

/**
 * The browser half of the recorder: selector, role, accessible name, tabbable detection, the FNV-1a
 * hash and the `focusin` install all live in this one function.
 *
 * Playwright ships it to the page as source, so it must not touch module scope — no imports at
 * runtime, no shared constants. Keeping it in one body is what stops the focus-log listener (which
 * has to compute selectors long after `install` returned) from drifting away from snapshotFocus.
 */
export function pageRuntime(cmd: PageCommand): PageResult {
  const TABBABLE =
    'a[href], area[href], button, input, select, textarea, iframe, summary, audio[controls], video[controls], [contenteditable]:not([contenteditable="false"]), [tabindex]';
  const DIALOG = 'dialog:modal, [role="dialog"][aria-modal="true"]';

  const collapse = (s: string): string => s.replace(/\s+/g, ' ').trim();
  // Attribute values go inside double quotes, so only quotes and backslashes need escaping.
  const escValue = (v: string): string => v.replace(/["\\]/g, '\\$&');

  function qsa(sel: string): Element[] {
    try {
      return Array.from(document.querySelectorAll(sel));
    } catch {
      return []; // invalid selector (exotic id) — callers treat that as "not unique"
    }
  }

  function isUnique(el: Element, sel: string): boolean {
    const hits = qsa(sel);
    return hits.length === 1 && hits[0] === el;
  }

  function labelText(el: Element): string {
    const id = el.getAttribute('id');
    if (id) {
      const explicit = document.querySelector(`label[for="${escValue(id)}"]`);
      const text = explicit ? collapse(explicit.textContent ?? '') : '';
      if (text) return text;
    }
    const wrapped = el.closest('label');
    return wrapped ? collapse(wrapped.textContent ?? '') : '';
  }

  // Deliberately the simplified ladder from the brief, not full W3C accname.
  function accName(el: Element): string {
    const ids = el.getAttribute('aria-labelledby');
    if (ids) {
      const named = ids
        .split(/\s+/)
        .filter(Boolean)
        .map((id) => document.getElementById(id)?.textContent ?? '')
        .join(' ');
      const text = collapse(named);
      if (text) return text;
    }
    const ariaLabel = collapse(el.getAttribute('aria-label') ?? '');
    if (ariaLabel) return ariaLabel;
    const label = labelText(el);
    if (label) return label;
    for (const attr of ['alt', 'title', 'placeholder']) {
      const value = collapse(el.getAttribute(attr) ?? '');
      if (value) return value;
    }
    return collapse(el.textContent ?? '');
  }

  function roleOf(el: Element): string | null {
    const explicit = (el.getAttribute('role') ?? '').trim().split(/\s+/)[0];
    if (explicit) return explicit;
    const tag = el.tagName.toLowerCase();
    if (tag === 'a' || tag === 'area') return el.hasAttribute('href') ? 'link' : null;
    if (tag === 'button' || tag === 'summary') return 'button';
    if (tag === 'textarea') return 'textbox';
    if (tag === 'select') {
      const multi = el.hasAttribute('multiple') || Number(el.getAttribute('size') ?? '0') > 1;
      return multi ? 'listbox' : 'combobox';
    }
    if (tag === 'dialog') return 'dialog';
    if (tag === 'section') {
      // Only a named <section> maps to region; an anonymous one has no role.
      const named = el.hasAttribute('aria-label') || el.hasAttribute('aria-labelledby') || el.hasAttribute('title');
      return named ? 'region' : null;
    }
    if (tag === 'form') return 'form';
    if (tag === 'img') return el.getAttribute('alt') === '' ? 'presentation' : 'img';
    if (tag === 'ul' || tag === 'ol') return 'list';
    if (tag === 'li') return 'listitem';
    if (tag === 'nav') return 'navigation';
    if (tag === 'main') return 'main';
    if (tag === 'header') return 'banner';
    if (tag === 'footer') return 'contentinfo';
    if (/^h[1-6]$/.test(tag)) return 'heading';
    if (tag === 'input') {
      const type = (el.getAttribute('type') ?? 'text').toLowerCase();
      if (type === 'hidden' || type === 'file') return null;
      if (type === 'button' || type === 'submit' || type === 'reset' || type === 'image') return 'button';
      if (type === 'checkbox') return 'checkbox';
      if (type === 'radio') return 'radio';
      if (type === 'range') return 'slider';
      if (type === 'number') return 'spinbutton';
      if (type === 'search') return 'searchbox';
      return 'textbox';
    }
    return null;
  }

  function cssPath(el: Element): string {
    const parts: string[] = [];
    let node: Element | null = el;
    while (node && node !== document.body) {
      const parent: Element | null = node.parentElement;
      if (!parent) break;
      const tag = node.tagName;
      const sameTag = Array.from(parent.children).filter((child) => child.tagName === tag);
      parts.unshift(`${tag.toLowerCase()}:nth-of-type(${sameTag.indexOf(node) + 1})`);
      node = parent;
    }
    return ['body', ...parts].join(' > ');
  }

  // Index of role+name → elements, so the third selector rung costs one document pass instead of one
  // per element. Built by the caller and thrown away with the snapshot it belongs to: a dialog that
  // opens between two focus events must not be judged against a stale index.
  function roleNameIndex(): Map<string, Element[]> {
    const index = new Map<string, Element[]>();
    for (const other of qsa('*')) {
      const otherRole = roleOf(other);
      if (!otherRole) continue;
      const otherName = accName(other);
      if (!otherName) continue;
      const key = `${otherRole}\u0000${otherName}`;
      const list = index.get(key);
      if (list) list.push(other);
      else index.set(key, [other]);
    }
    return index;
  }

  // id > data-testid > role+name > nth-of-type path, each candidate kept only if it resolves back to
  // exactly this element.
  function selectorFor(el: Element, names: SelectorNames = { byKey: null }): string {
    const id = el.getAttribute('id');
    if (id) {
      const sel = `#${CSS.escape(id)}`;
      if (isUnique(el, sel)) return sel;
    }
    const testId = el.getAttribute('data-testid');
    if (testId) {
      const sel = `[data-testid="${escValue(testId)}"]`;
      if (isUnique(el, sel)) return sel;
    }
    const role = roleOf(el);
    const name = accName(el);
    if (role && name) {
      // Playwright role selectors can't be queried in-page, so uniqueness is counted by hand. The
      // index is built once per snapshot/signature, not once per element: a page with no ids would
      // otherwise cost a full-document scan for every tabbable in focusableHash.
      names.byKey ??= roleNameIndex();
      const same = names.byKey.get(`${role}\u0000${name}`) ?? [];
      if (same.length === 1 && same[0] === el) return `role=${role}[name=${JSON.stringify(name)}]`;
    }
    return cssPath(el);
  }

  function colorAlpha(color: string): number {
    const match = color.match(/rgba?\(([^)]*)\)/);
    if (!match || !match[1]) return 1;
    const parts = match[1].split(',').map((part) => Number.parseFloat(part));
    return parts.length >= 4 ? (parts[3] ?? 1) : 1;
  }

  // A ring only counts if it paints: a transparent outline or an all-zero box-shadow is invisible
  // even though the computed style is not `none`.
  function shadowPaints(shadow: string): boolean {
    if (shadow === '' || shadow === 'none') return false;
    const lengths = (shadow.match(/-?\d*\.?\d+px/g) ?? []).map((px) => Number.parseFloat(px));
    const colors = shadow.match(/rgba?\([^)]*\)/g) ?? [];
    const opaque = colors.length === 0 || colors.some((color) => colorAlpha(color) > 0);
    return opaque && lengths.some((length) => length !== 0);
  }

  function hasVisibleFocus(el: Element): boolean {
    if (!el.matches(':focus-visible')) return false;
    const cs = getComputedStyle(el);
    const outlined =
      cs.outlineStyle !== 'none' && Number.parseFloat(cs.outlineWidth) > 0 && colorAlpha(cs.outlineColor) > 0;
    return outlined || shadowPaints(cs.boxShadow);
  }

  function snapshot(): FocusSnapshot {
    const active: Element | null = document.activeElement;
    if (active === null || active === document.body || active === document.documentElement) {
      // Body has no useful role, name (its textContent is the whole page) or rect.
      return {
        selector: 'body',
        role: null,
        name: '',
        tag: 'body',
        inDialog: null,
        rect: null,
        visibleFocus: false,
        isBody: true,
      };
    }
    const dialog = active.closest(DIALOG); // the dialog itself can hold focus (showModal with no controls)
    const box = active.getBoundingClientRect();
    return {
      selector: selectorFor(active),
      role: roleOf(active),
      name: accName(active),
      tag: active.tagName.toLowerCase(),
      inDialog: dialog ? accName(dialog) : null,
      // Document coordinates, not viewport ones: each node's rect is captured once, when it is first
      // focused, and the page may scroll between two captures. Viewport rects made a forward Tab
      // that scrolled the page look like "focus jumped backwards" (#103).
      rect: {
        x: Math.round(box.x + window.scrollX),
        y: Math.round(box.y + window.scrollY),
        w: Math.round(box.width),
        h: Math.round(box.height),
      },
      visibleFocus: hasVisibleFocus(active),
      isBody: false,
    };
  }

  function isRendered(el: Element): boolean {
    if (el.closest('[hidden]')) return false;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || cs.visibility === 'collapse') return false;
    return el.getClientRects().length > 0; // display:none anywhere on the ancestor chain
  }

  // One radio per group is a tab stop: the checked one, or the first when none is checked.
  function isRadioTabStop(el: HTMLElement): boolean {
    if (el.tagName !== 'INPUT' || (el.getAttribute('type') ?? '').toLowerCase() !== 'radio') return true;
    const input = el as HTMLInputElement;
    if (!input.name) return true; // a nameless radio is a group of one
    const group = qsa('input').filter(
      (other): other is HTMLInputElement =>
        other instanceof HTMLInputElement &&
        other.type === 'radio' &&
        other.name === input.name &&
        other.form === input.form,
    );
    return (group.find((radio) => radio.checked) ?? group[0]) === input;
  }

  function isTabbable(el: HTMLElement): boolean {
    if (el.closest('[inert]')) return false;
    if (el.matches(':disabled')) return false;
    const tabindex = el.getAttribute('tabindex');
    if (tabindex !== null) {
      const n = Number.parseInt(tabindex, 10);
      if (!(n >= 0)) return false; // tabindex="-1" and junk values are not tab stops
    } else if (!el.matches(TABBABLE)) {
      return false;
    }
    if (el.tagName === 'INPUT' && (el.getAttribute('type') ?? '').toLowerCase() === 'hidden') return false;
    if (!isRadioTabStop(el)) return false;
    return isRendered(el);
  }

  function tabbables(): Element[] {
    const found = qsa(TABBABLE).filter((el) => el instanceof HTMLElement && isTabbable(el));
    // Hash in tab order, not source order: positive tabindex first (ascending, ties by source
    // order), then native / tabindex="0" controls in source order. Two pages with the same controls
    // in the same source order but different tabindex values are different keyboard states.
    const rank = (el: Element): number => {
      const raw = el.getAttribute('tabindex');
      if (raw === null) return Number.POSITIVE_INFINITY;
      const n = Number.parseInt(raw, 10);
      return n > 0 ? n : Number.POSITIVE_INFINITY;
    };
    return found
      .map((el, source) => ({ el, source, rank: rank(el) }))
      .sort((a, b) => (a.rank === b.rank ? a.source - b.source : a.rank - b.rank))
      .map((entry) => entry.el);
  }

  function fnv1a(s: string): string {
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h.toString(16).padStart(8, '0');
  }

  function signature(): DomSignature {
    const names: SelectorNames = { byKey: null };
    return {
      url: location.pathname + location.search,
      openDialogs: qsa(DIALOG)
        .filter(isRendered)
        .map((el) => accName(el)),
      expanded: qsa('[aria-expanded="true"]').map((el) => accName(el)),
      focusableHash: fnv1a(
        tabbables()
          .map((el) => selectorFor(el, names))
          .join('\n'),
      ),
    };
  }

  // Dispatch last: the helpers above are `const` bindings and sit in the temporal dead zone until
  // this point, and `install` uses them from the listener it leaves behind.
  if (cmd.kind === 'install') {
    const win = window as unknown as FocusLogWindow;
    // Re-install replaces the listener rather than adding a second one: page.setContent() removes
    // the listeners of the document it replaces but keeps `window`, so re-installing is exactly how
    // a page built with setContent gets its log back — without two listeners writing into two
    // arrays that only one of them is reachable from.
    win.__tqUnbind?.();
    const store: string[] = [];
    win.__tq = store;
    win.__tqBodyOrigin = null;
    let lastFocused: Element | null = null;
    let lastSelector = '';
    const onFocusIn = (event: FocusEvent): void => {
      if (!(event.target instanceof Element)) return;
      lastFocused = event.target;
      lastSelector = selectorFor(event.target);
      store.push(lastSelector);
    };
    const onKeyDown = (event: KeyboardEvent): void => {
      if (!event.isTrusted) return;
      const active = document.activeElement;
      if (active === null || active === document.body || active === document.documentElement) return;
      // A regular Tab boundary has no saved origin. Activation or Escape can blur a control,
      // in which case Chromium resumes sequential navigation from that control.
      if (event.key === 'Tab') win.__tqBodyOrigin = null;
      else if (event.key === 'Enter' || event.key === ' ' || event.key === 'Escape') {
        win.__tqBodyOrigin = active === lastFocused ? lastSelector : selectorFor(active);
      }
    };
    if (cmd.logFocus) document.addEventListener('focusin', onFocusIn, true);
    window.addEventListener('keydown', onKeyDown, true);
    win.__tqUnbind = () => {
      document.removeEventListener('focusin', onFocusIn, true);
      window.removeEventListener('keydown', onKeyDown, true);
    };
    return { kind: 'install' };
  }
  if (cmd.kind === 'snapshot') return { kind: 'snapshot', focus: snapshot() };
  if (cmd.kind === 'signature') return { kind: 'signature', signature: signature() };
  if (cmd.kind === 'text') return { kind: 'text', text: document.body ? document.body.innerText : '' };
  if (cmd.kind === 'state') {
    return {
      kind: 'state',
      signature: signature(),
      text: document.body ? document.body.innerText : '',
      timeOrigin: performance.timeOrigin,
      bodyOrigin: (window as unknown as FocusLogWindow).__tqBodyOrigin ?? null,
    };
  }
  const log = (window as unknown as FocusLogWindow).__tq;
  return { kind: 'log', log: log ? [...log] : [] };
}
