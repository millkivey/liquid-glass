// A bar of tabs, links, buttons or radio labels. The selected one lies under a drop of
// glass: tap another and the drop flies there, or pick the drop up and drag it.
import { Pane } from './pane.js';
import { Drop, cut } from './drop.js';
import { Loupe } from './loupe.js';
import { inkOf } from './copy.js';
import { Spring, animate, stop, calm } from './spring.js';
import { play } from './sound.js';
import { config, cssOptions, filterCss, make, rectIn, isOurs, isDark, sourceOf, radiusOf, onTheme, clean, keepStyle, nudge } from './base.js';

const ITEMS = '[data-glass-item],[role=tab],[role=radio],a,button,label';
// the ways a page may say "this one is selected", most explicit first
const MARKS = ['[aria-selected=true]', '[aria-checked=true]', '[aria-current]:not([aria-current=false])', '[aria-pressed=true]', ':has(input:checked)', '[data-state=active]', '[data-active=true]', '.active', '.is-active', '.selected', '.current'];
const matches = (el, sel) => { try { return el.matches(sel); } catch { return false; } };
const mid = (i) => ({ x: i.x + i.w / 2, y: i.y + i.h / 2 });
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const mix = (a, b, f) => a + (b - a) * f;
/** There are two kinds of drop: one of water, and a loupe. */
const kindOf = (look) => (look.kind === 'loupe' ? Loupe : Drop);

/** A held bar gives way a little: it swells at once, its glass gets denser, and when it is let go it springs back. */
class Give {
  constructor(tabs) { this.tabs = tabs; this.up = new Spring(); }
  to(on, hard) {
    if (calm() || this.up.to === +on) return;
    this.up.to = +on; if (hard) this.up.v -= 16;              // after a real pull it swings back further
    animate(this);
  }
  tick(dt) {
    const { up } = this, { el, bar } = this.tabs;
    if (up.to) up.step(dt, 45, 1); else up.step(dt, 14.4, 0.355);
    const done = up.still(0.002); if (done) up.jump(up.to);
    const held = Math.max(0, up.x); this.tabs.drop.held = held; for (const e of [bar.tint, ...this.tabs.drop.washes]) e.style.setProperty('--lg-held', held.toFixed(3));
    // Not in Safari and Firefox: there everything on the bar would have to be copied again.
    if (this.tabs.way === 'live') {
      const k = 1 + (Math.min(10 * this.tabs.drop.o.scale, el.offsetWidth * 0.026) * up.x) / el.offsetWidth;
      (this.hand ||= nudge(el)).put(0, 0, k, k);
      if (done && !up.to) { this.hand.end(); this.hand = null; }
    }
    return !done;
  }
  destroy() { stop(this); this.hand?.end(); }
}

export class Tabs {
  constructor(el, options = {}) {
    const { drop, bar, ...rest } = options;
    this.el = el; this.on = -1; this.items = []; this.own = clean(drop);
    this.restore = keepStyle(el, ['touch-action', 'translate', 'scale', '--lg-idle', '--lg-accent', '--lg-pill']);
    const look = this.dropLook(rest);
    this.bar = bar === false ? null : new Pane(el, rest, kindOf(look).bar);
    this.way = this.bar?.way ?? config.engine;
    if (!this.bar) el.classList.add('lg-host');
    el.classList.add('lg-tabs');
    this.give = this.bar ? new Give(this) : null;
    this.pour(look);
    this.wire();
    this.read(); this.go(this.marked(), true);
  }

  pour(look) {
    const { el } = this, d = this.drop = new (kindOf(look))(el, look, (rect, k) => this.frame(rect, k), this.way);
    if (this.bar) d.lie(this.bar);
    d.rest.classList.add('lg-pill'); d.ghost?.classList.add('lg-pill');
    d.onrest = () => { if (!this.p?.on && !d.lifted) this.settle(); };
  }

  /* ---- what is on the page ---- */

