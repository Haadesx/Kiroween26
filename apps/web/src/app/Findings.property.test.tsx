// @vitest-environment jsdom
import fc from 'fast-check';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { Findings } from './Findings';
import { findingHeading, findingStep, plainExplanation } from '../trace/findings';
import { StepList } from '../trace/StepList';
import { syntheticTrace } from '../trace/syntheticTrace';
import { RUNS, traceArb } from '../trace/traceArbitrary';

// Feature: web-test-hardening, Requirement 3 (and 18 for the bugs it found)

afterEach(cleanup);

describe('Findings panel properties', () => {
  it('Property 4 (rendered half): one h3 per finding, its explanation verbatim, and a jump link that resolves', () => {
    fc.assert(
      fc.property(traceArb({ stepCount: { min: 1, max: 10 }, findingCount: { min: 1, max: 3 } }), (trace) => {
        const onJump = vi.fn();
        const { container, unmount } = render(
          <>
            <StepList trace={trace} currentStep={1} />
            <Findings trace={trace} onJumpToStep={onJump} />
          </>,
        );
        try {
          const items = Array.from(container.querySelectorAll('.finding-list > li'));
          expect(items).toHaveLength(trace.findings.length);
          items.forEach((item, index) => {
            const finding = trace.findings[index]!;
            const heading = item.querySelector('h3');
            expect(heading?.textContent).toBe(findingHeading(finding));
            expect(heading?.nextElementSibling?.tagName).toBe('P');
            expect(heading?.nextElementSibling?.textContent).toBe(plainExplanation(trace, finding));

            const step = findingStep(trace, finding);
            if (step === null) {
              // No useful target: the finding renders without a link (G-74).
              expect(within(item as HTMLElement).queryAllByRole('link')).toHaveLength(0);
              return;
            }
            const link = within(item as HTMLElement).getByRole('link');
            expect(link.textContent).toBe(`Jump to step ${step}`);
            const href = link.getAttribute('href') ?? '';
            expect(href).toBe(`#step-${step}`);
            expect(container.querySelector(href), `${href} must exist in the trace list`).not.toBeNull();

            fireEvent.click(link);
            expect(onJump).toHaveBeenLastCalledWith(step);
          });
        } finally {
          unmount();
        }
      }),
      RUNS,
    );
  });
});

describe('Findings panel states', () => {
  it('says so in a sentence when there are no findings', () => {
    render(<Findings trace={syntheticTrace([{ name: 'Checkout' }])} onJumpToStep={vi.fn()} />);
    const panel = screen.getByTestId('findings');
    expect(within(panel).getByText('No problems recorded for this task.')).toBeTruthy();
    expect(within(panel).queryAllByRole('heading', { level: 3 })).toHaveLength(0);
  });

  it('says so in a sentence when no task trace is loaded', () => {
    render(<Findings trace={null} onJumpToStep={vi.fn()} />);
    expect(screen.getByText('No problems recorded for this task.')).toBeTruthy();
  });

  it('renders no jump link for a trace with zero steps, because #step-1 would not exist (haunted-ui Property 4)', () => {
    const trace = syntheticTrace([{ name: 'Checkout' }], []);
    trace.findings = [
      { kind: 'blocked', nodes: ['synthetic#0'], container: null, replay: [], explanation: 'Goal never reached.' },
    ];
    render(
      <>
        <StepList trace={trace} currentStep={1} />
        <Findings trace={trace} onJumpToStep={vi.fn()} />
      </>,
    );
    const panel = screen.getByTestId('findings');
    expect(within(panel).getByRole('heading', { level: 3, name: 'Goal not reached' })).toBeTruthy();
    expect(within(panel).queryByRole('link', { name: /jump to step/i })).toBeNull();
    expect(within(panel).queryAllByRole('link', { name: /jump to step/i })).toHaveLength(0);
  });

  it('states next to the findings that a truncated run hit its bounds (haunted-ui Req 10.4)', () => {
    const trace = syntheticTrace([{ name: 'Checkout' }]);
    trace.stats.truncated = true;
    render(<Findings trace={trace} onJumpToStep={vi.fn()} />);
    expect(within(screen.getByTestId('findings')).getByTestId('truncated-note').textContent).toMatch(
      /hit its time or size limit/,
    );
  });

  it('says nothing about bounds for a run that finished inside them', () => {
    render(<Findings trace={syntheticTrace([{ name: 'Checkout' }])} onJumpToStep={vi.fn()} />);
    expect(screen.queryByTestId('truncated-note')).toBeNull();
  });
});
