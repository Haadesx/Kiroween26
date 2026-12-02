// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';

import {
  accessibleName,
  describeStop,
  enclosingDialog,
  roleOf,
  snapshotOf,
  stopKey,
} from './describe';

function mount(html: string): void {
  document.body.innerHTML = html;
}

function el(selector: string): Element {
  const found = document.querySelector(selector);
  if (found === null) {
    throw new Error(`no element for ${selector}`);
  }
  return found;
}

afterEach(() => {
  document.body.innerHTML = '';
});

describe('roleOf', () => {
  it('reads explicit roles before implicit ones', () => {
    mount('<div role="dialog" id="d"></div><div id="plain"></div>');
    expect(roleOf(el('#d'))).toBe('dialog');
    expect(roleOf(el('#plain'))).toBe('div');
  });

  it('maps the tags the fixtures use', () => {
    mount(`
      <a id="link" href="#cart">cart</a>
      <a id="anchor">no href</a>
      <button id="btn">Go</button>
      <select id="sel"></select>
      <textarea id="ta"></textarea>
      <input id="cb" type="checkbox" />
      <input id="mail" type="email" />
      <input id="num" type="number" />
      <input id="txt" />
    `);
    expect(roleOf(el('#link'))).toBe('link');
    expect(roleOf(el('#anchor'))).toBe('generic');
    expect(roleOf(el('#btn'))).toBe('button');
    expect(roleOf(el('#sel'))).toBe('combobox');
    expect(roleOf(el('#ta'))).toBe('textbox');
    expect(roleOf(el('#cb'))).toBe('checkbox');
    expect(roleOf(el('#mail'))).toBe('textbox');
    expect(roleOf(el('#num'))).toBe('spinbutton');
    expect(roleOf(el('#txt'))).toBe('textbox');
  });
});

describe('accessibleName', () => {
  it('prefers aria-label, then aria-labelledby, then a <label>', () => {
    mount(`
      <span id="t">Join the Coven</span>
      <button id="a" aria-label="Close">×</button>
      <div id="b" aria-labelledby="t"></div>
      <label for="c">Email</label>
      <input id="c" />
    `);
    expect(accessibleName(el('#a'))).toBe('Close');
    expect(accessibleName(el('#b'))).toBe('Join the Coven');
    expect(accessibleName(el('#c'))).toBe('Email');
  });

  it('falls back to text, title, then a placeholder', () => {
    mount('<button id="t">Checkout</button><div id="title" title="Spirit Board"></div><p id="none"></p>');
    expect(accessibleName(el('#t'))).toBe('Checkout');
    expect(accessibleName(el('#title'))).toBe('Spirit Board');
    expect(accessibleName(el('#none'))).toBe('(unnamed)');
  });

  it('collapses whitespace the way a trace would', () => {
    mount('<button id="b">  Remove \n  Ghost Lantern </button>');
    expect(accessibleName(el('#b'))).toBe('Remove Ghost Lantern');
  });
});

describe('enclosingDialog', () => {
  it('names an aria-modal dialog from its labelledby', () => {
    mount(`
      <div role="dialog" aria-modal="true" aria-labelledby="promo-title">
        <h2 id="promo-title">Join the Coven</h2>
        <input id="email" type="email" aria-label="Email" />
      </div>
    `);
    expect(enclosingDialog(el('#email'))).toBe('Join the Coven');
  });

  it('names an open native dialog and ignores a closed one', () => {
    mount(`
      <dialog id="open" aria-labelledby="dt"><h2 id="dt">Choose your familiar</h2>
        <select id="in-open"></select>
      </dialog>
      <dialog id="closed" aria-labelledby="ct"><h2 id="ct">Hidden</h2>
        <select id="in-closed"></select>
      </dialog>
    `);
    el('#open').setAttribute('open', '');
    expect(enclosingDialog(el('#in-open'))).toBe('Choose your familiar');
    expect(enclosingDialog(el('#in-closed'))).toBeNull();
  });

  it('is null outside any dialog', () => {
    mount('<button id="checkout">Checkout</button>');
    expect(enclosingDialog(el('#checkout'))).toBeNull();
  });
});

describe('snapshotOf', () => {
  it('describes a stop the way the trace list does', () => {
    mount(`
      <div role="dialog" aria-modal="true" aria-labelledby="t">
        <h2 id="t">Join the Coven</h2>
        <label for="e">Email</label><input id="e" type="email" />
      </div>
    `);
    const stop = snapshotOf(el('#e'));
    expect(stop).toEqual({ role: 'textbox', name: 'Email', inDialog: 'Join the Coven' });
    expect(describeStop(stop)).toBe('textbox "Email" in dialog "Join the Coven"');
    expect(stopKey(stop)).toBe('textbox\u0000Email\u0000Join the Coven');
  });

  it('omits the dialog phrase outside one', () => {
    mount('<button id="b">Checkout</button>');
    expect(describeStop(snapshotOf(el('#b')))).toBe('button "Checkout"');
  });
});