  read() {
    const { el } = this;
    this.items = [...el.querySelectorAll(ITEMS)]
      .filter((i) => { const up = i.parentElement.closest(ITEMS); return !isOurs(i) && i.offsetWidth && !(up && up !== el && el.contains(up)); })
      .map((i) => {
        i.dataset.lgItem = '';
        const r = rectIn(el, i);
        return { el: i, ...r, r: radiusOf(i, r.w, r.h) };
      });
    const c = this.items.map(mid), same = (k) => c.every((p) => Math.abs(p[k] - c[0][k]) < 4);
    this.axis = same('y') ? 'x' : same('x') ? 'y' : '';
    el.style.touchAction = this.axis === 'y' ? 'pan-x' : 'pan-y';
    this.sorted = this.axis ? [...this.items].sort((a, b) => a[this.axis] - b[this.axis]) : this.items;
    const b = this.bar?.b, gap = (p, s, all) => (b ? Math.min(...this.items.map((t) => Math.min(t[p], all - t[p] - t[s]))) : 0);
    this.drop.axis = this.axis; this.drop.inset = { x: gap('x', 'w', b?.w), y: gap('y', 'h', b?.h) };
    this.colours(); this.stale = true;
    clearTimeout(this.early); this.early = setTimeout(() => { if (!this.dead && this.stale !== 'all' && this.el.dataset.lgLive !== '') this.print(); }, 160);
    this.drop.warm(this.items.map((t) => ({ w: t.w, h: t.h, r: this.roundness(t) })));
  }

  /** The item's own radius, or the one that runs parallel to the bar's corner. */
  roundness(t) {
    const bar = this.bar?.box().r ?? radiusOf(this.el, 1e4, 1e4);
    return Math.min(t.r || (bar ? Math.max(6, bar - Math.min(t.x, t.y)) : 1e3), t.w / 2, t.h / 2);
  }

  /** Both colours are read while nothing moves: later they may be half way through a transition. */
  colours() {
    if (this.el.dataset.lgLive !== undefined || !this.items.length) return;
    const on = this.items[this.on]?.el, colour = (e) => e && getComputedStyle(e).color, cs = getComputedStyle(this.el);
    const idle = colour(this.items.find((i) => i.el !== on && !i.el.matches(':hover'))?.el || on);
    const own = cs.getPropertyValue('--glass-accent').trim(), s = this.el.style;
    s.setProperty('--lg-idle', idle); s.setProperty('--lg-accent', own || colour(on) || idle);
    this.el.toggleAttribute('data-lg-accent', !!own);
    this.night = !isDark(idle); s.setProperty('--lg-pill', (this.bar?.wear?.pills || this.drop.constructor.pills)[+this.night]);
  }

  marked() {
    for (const m of MARKS) { const i = this.items.findIndex((t) => matches(t.el, m)); if (i >= 0) return i; }
    return -1;
  }

