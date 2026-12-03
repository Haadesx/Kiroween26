// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { findStartNode } from '../maze/layout';
import { getTrace } from '../trace/loadTraces';

import { PagePane } from './PagePane';

afterEach(cleanup);

const monaco = () => structuredClone(getTrace('monaco-tab-trapping')!.trace);
const caption = () => screen.getByTestId('page-caption').textContent ?? '';

describe('PagePane', () => {
  it('shows the real page look-only, with no ring before the first press', () => {
    render(<PagePane trace={monaco()} step={0} src="/fixtures/x.html" label="X" reducedMotion />);
    const frame = screen.getByTitle('X, look only');
    expect(frame.getAttribute('src')).toBe('/fixtures/x.html');
    expect(frame.closest('[inert]')).not.toBeNull();
    expect(screen.queryByTestId('page-ring')).toBeNull();
  });

  it('rings the control focus stands on, at its recorded position', () => {
    const trace = monaco();
    const focus = trace.nodes[trace.steps[0]!.node]!.focus;
    render(<PagePane trace={trace} step={1} src="/x" label="X" reducedMotion />);
    const ring = screen.getByTestId('page-ring');
    expect(ring.style.left).toBe(`${focus.rect!.x - 8}px`);
    expect(ring.style.top).toBe(`${focus.rect!.y - 8}px`);
    expect(caption()).toContain(`Focus: “${focus.name}”`);
  });

  it('boxes the trap where it sits on the page', () => {
    render(<PagePane trace={monaco()} step={0} src="/x" label="X" reducedMotion />);
    expect(screen.getByTestId('page-problem').textContent).toBe('Keyboard trap');
  });

  it('says so when focus falls to the page body, and draws no ring', () => {
    const trace = monaco();
    const focus = trace.nodes[trace.steps[0]!.node]!.focus;
    Object.assign(focus, { isBody: true, rect: null });
    render(<PagePane trace={trace} step={1} src="/x" label="X" reducedMotion />);
    expect(screen.queryByTestId('page-ring')).toBeNull();
    expect(caption()).toContain('Focus: the page itself');
  });

  it('draws no ring once the page has left the state it loaded in', () => {
    const trace = getTrace('cursed-checkout')!.trace;
    const start = trace.nodes[findStartNode(trace)!]!.macro;
    const step =
      trace.steps.findIndex((s) => trace.nodes[s.node]!.macro !== start && !trace.nodes[s.node]!.focus.isBody) + 1;
    expect(step).toBeGreaterThan(0);
    render(<PagePane trace={trace} step={step} src="/x" label="X" reducedMotion />);
    expect(screen.queryByTestId('page-ring')).toBeNull();
    expect(caption()).toContain('The page has changed since it loaded');
  });
});
