// A switch and a slider. Underneath they are the browser's own checkbox and range, so
// forms, labels, keyboards and screen readers work without any help from here.
import { Drop, cut, rehearse } from './drop.js';
import { Groove, groovesAhead } from './groove.js';
import { addStyle } from './style.js';
import { play } from './sound.js';
import { cssOptions, make, sourceOf, paneUnder, clean, listener, onSet } from './base.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const JUMP = 12;      // px: a held knob goes along with the hand, but over a longer step it flies
// A knob is small, so it has a narrower rim than the drop of a tab bar, and it grows more. The rim is round and looks far
// inwards, up to the track: the colour of the track runs along the edge and thins out there. The rainbow comes only with
// the movement, as a glint. Were the colours of the track to part, as they do in a tab bar, so thin a line would fall to pieces.
const knob = { profile: 'soft', bezel: 6, depth: 16, gap: 13, zoom: 1, grow: 0.38, wide: 1, rainbow: 0, glint: 1, fine: 3, melt: 0.85, sway: 0 };

class Control {
  constructor(el, options, drop, cls) {
    addStyle();
    this.el = el; this.o = clean(options); this.input = el.querySelector('input');
    if (!this.input) throw new Error(`liquid-glass: ${cls} needs an <input> inside`);
    el.classList.add('lg-host', cls);
    this.track = make('lg-track', el); this.fill = make('lg-fill', this.track);
    this.track.setAttribute('aria-hidden', 'true');
    this.drop = new Drop(el, { ...drop, ...cssOptions(el, '--glass-drop-'), ...clean(this.o.drop) }, (rect, k) => this.frame(rect, k), paneUnder(el)?.way);
    this.drop.rest.classList.add('lg-knob'); this.drop.ghost?.classList.add('lg-knob');
    if (this.drop.space) { this.groove = new Groove(this.drop, this.track, this.fill); this.look(); groovesAhead(); }
    this.off = []; this.listen = listener(this.off);
    this.size = new ResizeObserver(() => this.sync(true)); this.size.observe(el);
    this.wire(); this.sync(true); rehearse(this.drop);
    this.listen(document, 'reset', (e) => { if (e.target === this.input.form) setTimeout(() => this.sync()); });
  }

  /** 0..1, where the knob is right now. */
  show(f) { this.paint(this.fill, f); if (this.copy) this.paint(this.copy.firstChild, f); }

  frame(rect, k) {
    const { x0, x1, w } = this.g, f = clamp((this.drop.m.x.x - w / 2 - x0) / (x1 - x0 || 1), 0, 1);
    if (this.groove) {                                         // Safari, Firefox: what lies under the glass is drawn there, and the track has a hole
      const up = k > 0.004, t = this.track, { drop } = this; if (up && !this.up) { this.up = up; this.look(); } this.up = up;
      let bent = up;
      if (drop.lent) bent = this.groove.draw(rect, k, this.inked(f));
      else if (up) {
        if (!this.copy) { this.copy = drop.space.appendChild(t.cloneNode(true)); drop.space.appendChild(drop.ghost); }
        Object.assign(this.copy.style, { inset: 'auto', clipPath: '', left: t.offsetLeft + 'px', top: t.offsetTop + 'px', width: t.offsetWidth + 'px', height: t.offsetHeight + 'px' });
      }
      cut(t, bent ? rect : null, t.offsetLeft, t.offsetTop, t.offsetWidth, t.offsetHeight);
    }
    this.show(f); this.onshow?.(f);
    if (this.landing && this.drop.left < w * 0.12) { this.landing = false; if (!this.held) this.drop.lift(false); this.landed?.(); }
  }
  /**
   * What is there to bend? Asked at every lift, because the page may have got another picture or another theme since. On a
   * plain page, and on a panel of glass, the track is all there is to see. But a picture is bent as well, and that takes a copy of it.
   */
  look() {
    const source = sourceOf(this.el, this.o.source), p = source && paneUnder(this.el), { rainbow, blur } = this.drop.o, alone = (!source || !!p) && !rainbow && !blur && this.groove.able;
    if (!alone) this.groove.rest();
    this.drop.lend(alone); if (!alone) this.soak(source, p);
  }
  /** On a panel of glass the copy is tinted like the panel. */
  soak(source, p) {
    const { space } = this.drop;
    this.drop.reflect(source, p ? `saturate(${p.o.saturate})` : '', this.o.source);
    if (p && !this.wash) { this.wash = make('lg-wash lg-flood'); space.insertBefore(this.wash, this.copy || null); }
    if (this.wash) Object.assign(this.wash.style, { display: p ? '' : 'none', background: p ? getComputedStyle(p.tint).backgroundColor : '', opacity: p?.tint.style.opacity || '' });
  }
  sync(now) {
    const W = this.el.clientWidth, H = this.el.clientHeight;
    if (!W) return this;
    this.g = this.measure(W, H, cssOptions(this.el).scale || 1);
    const { x0, x1, y, w, h } = this.g, x = x0 + (x1 - x0) * this.value();
    if (Math.abs(h / 24 - this.drop.o.scale) > 0.02) this.drop.set({ scale: h / 24 });      // a larger knob is a thicker piece of glass
    this.drop.aim({ x, y, w, h }, h / 2, !!this.held && Math.abs(x - this.drop.goal) < JUMP);
    if (now) this.drop.jump();
    return this;
  }
  refresh() { return this.sync(); }
  set({ drop, ...o } = {}) { Object.assign(this.o, clean(o)); if (drop) this.drop.set(drop); return this.sync(true); }
  destroy() { this.dead = true; this.off.forEach((f) => f()); this.size.disconnect(); this.groove?.rest(); this.drop.destroy(); this.track.remove(); this.el.classList.remove('lg-host', 'lg-switch', 'lg-slider'); }
}

