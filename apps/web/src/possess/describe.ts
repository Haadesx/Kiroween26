/** Focus snapshots for the live visitor path.
 *
 *  These are the recorder's rules (KIRO_BRIEF §4) reduced to what a same-origin iframe lets us
 *  read: role, accessible name and the enclosing dialog. Keeping them here means the "possess"
 *  panel reads a stop the same way a recorded trace does.
 *
 *  Everything works off `Element` and `ownerDocument` rather than `instanceof`: nodes inside the
 *  iframe belong to another realm, so `instanceof HTMLInputElement` is false for them.
 */

export interface FocusStop {
  readonly role: string;
  readonly name: string;
  readonly inDialog: string | null;
}

const INPUT_ROLES: Readonly<Record<string, string>> = {
  checkbox: 'checkbox',
  color: 'button',
  email: 'textbox',
  file: 'button',
  image: 'button',
  number: 'spinbutton',
  password: 'textbox',
  radio: 'radio',
  range: 'slider',
  reset: 'button',
  search: 'searchbox',
  submit: 'button',
  tel: 'textbox',
  text: 'textbox',
  url: 'textbox',
};

export function collapse(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

/** Explicit role first, then the implicit one for the tags our fixtures use. */
export function roleOf(element: Element): string {
  const explicit = element.getAttribute('role');
  if (explicit !== null && explicit !== '') {
    return explicit;
  }
  const tag = element.tagName.toLowerCase();
  if (tag === 'a') {
    return element.hasAttribute('href') ? 'link' : 'generic';
  }
  if (tag === 'button') {
    return 'button';
  }
  if (tag === 'select') {
    return 'combobox';
  }
  if (tag === 'textarea') {
    return 'textbox';
  }
  if (tag === 'dialog') {
    return 'dialog';
  }
  if (tag === 'input') {
    const type = (element.getAttribute('type') ?? 'text').toLowerCase();
    return INPUT_ROLES[type] ?? 'textbox';
  }
  return tag;
}

/** aria-label, aria-labelledby, <label>, text, title, value — in that order. */
export function accessibleName(element: Element): string {
  const label = element.getAttribute('aria-label');
  if (label !== null && collapse(label) !== '') {
    return collapse(label);
  }

  const labelledBy = element.getAttribute('aria-labelledby');
  if (labelledBy !== null && labelledBy.trim() !== '') {
    const text = labelledBy
      .split(/\s+/)
      .map((id) => collapse(element.ownerDocument.getElementById(id)?.textContent ?? ''))
      .filter((part) => part !== '')
      .join(' ');
    if (text !== '') {
      return text;
    }
  }

  const tag = element.tagName.toLowerCase();
  if (tag === 'input' || tag === 'select' || tag === 'textarea') {
    const labels = (element as HTMLInputElement).labels;
    if (labels !== null && labels.length > 0) {
      const text = collapse(Array.from(labels, (item) => item.textContent ?? '').join(' '));
      if (text !== '') {
        return text;
      }
    }
  }

  const text = collapse(element.textContent ?? '');
  if (text !== '') {
    return text;
  }

  const title = element.getAttribute('title');
  if (title !== null && collapse(title) !== '') {
    return collapse(title);
  }

  const value = (element as HTMLInputElement).value;
  if (typeof value === 'string' && value.trim() !== '') {
    return value.trim();
  }

  return '(unnamed)';
}

/** Accessible name of the nearest open dialog / modal, or null outside one. */
export function enclosingDialog(element: Element): string | null {
  const dialog = element.closest('dialog[open], [role="dialog"][aria-modal="true"]');
  return dialog === null ? null : accessibleName(dialog);
}

export function snapshotOf(element: Element): FocusStop {
  return {
    role: roleOf(element),
    name: accessibleName(element),
    inDialog: enclosingDialog(element),
  };
}

/** Identity of a stop, used for cycle detection. */
export function stopKey(stop: FocusStop): string {
  return `${stop.role}\u0000${stop.name}\u0000${stop.inDialog ?? ''}`;
}

/** "textbox "Email" in dialog "Join the Coven"" — the phrase the trace list uses. */
export function describeStop(stop: FocusStop): string {
  const where = stop.inDialog === null ? '' : ` in dialog "${stop.inDialog}"`;
  return `${stop.role} "${stop.name}"${where}`;
}