  /** Nobody else keeps track of the selection, so it is done here. */
  mark(i) {
    const now = this.items[i].el, all = this.items.map((t) => t.el), was = all.find((e) => e !== now && MARKS.some((m) => matches(e, m)));
    const sel = was && MARKS.find((m) => matches(was, m));
    if (sel?.startsWith('.')) { const c = sel.slice(1); all.forEach((e) => e.classList.toggle(c, e === now)); return; }
    const [, name, value] = sel?.match(/^\[([\w-]+)(?:=(\w+))?/) || [, now.getAttribute('role') === 'tab' ? 'aria-selected' : 'aria-current', 'true'];
    if (name) all.forEach((e) => { if (e === now) e.setAttribute(name, value || 'true'); else if (name === 'aria-current') e.removeAttribute(name); else e.setAttribute(name, name === 'data-state' ? 'inactive' : 'false'); });
  }

  /* ---- moving ---- */

  go(i, instant) {
    if (i < 0 || !this.items[i]) { this.drop.rest.style.display = 'none'; return; }
    const it = this.items[i], far = i !== this.on;
    this.drop.rest.style.display = '';
    this.on = i;
    this.items.forEach((t, n) => t.el.toggleAttribute('data-lg-on', n === i));
    const r = this.roundness(it);
    if (instant || calm()) { this.drop.aim(it, r); this.drop.jump(); this.settle(); this.heard(); return; }
    this.live();
    this.drop.aim(it, r);
    if (this.thrown) { this.landing = 0; this.land(); }                    // let go after a drag: it lies down on the way
    else { if (far) this.drop.lift(true); this.landing = Math.max(1.5, this.drop.left * 0.13); }      // sent there: it lies down when it has almost arrived
  }

  /** The labels once more, in the selected colour. Done ahead of time: an icon in them may have to be loaded first. */
  print() {
    if (this.ink && !this.stale) return;
    const d = this.el.dataset, coming = d.lgComing;
    this.stale = false;
    delete d.lgComing; this.ink = inkOf(this.items); this.drop.print(this.ink, this.night, this.items); if (coming !== undefined) d.lgComing = coming;      // a bar that is just forming is printed as it is going to be
    this.drop.printed(false);
  }

  /** From here until settle() the print is seen under the drop, and follows it. */
  live() {
    if (this.el.dataset.lgLive === '') return;
    this.print();
    if (this.drop.space && !this.drop.deep) {
      this.drop.reflect(sourceOf(this.el, this.bar?.o.source), this.bar ? filterCss({ ...this.drop.glass, blur: 0 }) : '', this.bar?.o.source);
      this.drop.space.append(this.drop.ghost);
    }
    this.drop.printed(true);
    this.el.dataset.lgLive = '';
  }

  settle() {
    if (this.el.dataset.lgLive !== '') return;
    this.items.forEach((t) => { cut(t.el, null); t.was = false; });
    // one more frame under our colours: otherwise the page's own colour transition would replay
    this.el.dataset.lgLive = 'done';
    this.drop.printed(false);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (this.el.dataset.lgLive !== 'done') return;
      delete this.el.dataset.lgLive;
      clearTimeout(this.later); this.later = setTimeout(() => this.colours(), 400);
    }));
  }

  frame(rect, k) {
    if (this.el.dataset.lgLive !== '') return;
    for (const e of this.drop.inks) e.style.setProperty('--lg-big', (1 + (this.drop.o.zoom - 1) * k).toFixed(3));
    for (const t of this.items) {
      const hit = t.x < rect.x + rect.w && t.x + t.w > rect.x && t.y < rect.y + rect.h && t.y + t.h > rect.y;
      if (hit) cut(t.el, rect, t.x, t.y, t.w, t.h); else if (t.was) cut(t.el, null);
      t.was = hit;
    }
    if (this.landing && !this.p?.on && this.drop.left <= this.landing) { this.landing = 0; this.land(); }
  }
  land() { this.drop.lift(false); this.heard(); }
  /** It has reached another tab. If somebody has sent it there, and not the page itself, that can be heard. */
  heard() { if (this.sent) { this.sent = false; play('drop', { loud: 0.3 }); } }

  /* ---- hands ---- */

  point(e) { const r = this.el.getBoundingClientRect(), k = r.width / this.el.offsetWidth || 1; return { x: (e.clientX - r.left) / k, y: (e.clientY - r.top) / k }; }

  nearest(p) {
    let best = -1, far = Infinity;
    this.items.forEach((t, i) => {
      if (t.el.disabled || t.el.getAttribute('aria-disabled') === 'true') return;
      const dx = Math.max(t.x - p.x, 0, p.x - t.x - t.w), dy = Math.max(t.y - p.y, 0, p.y - t.y - t.h), c = mid(t);
      const d = dx * dx + dy * dy + 1e-4 * ((c.x - p.x) ** 2 + (c.y - p.y) ** 2);
      if (d < far) { far = d; best = i; }
    });
    return best;
  }

  /** Where the drop should be for a finger at p: on the line of items, a little further at its ends. */
  follow(p) {
    const { axis, sorted: s } = this;
    if (!axis) { const t = this.items[this.nearest(p)]; return { w: t.w, h: t.h, x: p.x - t.w / 2, y: p.y - t.h / 2 }; }
    const c = (t) => mid(t)[axis], q = clamp(p[axis], c(s[0]), c(s[s.length - 1])), over = p[axis] - q;
    let n = 0; while (n < s.length - 2 && q > c(s[n + 1])) n++;
    const a = s[n], b = s[n + 1] || a, f = clamp((q - c(a)) / (c(b) - c(a) || 1), 0, 1);
    const w = mix(a.w, b.w, f), h = mix(a.h, b.h, f), m = { x: mix(mid(a).x, mid(b).x, f), y: mix(mid(a).y, mid(b).y, f) };
    const z = this.drop.o.scale; m[axis] = q + 3 * z * Math.tanh(over / (40 * z));
    return { w, h, x: m.x - w / 2, y: m.y - h / 2 };
  }

  grab() {
    const p = this.p; if (calm()) return;
    clearTimeout(this.lost); p.on = true;
    const c = mid(this.items[p.i]); p.dx = p.at.x - c.x; p.dy = p.at.y - c.y;      // wherever the item is touched, the drop comes to its middle
    this.live(); this.give?.to(true); this.drop.lift(true); this.landing = 0; this.drag(false);
  }
  drag(inHand) { const p = this.p; this.drop.aim(this.follow({ x: p.at.x - p.dx, y: p.at.y - p.dy }), undefined, inHand); }

  /** Let go over item i. */
  release(i, p) {
    this.thrown = p.moved;
    if (i === this.on) this.go(i);
    else {
      if (p.moved) this.items[i].el.click();                  // if it was held still, the click that follows picks it
      this.lost = setTimeout(() => { if (!this.p && !this.landing && this.drop.lifted) this.go(this.on); }, 400);      // the page wanted none of it: back
    }
    this.thrown = false;
  }

  wire() {
    const { el } = this, on = (t, n, f, o) => { t.addEventListener(n, f, o); (this.off ||= []).push(() => t.removeEventListener(n, f, o)); };
    on(el, 'pointerdown', (e) => {
      if (e.button || this.p || !this.items.length) return;
      const at = this.point(e), i = this.nearest(at);
      if (i < 0) return;
      this.p = { id: e.pointerId, i, at, from: at, trail: [[performance.now(), at]] }; this.mine = e.isTrusted;
      this.grab();
    });
    on(window, 'pointermove', (e) => {
      const p = this.p; if (!p || e.pointerId !== p.id) return;
      p.at = this.point(e); p.trail.push([performance.now(), p.at]);
      if (Math.hypot(p.at.x - p.from.x, p.at.y - p.from.y) > 5) p.moved = true;
      if (p.on) this.drag(true);
    }, { passive: true });
    on(window, 'pointerup', (e) => {
      const p = this.p; if (!p || e.pointerId !== p.id) return;
      this.p = null; this.give?.to(false, p.moved);
      if (!p.on) return;                                       // nothing moves here: the click that follows does the rest
      const q = { x: p.at.x - p.dx, y: p.at.y - p.dy };
      let i = p.moved ? this.nearest(q) : p.i;
      if (p.moved && i === this.on) {                          // a short flick: over to the neighbour it was heading for
        const now = performance.now(), trail = p.trail.filter(([t]) => now - t < 80), [t0, a] = trail[0] || [now, p.at], t = this.items[i], k = 90 / Math.max(16, now - t0);
        i = this.nearest({ x: q.x + clamp((p.at.x - a.x) * k, -t.w * 0.7, t.w * 0.7), y: q.y + clamp((p.at.y - a.y) * k, -t.h * 0.7, t.h * 0.7) });
      }
      if (p.moved) this.eat = performance.now();
      this.release(i, p);
    });
    on(window, 'pointercancel', (e) => { const p = this.p; if (p && e.pointerId === p.id) { this.p = null; this.give?.to(false); if (p.on) this.go(this.on); } });
    // after a drag the browser still sends a click to whatever is under the finger
    on(el, 'click', (e) => { if (!e.isTrusted) return; if (this.eat && performance.now() - this.eat < 80) { e.stopPropagation(); e.preventDefault(); } else this.mine = true; this.eat = 0; }, true);
    on(el, 'click', (e) => {
      const i = this.items.findIndex((t) => t.el.contains(e.target));
      if (i >= 0) this.pick(i);
      else if (e.isTrusted) { const n = this.nearest(this.point(e)); if (n >= 0) this.items[n].el.click(); }   // the click fell through the hole under the drop
    });
    on(el, 'change', () => this.sync());
    on(el, 'dragstart', (e) => e.preventDefault());
    on(el, 'keydown', (e) => {
      if (e.defaultPrevented || el.getAttribute('role') !== 'tablist') return;
      const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key], n = this.items.length;
      const at = this.items.findIndex((t) => t.el === document.activeElement);
      const to = e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : step && at >= 0 ? (at + step + n) % n : -1;
      if (to >= 0) { e.preventDefault(); this.mine = e.isTrusted; this.items[to].el.focus(); this.items[to].el.click(); }
    });
    this.seen = new MutationObserver((list) => {
      if (list.every((m) => isOurs(m.target) || (m.type === 'childList' && [...m.addedNodes, ...m.removedNodes].every((n) => n.localName === 'lg-layer')))) return;
      if (list.some((m) => m.type !== 'attributes')) this.stale = 'all';
      cancelAnimationFrame(this.soon); this.soon = requestAnimationFrame(() => this.sync());
    });
    this.seen.observe(el, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['aria-selected', 'aria-checked', 'aria-current', 'aria-pressed', 'class', 'data-state', 'data-active'] });
    this.size = new ResizeObserver(() => { cancelAnimationFrame(this.soon2); this.soon2 = requestAnimationFrame(() => this.refresh()); });
    this.size.observe(el);
    this.offTheme = onTheme(() => this.refresh());
    document.fonts?.ready.then(() => this.refresh());
  }

  pick(i) {
    const was = this.on;
    this.sent = i !== was && !!this.mine; this.mine = false;
    this.go(i);
    requestAnimationFrame(() => { if (this.items[i] && this.marked() !== i) this.mark(i); });
    if (i !== was) this.el.dispatchEvent(new CustomEvent('glass:change', { bubbles: true, detail: { index: i, item: this.items[i].el } }));
  }

  /** The page changed the selection by itself. */
  sync() {
    if (this.stale === 'all') { this.refresh(); }
    const i = this.marked();
    if (i >= 0 && i !== this.on && !this.p?.on) this.go(i);
  }

  refresh() {
    if (this.dead || this.p?.on) return this;
    this.bar?.refresh(); this.look(); this.read();
    if (this.on >= this.items.length || this.on < 0) this.on = this.marked();
    this.go(this.on, true);
    return this;
  }

  /** Options of the drop: from CSS, and over them the ones given in code. It is as large as its bar. */
  dropLook(bar = this.bar?.own) { return { scale: bar?.scale ?? cssOptions(this.el).scale ?? 1, ...cssOptions(this.el, '--glass-drop-'), ...this.own }; }
  look() {
    const o = this.dropLook(), key = JSON.stringify(o);
    if (this.key !== undefined && this.key !== key) {
      if (this.drop.constructor !== kindOf(o)) { this.drop.destroy(); if (this.bar) { this.bar.suit = kindOf(o).bar; this.bar.refresh(); } this.pour(o); this.ink = null; } else this.drop.set({ ...this.drop.constructor.defaults, ...o });
    }
    this.key = key;
  }

  select(i) { if (this.items[i]) this.items[i].el.click(); return this; }
  /** The bar forms out of the light, or melts away, with everything on it. */
  show(now) { this.bar?.show(now); return this; }
  hide(now) { this.bar?.hide(now); return this; }
  get shown() { return this.bar?.shown ?? true; }
  set({ drop, bar, ...rest } = {}) { Object.assign(this.own, clean(drop)); this.bar?.set(rest); return this.refresh(); }

  destroy() {
    this.dead = true; this.off.forEach((f) => f()); this.seen.disconnect(); this.size.disconnect(); this.offTheme();
    clearTimeout(this.later); clearTimeout(this.early); clearTimeout(this.lost);
    this.items.forEach((t) => { cut(t.el, null); if (!t.el.getAttribute('style')) t.el.removeAttribute('style'); delete t.el.dataset.lgItem; delete t.el.dataset.lgOn; });
    this.give?.destroy(); this.drop.destroy(); this.bar?.destroy();
    this.el.classList.remove('lg-host', 'lg-tabs'); for (const k of ['lgLive', 'lgAccent']) delete this.el.dataset[k];
    this.restore();
  }
}
