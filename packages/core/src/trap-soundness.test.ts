import { describe, expect, it } from 'vitest';
import { kiroCore as core } from './core.js';
import { body, focus } from './scenarios.js';
import type { Edge, Trace } from './types.js';

const tab = (from: string, to: string): Edge => ({ from, key: 'Tab', to });

function run(nodes: Trace['nodes'], edges: Edge[], start: string, goals: string[] = []) {
  return core.classify(core.buildGraph(nodes, edges), start, new Set(goals), nodes, false);
}

const opening = {
  start: { macro: 'page', focus: body },
  opener: { macro: 'page', focus: focus('Open offer') },
};
const pageRing = [tab('start', 'opener'), tab('opener', 'start')];

const offerRing = {
  email: { macro: 'offer', focus: focus('Email', 'Offer', 'textbox') },
  tips: { macro: 'offer', focus: focus('Tips', 'Offer') },
};
const cycle = [tab('email', 'tips'), tab('tips', 'email')];
const openOffer: Edge = { from: 'opener', key: 'Enter', to: 'email' };

describe('trap verdicts use reachability', () => {
  it('allows another page-level ring, even when it cannot return to the first page', () => {
    const nodes = {
      ...opening,
      nextBody: { macro: 'next', focus: body },
      print: { macro: 'next', focus: focus('Print') },
    };
    const edges = [
      ...pageRing,
      { from: 'opener', key: 'Enter', to: 'nextBody' } as const,
      tab('nextBody', 'print'),
      tab('print', 'nextBody'),
    ];
    expect(run(nodes, edges, 'start').map(({ kind }) => kind)).not.toContain('trap');
  });

  it('does not count a button toggle inside the same dialog as an exit', () => {
    const nodes = {
      ...opening,
      ...offerRing,
      expandedEmail: { ...offerRing.email, macro: 'expanded' },
      expandedTips: { ...offerRing.tips, macro: 'expanded' },
    };
    const findings = run(
      nodes,
      [
        ...pageRing,
        openOffer,
        ...cycle,
        { from: 'tips', key: 'Enter', to: 'expandedTips' },
        { from: 'expandedTips', key: 'Enter', to: 'tips' },
        tab('expandedEmail', 'expandedTips'),
        tab('expandedTips', 'expandedEmail'),
      ],
      'start',
    );
    expect(findings.filter(({ kind }) => kind === 'trap')).toHaveLength(2);
    expect(findings.map(({ kind }) => kind)).not.toContain('intentional-loop');
  });

  it('does not count Escape to body with the dialog still open as an exit', () => {
    const nodes = {
      ...opening,
      ...offerRing,
      blurred: { macro: 'blurred', focus: body },
    };
    const findings = run(
      nodes,
      [...pageRing, openOffer, ...cycle, { from: 'email', key: 'Escape', to: 'blurred' }, tab('blurred', 'email')],
      'start',
    );
    expect(findings.filter(({ kind }) => kind === 'trap')).toEqual([expect.objectContaining({ container: 'Offer' })]);
    expect(findings.map(({ kind }) => kind)).not.toContain('intentional-loop');
  });

  it('does not report an intentional exit when blurring to body leaves an already visible goal unchanged', () => {
    const nodes = { ...opening, ...offerRing, blurred: { macro: 'offer', focus: body } };
    const findings = run(
      nodes,
      [...pageRing, openOffer, ...cycle, { from: 'email', key: 'Escape', to: 'blurred' }, tab('blurred', 'email')],
      'start',
      ['email', 'tips', 'blurred'],
    );
    expect(findings.map(({ kind }) => kind)).toEqual(['completed']);
  });

  it('does not exempt a ring containing the initial focus', () => {
    expect(run(offerRing, cycle, 'email')).toContainEqual(
      expect.objectContaining({ kind: 'trap', container: 'Offer', replay: [] }),
    );
  });

  it('does not exempt a page banner just because first Tab enters it', () => {
    const nodes = {
      start: opening.start,
      accept: { macro: 'page', focus: focus('Accept cookies') },
      settings: { macro: 'page', focus: focus('Cookie settings') },
    };
    const findings = run(
      nodes,
      [tab('start', 'accept'), tab('accept', 'settings'), tab('settings', 'accept')],
      'start',
    );
    expect(findings).toContainEqual(expect.objectContaining({ kind: 'trap', container: null, replay: ['Tab'] }));
  });

  it('accepts a multi-key route to an ordinary page even when its first edge is not a qualifying exit', () => {
    const nodes = { ...opening, ...offerRing };
    const edges = [...pageRing, openOffer, ...cycle, { from: 'email', key: 'Enter', to: 'opener' } as const];
    expect(run(nodes, edges, 'start').map(({ kind }) => kind)).toEqual(['blocked']);
  });

  it('labels a dialog loop intentional only when the exit leads to recoverable focus', () => {
    const nodes = { ...opening, ...offerRing };
    const findings = run(
      nodes,
      [...pageRing, openOffer, ...cycle, { from: 'email', key: 'Escape', to: 'opener' }],
      'start',
    );
    expect(findings.map(({ kind }) => kind)).toEqual(['intentional-loop', 'blocked']);
  });

  it('does not count a return to an initial control whose only path leads back into the ring', () => {
    const nodes = { opener: opening.opener, ...offerRing };
    const findings = run(nodes, [openOffer, ...cycle, { from: 'email', key: 'Escape', to: 'opener' }], 'opener');
    expect(findings.map(({ kind }) => kind)).toEqual(['trap', 'blocked']);
  });

  it('does not count a return to initial body when both Tab directions lead back to the banner', () => {
    const nodes = { ...opening, settings: { macro: 'page', focus: focus('Settings') } };
    const findings = run(
      nodes,
      [
        tab('start', 'opener'),
        tab('opener', 'settings'),
        tab('settings', 'opener'),
        { from: 'start', key: 'Shift+Tab', to: 'opener' },
        { from: 'opener', key: 'Escape', to: 'start' },
      ],
      'start',
    );
    expect(findings.map(({ kind }) => kind)).toEqual(['trap', 'blocked']);
  });

  it('recovers when body Tab reaches the page from a modal that stays visible', () => {
    const nodes = {
      ...opening,
      ...offerRing,
      blurred: { macro: 'offer', focus: body },
      buy: { macro: 'offer', focus: focus('Buy') },
    };
    const findings = run(
      nodes,
      [
        ...pageRing,
        openOffer,
        ...cycle,
        { from: 'tips', key: 'Enter', to: 'blurred' },
        tab('blurred', 'buy'),
        tab('buy', 'blurred'),
      ],
      'start',
    );
    expect(findings.map(({ kind }) => kind)).toEqual(['intentional-loop', 'blocked']);
  });

  it('names the real Escape exit when an earlier activation only blurs back into the ring', () => {
    const nodes = { ...opening, ...offerRing, blurred: { macro: 'offer', focus: body } };
    const findings = run(
      nodes,
      [
        ...pageRing,
        openOffer,
        ...cycle,
        { from: 'tips', key: 'Enter', to: 'blurred' },
        tab('blurred', 'email'),
        { from: 'tips', key: 'Escape', to: 'opener' },
      ],
      'start',
    );
    expect(findings.find(({ kind }) => kind === 'intentional-loop')?.explanation).toContain('Escape');
  });

  it.each(['radio', 'tab', 'menuitem', 'option'])('describes the tested scope for a reached %s widget', (role) => {
    const nodes = { start: opening.start, widget: { macro: 'page', focus: focus('Choice', null, role) } };
    const blocked = run(nodes, [tab('start', 'widget'), tab('widget', 'start')], 'start').find(
      ({ kind }) => kind === 'blocked',
    );
    expect(blocked?.explanation).toContain('2 reachable focus positions');
    expect(blocked?.explanation).toMatch(/arrow keys/i);
    expect(blocked?.explanation).not.toContain('keyboard-focusable');
  });
});
