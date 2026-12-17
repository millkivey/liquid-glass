// Glass that somebody carries about. Nobody tells it that it is moved: a script writes to its style, or CSS moves it. So it
// looks where it is, and how fast it goes is what makes the page sway in it, see sway.js.
import { Sway } from './sway.js';
import { animate, stop, calm } from './spring.js';
import { onMove } from './moves.js';

export class Carried {
  constructor(pane) { this.pane = pane; this.flow = new Sway(); this.at = this.where(); this.seen = this.at; this.off = onMove(() => this.look()); }
  /** Its middle, seen from the element it lies in: when a page is scrolled, the glass goes nowhere. */
  where() { const { el } = this.pane, a = el.getBoundingClientRect(), b = (el.parentElement || document.body).getBoundingClientRect(); return [a.left + a.width / 2 - b.left, a.top + a.height / 2 - b.top]; }
  look() {
    if (!this.pane.b || calm()) return false;
    const now = this.where(), far = Math.hypot(now[0] - this.seen[0], now[1] - this.seen[1]); this.seen = now; if (far < 0.3) return false;
    if (!this.busy) { this.busy = true; animate(this); }
    return true;
  }
  tick(dt) {
    const { pane, flow, at } = this, now = this.at = this.where(), dx = now[0] - at[0], dy = now[1] - at[1], side = Math.min(pane.b.w, pane.b.h);
    const jumped = Math.hypot(dx, dy) > 600;                  // somebody has put it somewhere else, and not carried it there
    pane.sway(flow.step(dt, jumped ? 0 : dx / dt, jumped ? 0 : dy / dt, side, pane.o.sway));
    return (this.busy = !flow.still());
  }
  end() { stop(this); this.off(); this.pane.sway([0, 0, 0, 0]); }
}
