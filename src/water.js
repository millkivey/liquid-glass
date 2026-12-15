// How a drop of water moves when it is carried, thrown or let go.
// Only arithmetic here: no page and no pixels, so it can be read, tested and reused on its own.
//
// Water is lazy: it would like to keep the speed it had a moment ago. So the drop compares
// its speed now with its speed a moment ago, and that difference is all that bends it.
//   Faster than before: it is pulled long and flat.
//   Slower than before: it runs on into its own front and stands up, short and tall.
//   An even pace: both speeds are the same and it is round again, however fast it goes.
import { Spring } from './spring.js';

export const water = {
  lag: 0.039,                   // s, how long ago "a moment ago" is
  pull: 107,                    // px/s of difference that already pull it quite hard
  long: 0.21, flat: 0.35,       // speeding up: at most this much longer, and this much flatter
  short: 0.26, tall: 0.24,      // braking: at most this much shorter, and this much taller
  skin: 14.9, calm: 0.89,       // the spring of its skin: how quickly it gives, how little it wobbles after
  tail: 1.2,                    // its front stays with the hand and its tail trails: 1 for exactly that
  land: 0.875,                  // on its own it overshoots a little: 1 for not at all
  keep: 0.5,                    // how much of the hand's speed it has when it is thrown
  size: 130,                    // px; a larger drop gives no more than one of this size
};

const ease = (dt, time) => 1 - Math.exp(-dt / time);

export class Water {
  constructor() {
    this.x = new Spring(); this.y = new Spring();                // where its middle is, and where it should be
    this.ex = new Spring(); this.ey = new Spring();              // how much wider and taller than at rest: 0.1 is a tenth
    this.calm();
  }

  /** Round, still, and with no memory of having moved. */
  calm() {
    this.ex.jump(0); this.ey.jump(0);
    this.was = { x: this.x.x, y: this.y.x }; this.hand = null;
    this.v = this.v1 = this.v2 = this.wx = this.wy = 0;
  }
  jump(x, y) { this.x.jump(x); this.y.jump(y); this.calm(); }

  /** Sends it to (x, y). In a hand it goes along at once, on its own it flies there. */
  aim(x, y, inHand) {
    if (inHand) { this.hand ||= { x: 0, y: 0 }; this.x.x += x - this.x.to; this.y.x += y - this.y.to; }
    else if (this.hand) { this.x.v += this.hand.x * water.keep; this.y.v += this.hand.y * water.keep; this.hand = null; }
    this.x.to = x; this.y.to = y;
  }

  /** `speed` is how quickly it flies, `stretch` how much it gives: 0 for a stone, 1 for water. `scale`: how much larger than usual everything is. */
  step(dt, speed, stretch = 1, scale = 1) {
    const { x, y, ex, ey, was, hand } = this, c = water;
    x.step(dt, speed, c.land); y.step(dt, speed, c.land);
    const vx = (x.x - was.x) / dt, vy = (y.x - was.y) / dt, v = this.v = Math.hypot(vx, vy);
    was.x = x.x; was.y = y.x;
    if (hand) { const f = ease(dt, 0.03); hand.x += (vx - hand.x) * f; hand.y += (vy - hand.y) * f; }
    if (v > 30 * scale) { const f = ease(dt, 0.024); this.wx += (vx / v - this.wx) * f; this.wy += (vy / v - this.wy) * f; }      // the way it goes
    this.v1 += (v - this.v1) * ease(dt, c.lag); this.v2 += (this.v1 - this.v2) * ease(dt, c.lag);      // its speed, and its speed a moment ago
    const k = Math.tanh((this.v1 - this.v2) / (c.pull * scale)) * stretch, along = k * (k > 0 ? c.long : c.short), across = -k * (k > 0 ? c.flat : c.tall);
    const n = this.wx ** 2 + this.wy ** 2, p = n ? this.wx ** 2 / n : 1;                                // 1 for a way along x, 0 for one along y
    ex.to = along * p + across * (1 - p); ey.to = along * (1 - p) + across * p;
    ex.step(dt, c.skin, c.calm); ey.step(dt, c.skin, c.calm);
  }

  /** What it fills now if it is w x h at rest. x and y are its middle. */
  box(w, h, scale = 1) {
    const size = water.size * scale, W = w + this.ex.x * Math.min(w, size), H = h + this.ey.x * Math.min(h, size), d = water.tail / 2;
    return { x: this.x.x - this.wx * (W - w) * d, y: this.y.x - this.wy * (H - h) * d, w: W, h: H };
  }

  still() { return this.x.still() && this.y.still() && this.ex.still(0.002) && this.ey.still(0.002) && this.v2 < 12; }
}
