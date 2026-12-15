// A button of glass: a ring of light around a clear middle. Under a finger it swells,
// gets brighter and leans after the touch, then springs back.
import { Pane } from './pane.js';
import { Spring, animate, stop, calm } from './spring.js';
import { config, make, nudge } from './base.js';

const soft = (d, most) => most * Math.tanh(d / (most * 6));
const looks = {
  light: { shine: 0.96, side: 0.28, back: 1, glow: 0.2, shade: 0.12 },
  dark: { shine: 0.27, side: 0.4, back: 0.4, glow: 0, shade: 0.04 },
  solid: { shine: 0.5, side: 0.36, back: 0.72, glow: 0.07, shade: 0.05 },
};

export class Button extends Pane {
  constructor(el, options = {}) {
    super(el, options);
    el.classList.add('lg-button');
    this.glow = make('lg-glow', this.pane);
    this.press = new Spring(); this.x = new Spring(); this.y = new Spring();
    this.down = (e) => {
      if (e.button || el.disabled) return;
      this.id = e.pointerId; this.box0 = el.getBoundingClientRect(); this.press.to = 1; this.hand ||= nudge(el); this.move(e); animate(this);
      addEventListener('pointermove', this.move, { passive: true }); addEventListener('pointerup', this.lift); addEventListener('pointercancel', this.lift);
    };
    this.move = (e) => {
      if (e.pointerId !== this.id) return;
      const b = this.box0, dx = e.clientX - b.left - b.width / 2, dy = e.clientY - b.top - b.height / 2;
      this.glow.style.setProperty('--lg-x', ((e.clientX - b.left) / b.width) * 100 + '%'); this.glow.style.setProperty('--lg-y', ((e.clientY - b.top) / b.height) * 100 + '%');
      const out = (d, half) => Math.sign(d) * Math.max(0, Math.abs(d) - half * 0.4);
      this.x.to = soft(out(dx, b.width / 2), 10); this.y.to = soft(out(dy, b.height / 2), 10); animate(this);
    };
    this.lift = (e) => { if (e.pointerId !== this.id) return; this.press.to = this.x.to = this.y.to = 0; this.unhook(); animate(this); };
    el.addEventListener('pointerdown', this.down);
  }
  touches() { return ['scale', 'translate']; }

  // A coloured button is a colour first and glass second: it keeps its background whole.
  thin([r, g, b, a]) { this.solid = a > 0.5 && Math.max(r, g, b) - Math.min(r, g, b) > 45; return this.solid ? `rgba(${r},${g},${b},${a})` : super.thin([r, g, b, a]); }
  paint() { this.solid = false; super.paint(); if (!this.tint.style.background && this.tone === 'dark') this.tint.style.background = 'linear-gradient(rgba(255,255,255,.14),rgba(255,255,255,.08))'; }
  looks(tone, tint) { return { bezel: 12, depth: 14, gap: 6, ...looks[this.solid || (tint > 0.75 && tone === 'dark') ? 'solid' : tone] }; }

  unhook() { removeEventListener('pointermove', this.move); removeEventListener('pointerup', this.lift); removeEventListener('pointercancel', this.lift); }
  tick(dt) {
    const { press, x, y, el } = this, held = press.to;
    press.step(dt, held ? 26 : 17, held ? 0.7 : 0.5); x.step(dt, 20, held ? 0.9 : 0.5); y.step(dt, 20, held ? 0.9 : 0.5);
    const done = press.still(0.002) && x.still() && y.still();
    if (done) [press, x, y].forEach((s) => s.jump(s.to));
    this.glow.style.opacity = Math.max(0, Math.min(1, press.x)).toFixed(3);
    if (!calm()) {
      // it grows as a whole, by about 10 px on each side, so the words on it keep their shape
      const w = el.offsetWidth, h = el.offsetHeight, swell = 1 + Math.min(0.2, 20 / w) * press.x;
      const sx = swell + (Math.abs(x.x) * 0.9 - Math.abs(y.x) * 0.35) / w, sy = swell + (Math.abs(y.x) * 0.9 - Math.abs(x.x) * 0.35) / h;
      this.hand?.put(x.x, y.x, sx, sy);
      if (config.engine === 'copy') this.mirror?.sync();
    }
    if (done && !held) { this.hand?.end(); this.hand = null; }
    return !done;
  }
  destroy() { stop(this); this.unhook(); this.hand?.end(); this.el.removeEventListener('pointerdown', this.down); this.el.classList.remove('lg-button'); super.destroy(); }
}
