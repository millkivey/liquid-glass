// What is seen through glass that somebody carries about. The page lies still, and yet it goes along a little, as if the
// glass were full of water: it is taken along when the glass sets off, runs on when it stops, and sways until it is calm
// again. At the rim it is held, in the middle it is free, and there everything comes a moment later than further out.
// Only arithmetic here. In Chromium a filter shows it, see Swim in lens.js, in Safari and Firefox a shader, see shader.js.
import { Spring } from './spring.js';

export const swaying = {
  take: 0.035,                  // s: as far as the glass goes in this time, the page goes along
  most: 0.085, far: 24,         // but at most so much of the smaller side of the glass, and no more than so many px
  pace: 16, size: 230,          // how quickly it sways in glass of this size, px. In a small piece it is quicker
  out: 0.42, mid: 0.3,          // how soon it is calm: further out, and in the middle
  over: 1.7,                    // and so many times as far it may get when it runs on
};
/** The furthest the page ever gets, px. */
export const reachOf = (side, much) => Math.min(swaying.far, swaying.most * side) * swaying.over * much;

export class Sway {
  constructor() { this.out = [new Spring(), new Spring()]; this.mid = [new Spring(), new Spring()]; }

  /** vx and vy: how fast the glass goes, px/s. side: its smaller side, px. much: 0 for a stone, 1 for water. */
  step(dt, vx, vy, side, much = 1) {
    const c = swaying, { out, mid } = this, v = Math.hypot(vx, vy), reach = reachOf(side, much), most = reach / c.over, go = v > 1 && most ? (most * Math.tanh((v * c.take * much) / most)) / v : 0;
    const pace = c.pace * Math.max(0.8, Math.min(2, Math.sqrt(c.size / side)));
    out[0].to = vx * go; out[1].to = vy * go;
    for (let left = dt, h; left > 1e-5; left -= h) {
      h = Math.min(left, 0.006);
      for (const i of [0, 1]) { out[i].step(h, pace * 1.25, c.out); mid[i].to = out[i].x; mid[i].step(h, pace, c.mid); }
    }
    for (const s of [out, mid]) { const l = Math.hypot(s[0].x, s[1].x); if (l > reach) for (const e of s) e.x *= reach / l; }
    if (this.still()) this.calm();
    return this.at;
  }
  /** How far the page has gone along: further out across and down, and the same in the middle. */
  get at() { const { out: [a, b], mid: [c, d] } = this; return [a.x, b.x, c.x, d.x]; }
  still() { return [...this.out, ...this.mid].every((s) => Math.abs(s.x) < 0.06 && Math.abs(s.to) < 0.06 && Math.abs(s.v) < 1.2); }
  calm() { for (const s of [...this.out, ...this.mid]) s.jump(0); }
}
