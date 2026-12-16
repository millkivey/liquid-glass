// How glass comes and goes. It does not fade. It starts to bend the light behind it, a little larger
// than it is going to be, and what lies on it is first seen through it: huge, soft and pulled out
// towards the rim. Then both find their size. On the way out it simply melts.
import { Spring, animate, stop, calm } from './spring.js';
import { Lens } from './lens.js';
import { boxBend } from './paint.js';
import { config, rectIn, rgba, visible } from './base.js';

const part = (v) => Math.max(0, Math.min(1, v));
const LARGER = 0.16, NEAR = 1.75;

export class Appear {
  constructor(pane) {
    this.pane = pane; this.to = 1; this.far = 0;
    this.glass = new Spring(1); this.size = new Spring(1); this.ink = new Spring(1);
  }

  go(to, now) {
    const { el } = this.pane, all = [this.glass, this.size, this.ink];
    if (to === this.to && !now) return;
    this.to = to; el.inert = !to; delete el.dataset.lgAway;
    if (now || calm()) { all.forEach((s) => s.jump(to)); this.draw(); if (now && !to) (window.requestIdleCallback || setTimeout)(() => this.pane.dead || this.grind()); return this.end(); }
    // How far the content starts from its place. Changed only where nothing would be seen to jump.
    if (to && this.ink.x < 0.03) this.far = 1; else if (!to && this.ink.x > 0.97) this.far = 0.12;
    this.wait = to ? 0.04 : 0.02;
    this.look(); this.draw(); animate(this);
  }

  /**
   * One thing alone in the middle, like the sign on a button, goes through a lens of the same shape as the glass. Safari
   * and Firefox work such a lens out on the processor: there it only comes closer and gets sharp, as CSS can do it.
   */
  grind() {
    const { el } = this.pane, kids = [...el.children].filter((e) => e.localName !== 'lg-layer' && getComputedStyle(e).position !== 'absolute'), one = this.one = kids.length === 1 && !kids[0].querySelector('input') && kids[0];
    if (config.engine !== 'live') return;
    const b = one && this.pane.box(), at = one && rectIn(el, one), key = one && [b.w, b.h, at.x, at.y, at.w, at.h].map(Math.round).join();
    if (!one || b.w < 4) { this.lens?.destroy(); this.lens = this.key = null; return; }
    if (this.key !== key) {
      const side = Math.min(b.w, b.h) / 2, map = boxBend(b.w, b.h, b.r, { bezel: side, depth: side * 0.9, gap: side * 0.1, ior: 1.5, profile: 'drop', zoom: NEAR }, Math.min(2, window.devicePixelRatio || 1));
      this.key = key; this.lens ||= new Lens();
      this.lens.set(map, b.w, b.h, { melt: 0, on: at });
    }
  }

  look() {
    const { el } = this.pane; this.grind();
    this.text = [...el.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) && rgba(getComputedStyle(el).color);
    el.dataset.lgComing = this.text ? 'text' : '';
  }

  tick(dt) {
    const { glass, size, ink, to } = this, gone = (this.wait -= dt) <= 0;
    if (to) { glass.to = size.to = 1; if (gone) ink.to = 1; } else { ink.to = 0; if (gone) glass.to = size.to = 0; }
    glass.step(dt, to ? 34 : 26, 1); size.step(dt, to ? 23 : 17, to ? 0.76 : 1); ink.step(dt, to ? 26 : 44, 1);      // a third of a second, both ways
    const done = (to ? [glass, size, ink] : [glass, ink]).every((s) => s.to === to && s.still(0.004));      // once it cannot be seen its size does not matter
    if (done) [glass, size, ink].forEach((s) => s.jump(to));
    this.draw(); if (done) this.end();
    return !done;
  }

  draw() {
    const { pane, lens, one } = this, i = part(this.ink.x), away = (1 - i) * this.far, s = pane.el.style, soft = Math.min(pane.b?.w || 60, pane.b?.h || 60) * 0.1;
    pane.seen = part(this.glass.x); pane.larger = 1 + LARGER * (1 - this.size.x);
    pane.apply(pane.o); pane.pose();
    const clear = part(i * 1.3 - 0.06), blur = visible(this.to ? soft * (1 - i) ** 1.6 : soft * 0.9 * (1 - i)).toFixed(2);
    if (lens) { lens.strength(away); lens.melt(blur); }
    s.setProperty('--lg-ink-o', clear.toFixed(3));
    s.setProperty('--lg-ink-f', lens ? lens.url : +blur || config.engine === 'live' ? `blur(${blur}px)` : 'none');
    s.setProperty('--lg-ink-s', lens ? 1 : (one ? 1 / (1 - (1 - 1 / NEAR) * away) : 1 + 0.1 * away).toFixed(4));
    if (this.text) { const [r, g, b, a] = this.text; s.setProperty('--lg-ink-c', `rgba(${r},${g},${b},${(a * clear).toFixed(3)})`); }
  }

  end() {
    const { el } = this.pane;
    delete el.dataset.lgComing; for (const n of ['o', 'f', 's', 'c']) el.style.removeProperty('--lg-ink-' + n);
    if (!this.to) el.dataset.lgAway = '';
    el.dispatchEvent(new CustomEvent(this.to ? 'glass:shown' : 'glass:hidden', { bubbles: true }));
  }

  destroy() { stop(this); this.to = 1; const { el } = this.pane; delete el.dataset.lgComing; delete el.dataset.lgAway; el.inert = false; this.lens?.destroy(); }
}
