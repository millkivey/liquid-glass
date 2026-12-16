// What is heard of a word that breaks up and comes together, and when. Of many drops at once only a few
// are heard, or it would be rain. A small drop sounds higher than a large one, as it does in a sink.
import { config } from './base.js';
import { play } from './sound.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), any = (a, b) => a + (b - a) * Math.random();

export class Voice {
  constructor(word) { this.word = word; this.next = 0; }

  /** What has been scrolled out of sight is not heard either. */
  get near() { if (!(config.sound > 0)) return false; const p = this.at = this.word.pane.getBoundingClientRect(); return p.width > 0 && p.bottom > 0 && p.top < innerHeight; }
  /** From the left of the window to the right. */
  side(x) { const p = this.at, { b0 } = this.word; return 0.7 * clamp(((p.left + (x * p.width) / b0.w) / innerWidth) * 2 - 1, -1, 1); }

  drop(b, loud) {
    const { list } = this.word.beads, usual = list.reduce((n, o) => n + o.r, 0) / list.length;
    play('drop', { loud: loud * any(0.6, 1.1), pitch: clamp(usual / b.r, 0.78, 1.5), pan: this.side(b.x) });
  }

  /** Somebody has struck the word. */
  struck() {
    const { beads } = this.word, { loose } = beads; beads.loose = []; if (!loose.length || !this.near) return;
    play('splash', { loud: 0.3 + 0.25 * Math.min(1, loose.length / 14), pitch: any(0.92, 1.08), pan: this.side(loose.reduce((n, b) => n + b.x, 0) / loose.length) });
    this.next = performance.now() + 420;
  }

  /** After every step. Drops are heard when they leave and, more softly, when they come home; in between the water trickles, the more the faster it moves. */
  step(dt) {
    const { beads, b0 } = this.word, { loose, home, list } = beads, some = loose.length ? loose : home, now = performance.now();
    beads.loose = []; beads.home = [];
    const drop = some.length > 0 && now > this.next, out = drop ? [] : list.filter((b) => b.out), haste = out.reduce((n, b) => n + Math.min(1, Math.hypot(b.vx, b.vy) / b0.size), 0), trickle = Math.random() < Math.min(26, haste * 1.6) * dt;
    if (!(drop || trickle) || !this.near) return;             // the page is asked where the word is only when there is something to be heard
    if (drop) { this.drop(some[some.length >> 1], some === loose ? 0.3 : 0.2); this.next = now + (some === loose ? 80 : 125) * any(0.7, 1.5); }
    else play('trickle', { loud: any(0.05, 0.16), pan: this.side(out[Math.floor(Math.random() * out.length)].x) });
  }
}
