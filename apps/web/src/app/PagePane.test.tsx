// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { findStartNode } from '../maze/layout';
import { getTrace } from '../trace/loadTraces';

import { PagePane } from './PagePane';

afterEach(cleanup);

const monaco = () => structuredClone(getTrace('monaco-tab-trapping')!.trace);
const caption = () => screen.getByTestId('page-caption').textContent ?? '';

describe('PagePane', () => {
  it('shows a screenshot of the page as it loads, with no ring before the first press', () => {
    render(<PagePane trace={monaco()} step={0} src="/pages/x.jpg" label="X" reducedMotion />);
    expect(screen.getByAltText('X, as the page loads').getAttribute('src')).toBe('/pages/x.jpg');
    expect(document.querySelector('iframe')).toBeNull();
    expect(screen.queryByTestId('page-ring')).toBeNull();
  });

  it('says when there is no screenshot instead of drawing an empty frame', () => {
    render(<PagePane trace={monaco()} step={0} src="/pages/x.jpg" label="X" reducedMotion />);
    fireEvent.error(screen.getByAltText('X, as the page loads'));
    expect(screen.getByTestId('page-missing').textContent).toBe('No screenshot of this page yet.');
  });

  it('names a finding it cannot box in text', () => {
    render(<PagePane trace={getTrace('tingle-modal-focus-lost')!.trace} step={0} src="/x" label="X" reducedMotion />);
    expect(screen.queryByTestId('page-problem')).toBeNull();
    expect(screen.getByTestId('page-unboxed').textContent).toBe(
      'Focus lost: no control on the starting page to box. Findings, below, explains it.',
    );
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
    expect(caption()).toContain('The page has changed since it loaded, so the screenshot no longer shows it');
  });

  it('places the ring by the box measured in the screenshot, not the trace rect', () => {
    const trace = monaco();
    const id = trace.steps[0]!.node;
    render(
      <PagePane
        trace={trace}
        step={1}
        src="/x"
        label="X"
        reducedMotion
        shotRects={{ [id]: { x: 300, y: 50, w: 20, h: 10 } }}
      />,
    );
    expect(screen.getByTestId('page-ring').style.left).toBe('292px');
    expect(screen.getByTestId('page-ring').style.top).toBe('42px');
  });

  it('keeps the measured box mounted when a screenshot is missing, so later ones still scale', () => {
    const { rerender } = render(<PagePane trace={monaco()} step={0} src="/a.jpg" label="X" reducedMotion />);
    const box = screen.getByAltText('X, as the page loads').parentElement!.parentElement!;
    fireEvent.error(screen.getByAltText('X, as the page loads'));
    expect(screen.getByTestId('page-missing').parentElement).toBe(box);
    rerender(<PagePane trace={monaco()} step={0} src="/b.jpg" label="X" reducedMotion />);
    expect(screen.getByAltText('X, as the page loads').parentElement!.parentElement).toBe(box);
  });
});
