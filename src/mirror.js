// Safari and Firefox do not let an SVG filter touch what is behind an element.
// They do let it touch the element itself. So the glass carries its own copy of
// the page, kept exactly where the original is, and bends that.
import { pageOf } from './copy.js';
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
 * themselves round each time: it = { source, canvas, draw(), near(rect) }.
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
      clearTimeout(o.later); o.later = setTimeout(() => { o.copy = null; o.users.forEach((m) => m.copy()); }, 120);
    });
    originals.set(source, o);
  }
  return o;
}

export class Mirror {
  constructor(source, frame, look = '') {
    this.source = source; this.frame = frame; this.look = look; this.over = new Map(); this.zoom = 1;
    if (!wired) {
      wired = true;
      addEventListener('scroll', syncSoon, { capture: true, passive: true });
      addEventListener('resize', syncSoon, { passive: true });
      addEventListener('pointermove', (e) => { if (e.buttons) syncSoon(); }, { capture: true, passive: true });
      for (const n of ['transitionrun', 'animationstart']) addEventListener(n, follow, { capture: true, passive: true });
    }
    const o = this.o = original(source);
    if (!o.users.size) o.watch.observe(source, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['class', 'src', 'style', 'hidden'] });
    o.users.add(this); live.add(this);
    this.size = new ResizeObserver(() => this.sync()); this.size.observe(source);
    this.copy();
  }
  copy() {
    const next = (this.o.copy ||= pageOf(this.source)).cloneNode(true);
    next.style.cssText += ';position:absolute!important;right:auto!important;bottom:auto!important;margin:0!important;transform:none!important;pointer-events:none!important;visibility:visible;max-width:none!important;max-height:none!important;min-width:0!important;min-height:0!important';
    if (this.look) next.style.filter = this.look;
    if (this.el) this.el.replaceWith(next); else this.frame.prepend(next);
    this.el = next; this.sync();
  }
  sync() { this.place(); afloat.forEach((it) => { if (it.source === this.source) it.draw(); }); }
  place() {
    const s = this.source.getBoundingClientRect(), f = this.frame.getBoundingClientRect();
    const w = this.source.offsetWidth || s.width, h = this.source.offsetHeight || s.height;
    const k = f.width / (this.frame.offsetWidth || f.width || 1) || 1, z = this.zoom;     // the frame may be scaled
    const from = (a, size) => (size / 2 + (a - size / 2) * z) / k;                        // zoom: larger, around the middle of the frame
    const put = { width: w * z, height: h * z, left: from(s.left - f.left, f.width), top: from(s.top - f.top, f.height) };
    for (const p in put) this.el.style.setProperty(p, put[p].toFixed(2) + 'px', 'important');      // not a transform: see Drop.fit()
  }
  /** The part of the letters that lies in this frame. Copying a shader's canvas is not free, so only if there is any. */
  take(it) {
    const f = this.frame.getBoundingClientRect(), z = this.zoom; let c = this.over.get(it);
    if (!f.width || !it.near(f)) { if (c) c.style.display = 'none'; return; }
    if (!c) { this.over.set(it, (c = make('lg-float', null, 'canvas'))); if (this.look) c.style.filter = this.look; }
    if (c.previousSibling !== this.el) this.el.after(c);
    c.style.display = '';
    const a = it.canvas.getBoundingClientRect(), q = it.canvas.width / a.width, w = Math.round(f.width * q), h = Math.round(f.height * q), x = c.getContext('2d');
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } else x.clearRect(0, 0, w, h);
    x.drawImage(it.canvas, (f.width / 2 + (a.left - f.left - f.width / 2) * z) * q, (f.height / 2 + (a.top - f.top - f.height / 2) * z) * q, a.width * q * z, a.height * q * z);
  }
  forget(it) { this.over.get(it)?.remove(); this.over.delete(it); }
  destroy() {
    this.over.forEach((c) => c.remove()); live.delete(this); this.o.users.delete(this); if (!this.o.users.size) this.o.watch.disconnect();
    this.size.disconnect(); this.el.remove();
  }
}
