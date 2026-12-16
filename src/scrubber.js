// The bar under a film. It has no knob: a finger takes hold of it anywhere, the bar swells and goes
// along. Pulled past its end it stretches. Underneath is the browser's own range input.
import { Spring, animate, stop, calm } from './spring.js';
import { addStyle } from './style.js';
import { cssOptions, clean, make, listener, onSet, setValue } from './base.js';

const clamp = (v) => Math.max(0, Math.min(1, v));
const SLOP = 3, GIVE = 9;       // px: what is still a tap; how far the bar stretches at most

/** <div data-glass="scrubber"><input type="range"></div> */
export class Scrubber {
  constructor(el, options = {}) {
    addStyle();
    this.el = el; this.own = clean(options);
    const input = this.input = el.querySelector('input');
    if (!input) throw new Error('liquid-glass: lg-scrubber needs an <input> inside');
    el.classList.add('lg-host', 'lg-scrubber');
    this.track = make('lg-track', el); this.fill = make('lg-fill', this.track); this.track.setAttribute('aria-hidden', 'true');
    this.at = new Spring(); this.grip = new Spring(); this.pull = new Spring();
    this.off = []; this.wire(listener(this.off));
    this.size = new ResizeObserver(() => this.sync(true)); this.size.observe(el);
    this.refresh();
  }
  get flip() { return getComputedStyle(this.el).direction === 'rtl'; }
  range() { const a = +(this.input.min || 0), b = +(this.input.max || 100); return [a, Math.max(b, a)]; }
  value() { const [a, b] = this.range(), f = b > a ? clamp((this.input.value - a) / (b - a)) : 0; return this.flip ? 1 - f : f; }

  wire(on) {
    const { el, input } = this, where = (e) => { const r = el.getBoundingClientRect(); return (e.clientX - r.left) / (r.width || 1); };
    on(el, 'pointerdown', (e) => {
      if (e.button || input.disabled || this.held) return;
      const touch = e.pointerType === 'touch', x = where(e);
      this.held = { id: e.pointerId, x, from: clamp(this.at.x), touch, since: e.timeStamp, was: input.value, w: el.getBoundingClientRect().width || 1 };
      el.dataset.lgHeld = el.dataset.lgHand = ''; this.grip.to = 1; input.focus({ preventScroll: true });
      if (!touch) this.put(x);                                // a mouse points at a place, a finger covers it
      animate(this);
    });
    on(el, 'mousedown', (e) => e.preventDefault());           // no text gets selected, and the focus stays on the input
    on(window, 'pointermove', (e) => {
      const p = this.held; if (p?.id !== e.pointerId) return;
      let d = where(e) - p.x;
      if (p.touch) {
        if (!p.moved) { if (Math.abs(d) * p.w < SLOP) return; p.moved = true; p.x += Math.sign(d) * (SLOP / p.w); d = where(e) - p.x; }
        this.put(p.from + d);
      } else this.put(where(e));
    }, { passive: true });
    const let_go = (e) => {
      const p = this.held; if (p?.id !== e.pointerId) return;
      if (p.touch && !p.moved && e.type === 'pointerup' && e.timeStamp - p.since < 350) this.put(p.x);
      this.held = null; delete el.dataset.lgHeld; this.grip.to = this.pull.to = 0; animate(this);
      if (input.value !== p.was) input.dispatchEvent(new Event('change', { bubbles: true }));
      this.sync();
    };
    on(window, 'pointerup', let_go); on(window, 'pointercancel', let_go);
    for (const n of ['keydown', 'blur']) on(input, n, () => { if (!this.held) delete el.dataset.lgHand; });      // the focus ring is for the keyboard only
    on(input, 'input', () => this.sync()); on(input, 'change', () => this.sync());
    on(document, 'reset', (e) => { if (e.target === input.form) setTimeout(() => this.sync()); });
    this.off.push(onSet(input, 'value', () => this.sync()));      // a film that plays moves the bar from a script
    const seen = new MutationObserver(() => this.sync()); seen.observe(input, { attributes: true, attributeFilter: ['min', 'max', 'value', 'step'] }); this.off.push(() => seen.disconnect());
  }

  /** The finger is at `f` (0 left, 1 right; it may be outside). The bar follows it, the input gets the nearest step. */
  put(f) {
    const { input, at, pull, el } = this, [a, b] = this.range(), q = clamp(f), was = input.value;
    at.to = q; if (this.held?.touch && this.held.moved) at.jump(q);
    pull.to = GIVE * Math.tanh(((f - q) * el.offsetWidth) / 110);
    setValue(input, a + (this.flip ? 1 - q : q) * (b - a));
    if (input.value !== was) input.dispatchEvent(new Event('input', { bubbles: true }));
    animate(this);
  }

  sync(now) {
    if (this.held || this.dead) return this;
    const f = this.value(), far = Math.abs(f - this.at.x) * this.el.offsetWidth;
    if (now || calm() || (far < 2 && this.at.still(0.02))) { this.at.jump(f); this.draw(); } else { this.at.to = f; animate(this); }
    return this;
  }

  tick(dt) {
    const { at, grip, pull, held } = this;
    if (calm()) { at.jump(at.to); grip.jump(grip.to); pull.jump(0); } else {
      at.step(dt, held ? 55 : 32, 1); grip.step(dt, held ? 34 : 28, held ? 0.72 : 0.9); pull.step(dt, held ? 40 : 17, held ? 1 : 0.42);
    }
    const done = at.still(0.0004) && grip.still(0.004) && pull.still(0.05);
    if (done) [at, grip, pull].forEach((s) => s.jump(s.to));
    this.draw();
    return !done;
  }

  draw() {
    const { track, fill, at, o } = this, g = this.grip.x, p = this.pull.x, H = this.el.clientHeight, h = Math.min(H, o.bar * (1 + 0.85 * g) * (1 - Math.abs(p) * 0.011)), wide = 4 * g;
    Object.assign(track.style, { height: h.toFixed(2) + 'px', top: ((H - h) / 2).toFixed(2) + 'px', left: (-wide + (p < 0 ? p : p * 0.3)).toFixed(2) + 'px', right: (-wide - (p > 0 ? p : p * 0.3)).toFixed(2) + 'px' });
    const f = clamp(at.x); fill.style.transform = `translateX(${((this.flip ? f : f - 1) * 100).toFixed(3)}%)`;
  }

  refresh() { this.o = { bar: 8, ...cssOptions(this.el), ...this.own }; return this.sync(true); }
  set(options) { Object.assign(this.own, clean(options)); return this.refresh(); }
  destroy() { this.dead = true; stop(this); this.off.forEach((f) => f()); this.size.disconnect(); this.track.remove(); delete this.el.dataset.lgHeld; delete this.el.dataset.lgHand; this.el.classList.remove('lg-host', 'lg-scrubber'); }
}
