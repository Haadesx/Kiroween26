import '../styles/base.css';
import '../styles/shop.css';

import { mountCursed } from './cursed';
import { mountFixed } from './fixed';
import { readCursedPage, wireCart } from './page';

// One page, one query flag: the fixed branch is the same shop with corrected behaviour.
const isFixed = new URLSearchParams(window.location.search).get('fixed') === '1';

const page = readCursedPage();
wireCart(page);

if (isFixed) {
  mountFixed(page);
} else {
  mountCursed(page);
}
