// Safari and Firefox do not let an SVG filter touch what is behind an element.
// They do let it touch the element itself. So the glass carries its own copy of
// the page, kept exactly where the original is, and bends that.
import { pageOf } from './copy.js';
import { follow as watch, shoot } from './film.js';
import { make } from './base.js';

const live = new Set(), afloat = new Set();
let queued = false, wired = false;

function syncAll() { queued = false; live.forEach((m) => m.place()); afloat.forEach((it) => it.draw()); }
export function syncSoon() { if (!queued) { queued = true; requestAnimationFrame(syncAll); } }

// The glass itself may be moving: while it is dragged, or while CSS animates it or a parent.
let until = 0;
const still = () => performance.now() > until;
function follow() { if (still()) { until = performance.now() + 900; (function next() { syncAll(); if (!still()) requestAnimationFrame(next); })(); } else until = performance.now() + 900; }

/**
 * Liquid letters are a canvas that floats on the picture, and glass that passes over them has to show
 * them too. A shader's canvas can only be read right after it was drawn, so the letters hand
 * themselves round each time: it = { source, canvas, draw(), covers(rect) }.
 */
export const float = { add: (it) => afloat.add(it), delete: (it) => { afloat.delete(it); live.forEach((m) => m.forget(it)); } };
export const spill = (it) => live.forEach((m) => { if (m.source === it.source) m.take(it); });

/** One original per source, however many panes look at it. */
const originals = new WeakMap();
function original(source) {
  let o = originals.get(source);
  if (!o) {
    o = { copy: null, users: new Set() };
    o.watch = new MutationObserver((list) => {
      if (list.every((m) => m.target.closest?.('.lg-host,[data-glass]'))) return;
      syncSoon();
      clearTimeout(o.later); o.later = setTimeout(() => { o.copy = null; o.users.forEach((m) => m.copy()); }, 120);
    });
    originals.set(source, o);
  }
  return o;
}

