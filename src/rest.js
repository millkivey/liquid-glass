// Some work makes the whole window stand still for a moment: a graphics card builds its programs, the
// loudspeaker is opened. While nothing is moving nobody can see that, so such work waits until it is quiet.
import { moving } from './spring.js';

const SIGNS = ['pointerdown', 'wheel', 'scroll', 'touchmove', 'keydown', 'visibilitychange'], how = { capture: true, passive: true };
const jobs = []; let timer = 0;

const wait = (ms) => { clearTimeout(timer); timer = setTimeout(look, ms); }, again = () => wait(500);
function look() {
  if (document.hidden) return;                                // it comes back with an event of its own
  if (moving()) { wait(120); return; }
  // all at once: one long moment that nobody sees is better than several, with somebody moving between them
  SIGNS.forEach((n) => removeEventListener(n, again, how)); jobs.splice(0).forEach((fn) => setTimeout(fn));
}

/** Calls fn once nothing moves: no glass, no page and no finger. */
export function atRest(fn) {
  if (jobs.push(fn) > 1) return;
  SIGNS.forEach((n) => addEventListener(n, again, how)); again();
}