/** <label data-glass="switch"><input type="checkbox"></label> */
export class Switch extends Control {
  constructor(el, options = {}) { super(el, options, { ...knob, speed: 21 }, 'lg-switch'); }
  measure(W, H) { const a = H / 14, h = H - a * 2, w = Math.round(h * 1.6); return { x0: a, x1: W - a - w, y: a, w, h }; }
  value() { const on = this.input.checked ? 1 : 0; return getComputedStyle(this.el).direction === 'rtl' ? 1 - on : on; }
  paint(fill, f) { fill.style.opacity = getComputedStyle(this.el).direction === 'rtl' ? 1 - f : f; }
  /** The same, for the shader: how much there is of the second colour, where that ends, and on which side of it it lies. */
  inked(f) { return { much: getComputedStyle(this.el).direction === 'rtl' ? 1 - f : f, end: 1e5, side: 1 }; }
  wire() {
    const { el, input } = this, at = (e) => { const r = el.getBoundingClientRect(); return ((e.clientX - r.left) / r.width) * el.offsetWidth; };
    this.listen(el, 'pointerdown', (e) => {
      if (e.button || input.disabled) return;
      this.mine = e.isTrusted;
      this.held = { id: e.pointerId, from: at(e), x: this.drop.goal, was: this.drop.goal };
      this.drop.lift(true);
    });
    this.listen(window, 'pointermove', (e) => {
      const p = this.held; if (!p || p.id !== e.pointerId) return;
      const d = at(e) - p.from; if (Math.abs(d) > 4) p.moved = true;
      if (!p.moved) return;
      const { x0, x1, y, w, h } = this.g, q = clamp(p.was + d, x0, x1), over = p.was + d - q;
      p.x = q; this.drop.aim({ x: q + over / (1 + Math.abs(over) / 6), y, w, h }, undefined, true);
    }, { passive: true });
    const let_go = (e) => {
      const p = this.held; if (!p || p.id !== e.pointerId) return;
      this.held = null; this.landing = true;
      if (p.moved) {
        this.eat = performance.now();
        const { x0, x1 } = this.g, right = p.x > (x0 + x1) / 2 ? 1 : 0;
        if (right !== this.value()) input.click(); else this.sync();
      } else if (e.type === 'pointercancel') this.sync();
      else setTimeout(() => { if (this.landing) this.sync(); }, 30);      // the click that follows flips it first
    };
    this.listen(window, 'pointerup', let_go); this.listen(window, 'pointercancel', let_go);
    this.listen(el, 'click', (e) => { if (!e.isTrusted) return; if (this.eat && performance.now() - this.eat < 80) { e.preventDefault(); e.stopPropagation(); } else this.mine = true; this.eat = 0; }, true);
    this.listen(input, 'change', () => { this.sent = !!this.mine; this.mine = false; if (!this.held) this.hop(); });
    // `checked` set from a script fires no event, but it does start this 1 ms CSS transition
    this.listen(input, 'transitionrun', () => { if (!this.held) this.hop(); });
  }
  /** If somebody has turned it, and not the page itself, that can be heard. On is a little higher than off. */
  landed() { if (this.sent) { this.sent = false; play('drop', { loud: 0.26, pitch: this.input.checked ? 1 : 0.84 }); } }
  hop() { if (this.drop.goal !== this.g.x0 + (this.g.x1 - this.g.x0) * this.value()) { this.drop.lift(true); this.landing = true; } this.sync(); }
}

/** <div data-glass="slider"><input type="range"></div> */
export class Slider extends Control {
  constructor(el, options = {}) { super(el, options, { ...knob, bezel: 8, depth: 18, gap: 14, speed: 30 }, 'lg-slider'); }
  measure(W, H, scale) { const h = Math.min(24 * scale, H), w = Math.round(h * 1.6); return { x0: 0, x1: W - w, y: (H - h) / 2, w, h }; }
  value() {
    const i = this.input, a = +(i.min || 0), b = +(i.max || 100), f = b > a ? (i.value - a) / (b - a) : 0;
    return getComputedStyle(this.el).direction === 'rtl' ? 1 - f : f;
  }
  paint(fill, f) { const { w, x1 } = this.g, p = (w / 2 + f * x1).toFixed(2) + 'px', rtl = getComputedStyle(this.el).direction === 'rtl'; fill.style.clipPath = rtl ? `inset(0 0 0 ${p})` : `inset(0 calc(100% - ${p}) 0 0)`; }
  inked(f) { const { w, x1 } = this.g; return { much: 1, end: this.track.offsetLeft + w / 2 + f * x1, side: getComputedStyle(this.el).direction === 'rtl' ? -1 : 1 }; }
  wire() {
    this.listen(this.input, 'pointerdown', (e) => { if (!e.button && !this.input.disabled) { this.held = { id: e.pointerId }; this.drop.lift(true); } });
    const let_go = (e) => { if (this.held?.id === e.pointerId) { this.held = null; this.landing = true; this.sync(); } };
    this.listen(window, 'pointerup', let_go); this.listen(window, 'pointercancel', let_go);
    this.listen(this.input, 'input', () => this.sync());
    this.listen(this.input, 'change', () => this.sync());
    this.seen = new MutationObserver(() => this.sync()); this.seen.observe(this.input, { attributes: true, attributeFilter: ['min', 'max', 'value', 'step'] });
    this.off.push(() => this.seen.disconnect(), onSet(this.input, 'value', () => this.sync()));
  }
}