export class Mirror {
  /**
   * find() names the source anew. A page that fades one picture into another often puts a new element in the old one's place.
   * `more`: what looks at the copy reaches this many px out of the frame. Only a film has to know that.
   */
  constructor(source, frame, look = '', find = null, more = 0) {
    this.frame = frame; this.look = look; this.more = more; this.over = new Map(); this.zoom = 1;
    if (!wired) {
      wired = true;
      addEventListener('scroll', syncSoon, { capture: true, passive: true });
      addEventListener('resize', syncSoon, { passive: true });
      addEventListener('pointermove', (e) => { if (e.buttons) syncSoon(); }, { capture: true, passive: true });
      for (const n of ['transitionrun', 'animationstart']) addEventListener(n, follow, { capture: true, passive: true });
    }
    this.size = new ResizeObserver(() => this.sync());
    this.nest = new MutationObserver(() => {
      const s = find?.(); if (!s || s === this.source) return;
      clearTimeout(this.later);                               // while the old one is still fading away, half way is the moment nobody notices
      this.later = setTimeout(() => { if (live.has(this) && find() === s && s !== this.source) { this.leave(); this.join(s); } }, this.source.isConnected ? 240 : 0);
    });
    live.add(this); this.join(source);
  }
  join(source) {
    this.source = source;
    const o = this.o = original(source);
    if (!o.users.size) o.watch.observe(source, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['class', 'src', 'style', 'hidden'] });
    o.users.add(this); this.size.observe(source); if (source.parentNode) this.nest.observe(source.parentNode, { childList: true });
    this.copy();
  }
  leave() { this.o.users.delete(this); if (!this.o.users.size) this.o.watch.disconnect(); this.size.disconnect(); this.nest.disconnect(); }
  copy() {
    if (this.el && !this.source.isConnected) return;          // taken off the page it has no look of its own any more
    const film = this.source.tagName === 'VIDEO', page = film ? null : (this.o.copy ||= pageOf(this.source)), next = film ? make('lg-film', null, 'canvas') : page.copy.cloneNode(true);
    this.films?.forEach((f) => f.end());
    this.film = film;
    this.films = film ? [{ end: watch(this.source, () => this.place()) }] : page.films.map((v, i) => {
      const c = next.querySelectorAll('.lg-film')[i], draw = () => {
        const w = v.clientWidth, h = v.clientHeight; if (!w || this.hidden) return;
        if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
        shoot(v, c.getContext('2d'), 0, 0, w, h);
      };
      draw(); return { end: watch(v, draw) };
    });
    next.style.cssText += ';position:absolute!important;right:auto!important;bottom:auto!important;margin:0!important;transform:none!important;pointer-events:none!important;max-width:none!important;max-height:none!important;min-width:0!important;min-height:0!important';
    if (this.el) this.el.replaceWith(next); else this.frame.prepend(next);
    this.el = next; this.seen = null; this.sync();
  }
  sync() { this.place(); afloat.forEach((it) => { if (it.source === this.source) it.draw(); }); }
  /** Nobody sees it: melted away, or off the screen. */
  get hidden() { const f = this.frame.getBoundingClientRect(); return !f.width || f.bottom < -60 || f.top > innerHeight + 60 || !!this.frame.closest('[data-lg-away]'); }
  place() {
    if (!this.source.isConnected) return;                     // another one is about to take its place
    const s = this.source.getBoundingClientRect(), f = this.frame.getBoundingClientRect();
    const k = f.width / (this.frame.offsetWidth || f.width || 1) || 1, z = this.zoom;     // the frame may be scaled, and the copy with it: undo that
    const from = (a, size) => (size / 2 + (a - size / 2) * z) / k;                        // zoom: larger, around the middle of the frame
    const picture = /^(IMG|VIDEO|CANVAS)$/.test(this.source.tagName), q = picture ? z / k : 1;    // a picture is laid out at another size; a page would flow differently, so it is scaled
    const put = { width: (picture ? s.width : this.source.offsetWidth) * q, height: (picture ? s.height : this.source.offsetHeight) * q, left: from(s.left - f.left, f.width), top: from(s.top - f.top, f.height) };
    const own = getComputedStyle(this.source).filter, look = `${own === 'none' ? '' : own} ${this.look}`.trim(); if (look !== this.seen) this.el.style.filter = this.seen = look;
    if (this.film) {                                          // only the part under the glass is drawn
      if (this.hidden) return;
      const c = this.el, m = this.more, d = Math.min(2, window.devicePixelRatio || 1), w = this.frame.offsetWidth + m * 2, h = this.frame.offsetHeight + m * 2, W = Math.round(w * d), H = Math.round(h * d);
      for (const [p, v] of [['left', -m], ['top', -m], ['width', w], ['height', h]]) c.style.setProperty(p, v + 'px', 'important');
      if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
      return shoot(this.source, c.getContext('2d'), (put.left + m) * d, (put.top + m) * d, put.width * d, put.height * d);
    }
    if (!picture) { this.el.style.transformOrigin = '0 0'; this.el.style.scale = Math.abs(k - 1) < 1e-4 ? '' : 1 / k; }
    for (const p in put) this.el.style.setProperty(p, put[p].toFixed(2) + 'px', 'important');      // not a transform: see Drop.fit()
  }
  /** The part of the letters that lies in this frame. Copying a shader's canvas is not free, so only if there is any. */
  take(it) {
    const f = this.frame.getBoundingClientRect(), z = this.zoom; let c = this.over.get(it);
    if (!f.width || !it.covers(f)) { if (c) c.style.display = 'none'; return; }
    if (!c) { this.over.set(it, (c = make('lg-float', null, 'canvas'))); if (this.look) c.style.filter = this.look; }
    if (c.previousSibling !== this.el) this.el.after(c);
    c.style.display = '';
    const a = it.canvas.getBoundingClientRect(), q = it.canvas.width / a.width, w = Math.round(f.width * q), h = Math.round(f.height * q), x = c.getContext('2d');
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } else x.clearRect(0, 0, w, h);
    x.drawImage(it.canvas, (f.width / 2 + (a.left - f.left - f.width / 2) * z) * q, (f.height / 2 + (a.top - f.top - f.height / 2) * z) * q, a.width * q * z, a.height * q * z);
  }
  forget(it) { this.over.get(it)?.remove(); this.over.delete(it); }
  destroy() {
    this.over.forEach((c) => c.remove()); this.films.forEach((f) => f.end()); live.delete(this); clearTimeout(this.later); this.leave(); this.el.remove();
  }
}
