// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, renderHook } from '@testing-library/react';
import { useGlobalReplayKeys } from './useGlobalReplayKeys';

// Feature: web-test-hardening, Requirement 10

const keys = { toggle: vi.fn(), next: vi.fn(), prev: vi.fn() };

function press(target: EventTarget, key: string, init: KeyboardEventInit = {}): KeyboardEvent {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });
  target.dispatchEvent(event);
  return event;
}

function calls(): number {
  return keys.toggle.mock.calls.length + keys.next.mock.calls.length + keys.prev.mock.calls.length;
}

let plain: HTMLElement;

beforeEach(() => {
  vi.clearAllMocks();
  plain = document.createElement('p');
  plain.textContent = 'not a control';
  document.body.append(plain);
  renderHook(() => useGlobalReplayKeys(keys));
});

afterEach(() => {
  cleanup();
  document.body.replaceChildren();
});

describe('useGlobalReplayKeys', () => {
  it('drives the replay from a non-interactive element and claims the key', () => {
    const right = press(plain, 'ArrowRight');
    const left = press(plain, 'ArrowLeft');
    const space = press(plain, ' ');

    expect(keys.next).toHaveBeenCalledTimes(1);
    expect(keys.prev).toHaveBeenCalledTimes(1);
    expect(keys.toggle).toHaveBeenCalledTimes(1);
    expect([right.defaultPrevented, left.defaultPrevented, space.defaultPrevented]).toEqual([true, true, true]);
  });

  it.each([
    ['Control', { ctrlKey: true }],
    ['Alt', { altKey: true }],
    ['Meta', { metaKey: true }],
    ['IME composition', { isComposing: true }],
  ])('ignores every replay key while %s is involved', (_label, init) => {
    for (const key of ['ArrowRight', 'ArrowLeft', ' ']) {
      const event = press(plain, key, init);
      expect(event.defaultPrevented).toBe(false);
    }
    expect(calls()).toBe(0);
  });

  it('ignores a key another handler already claimed', () => {
    plain.addEventListener('keydown', (event) => event.preventDefault(), { once: true });
    press(plain, 'ArrowRight');
    expect(calls()).toBe(0);
  });

  it.each([
    ['button', () => Object.assign(document.createElement('button'), { textContent: 'Summon' })],
    ['link', () => Object.assign(document.createElement('a'), { href: '#x', textContent: 'Jump' })],
    ['select', () => document.createElement('select')],
    ['input', () => document.createElement('input')],
    ['textarea', () => document.createElement('textarea')],
  ])('leaves the keys to a focused %s, including a label inside it', (_label, make) => {
    const control = make();
    const inner = document.createElement('span');
    control.append(inner);
    document.body.append(control);

    for (const target of [control, inner]) {
      for (const key of ['ArrowRight', 'ArrowLeft', ' ']) {
        expect(press(target, key).defaultPrevented).toBe(false);
      }
    }
    expect(calls()).toBe(0);
  });

  it('ignores keys that are not replay keys', () => {
    for (const key of ['Enter', 'Tab', 'Escape', 'ArrowUp', 'a']) press(plain, key);
    expect(calls()).toBe(0);
  });
});
