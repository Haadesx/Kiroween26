import { describe, expect, it } from 'vitest';

import type { FocusStop } from './describe';
import { addStop, EMPTY_PATH, PATH_LIMIT, STUCK_REPEATS } from './pathReducer';

const email: FocusStop = { role: 'textbox', name: 'Email', inDialog: 'Join the Coven' };
const join: FocusStop = { role: 'button', name: 'Join', inDialog: 'Join the Coven' };
const checkout: FocusStop = { role: 'button', name: 'Checkout', inDialog: null };
const logo: FocusStop = { role: 'link', name: 'Potions & Peril', inDialog: null };

const walk = (...stops: FocusStop[]) => stops.reduce(addStop, EMPTY_PATH);

describe('addStop', () => {
  it('appends stops in order without mutating the previous state', () => {
    const first = addStop(EMPTY_PATH, checkout);
    const second = addStop(first, logo);
    expect(EMPTY_PATH.stops).toHaveLength(0);
    expect(first.stops).toHaveLength(1);
    expect(second.stops.map((stop) => stop.name)).toEqual(['Checkout', 'Potions & Peril']);
    expect(second.stuckDialog).toBeNull();
  });

  it('stops growing at PATH_LIMIT', () => {
    let state = EMPTY_PATH;
    for (let index = 0; index < PATH_LIMIT + 5; index += 1) {
      state = addStop(state, logo);
    }
    expect(state.stops).toHaveLength(PATH_LIMIT);
  });
});

describe('stuck detection', () => {
  it('flags the dialog once the same control repeats inside it', () => {
    const state = walk(checkout, email, join, email);
    expect(state.stuckDialog).toBe('Join the Coven');
  });

  it('takes STUCK_REPEATS visits, not one', () => {
    expect(STUCK_REPEATS).toBeGreaterThan(1);
    expect(walk(checkout, email, join).stuckDialog).toBeNull();
  });

  it('never flags repeated controls outside a dialog', () => {
    const state = walk(checkout, logo, checkout, logo, checkout);
    expect(state.stuckDialog).toBeNull();
  });

  it('clears when focus leaves the dialog', () => {
    const stuck = walk(email, join, email);
    expect(stuck.stuckDialog).toBe('Join the Coven');
    expect(addStop(stuck, checkout).stuckDialog).toBeNull();
  });

  it('does not merge two different dialogs', () => {
    const other: FocusStop = { role: 'combobox', name: 'Familiar', inDialog: 'Choose your familiar' };
    const state = walk(email, join, email, other, other);
    expect(state.stuckDialog).toBe('Choose your familiar');
  });
});
