// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { App } from './App';

function stubReducedMotion(reduce: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: (query: string) => ({
      matches: reduce && query.includes('prefers-reduced-motion'),
      media: query,
      onchange: null,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      addListener: () => undefined,
      removeListener: () => undefined,
      dispatchEvent: () => false,
    }),
  });
}

// A controllable IntersectionObserver: the test decides when the maze comes on screen.
function stubIntersection() {
  const observers: Array<{ callback: IntersectionObserverCallback; options?: IntersectionObserverInit }> = [];
  class FakeObserver {
    constructor(callback: IntersectionObserverCallback, options?: IntersectionObserverInit) {
      observers.push({ callback, options });
    }
    observe() {}
    disconnect() {}
  }
  vi.stubGlobal('IntersectionObserver', FakeObserver);
  return {
    observers,
    showMaze: () =>
      act(() => {
        for (const { callback } of observers) {
          callback([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver);
        }
      }),
  };
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  delete document.documentElement.dataset.theme;
});

describe('autoplay of the cursed recording', () => {
  it('starts playing on load so the first ten seconds show the trap', () => {
    stubReducedMotion(false);

    render(<App />);

    expect(screen.getByRole('button', { name: 'Pause' })).toBeTruthy();
  });

  it('stays still for a visitor who asked for reduced motion', () => {
    stubReducedMotion(true);

    render(<App />);

    expect(screen.getByRole('button', { name: 'Summon' })).toBeTruthy();
    expect(screen.getByRole('listitem', { current: 'step' })).toBeTruthy();
  });

  it('waits for the maze to come on screen, measuring the band in pixels', () => {
    stubReducedMotion(false);
    const io = stubIntersection();
    render(<App />);
    expect(screen.getByRole('button', { name: 'Summon' })).toBeTruthy();
    // A percentage rootMargin would resolve against the viewport's width; the band is height-based.
    expect(io.observers[0]?.options?.rootMargin).toMatch(/^0px 0px -\d+px 0px$/);
    io.showMaze();
    expect(screen.getByRole('button', { name: 'Pause' })).toBeTruthy();
  });

  it('keeps the band in step with the viewport when the window is resized before the maze is seen', () => {
    stubReducedMotion(false);
    const io = stubIntersection();
    vi.stubGlobal('innerHeight', 1000);
    render(<App />);
    expect(io.observers.at(-1)?.options?.rootMargin).toBe('0px 0px -400px 0px');
    vi.stubGlobal('innerHeight', 380);
    act(() => {
      window.dispatchEvent(new Event('resize'));
    });
    expect(io.observers.at(-1)?.options?.rootMargin).toBe('0px 0px -152px 0px');
  });

  it('never starts by itself after the visitor has stepped', () => {
    stubReducedMotion(false);
    const io = stubIntersection();
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Step forward' }));
    expect(screen.getByRole('listitem', { current: 'step' }).id).toBe('step-2');
    io.showMaze();
    expect(screen.getByRole('button', { name: 'Summon' })).toBeTruthy();
    expect(screen.getByRole('listitem', { current: 'step' }).id).toBe('step-2');
  });
});
