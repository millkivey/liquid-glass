// A button that turns into a menu, and back into a button. There are not two things of which one fades out and the other
// in: it is one piece of glass all the time. A drop comes out of the button, hangs for a moment, grows into the menu and
// draws the rest of the button in. It opens as soon as it is pressed, and the finger that opened it can go right on to an
// item and let go there.
import { Pane } from './pane.js';
import { Spring, animate, stop, calm } from './spring.js';
import { between, outline, round, trace } from './melt.js';
import { sheet, line } from './edge.js';
import { CENTRE, Swim, node, nextId, shelf } from './lens.js';
import { Sway } from './sway.js';
import { restsOn } from './bed.js';
import { cssOptions, make, radiusOf, rgba, filterCss, setBackdrop, sourceOf, listener, visible } from './base.js';

// How fast, how bouncy, how far the drop hangs behind for every turn of speed, and how quickly that goes after it
const OUT = { speed: 21.6, damp: 0.8, hang: 0.088, after: 45 }, BACK = { speed: 12.75, damp: 0.83, hang: 0.07, after: 76 };
const ROOM = 30;             // px around both: so far the glass goes over its place while it moves
const FOG = 8;               // px of frost where something may be written under it
const part = (v) => Math.max(0, Math.min(1, v)), mix = (a, b, t) => a + (b - a) * t;
const give = (over) => 26 * Math.tanh(over / 75);      // px it follows a finger that has left it by so many
const span = (list, o) => [Math.min, Math.max].flatMap((f) => [f(...list.map((p) => p[0])) - o.x, f(...list.map((p) => p[1])) - o.y]);      // left, top, right, bottom of an outline

/**
 * Chromium. A lens for an outline that is another one in every frame: no map could be drawn that fast. So the filter gets
 * the outline as a picture and works the map out by itself. Blurred, an outline is a hill, and a map wants to know how steep
 * that is: how high it is a little further on, less how high it was a little before. The difference is in the picture
 * already, red for across and green for down, and is blurred after that, which comes to the same.
 *
 * Nothing in here is used twice, for Chromium hands over the whole filter in every frame, and a picture as often as it is
 * used. And the pictures are PNGs, although the outline could go in as it is, as an SVG: every SVG is a document of its own,
 * and after a few seconds of that the page stands still until a thousand of them are cleared away.
 */
class Soft {
  constructor() {
    this.id = nextId(); this.url = `url(#${this.id})`;
    const el = this.el = node('filter', { id: this.id, x: 0, y: 0, filterUnits: 'userSpaceOnUse', primitiveUnits: 'userSpaceOnUse', 'color-interpolation-filters': 'sRGB' }, shelf()), set = (tag, a) => node(tag, a, el);
    this.steep = set('feImage', { x: 0, y: 0, preserveAspectRatio: 'none', result: 'steep' });
    this.hill = set('feGaussianBlur', { in: 'steep', result: 'hill' });
    set('feColorMatrix', { in: 'hill', values: `2 0 0 0 ${-CENTRE} 0 2 0 0 ${-CENTRE} 0 0 0 0 0 0 0 0 0 1`, result: 'map' });
    this.swim = new Swim(el, 1);
    this.bend = set('feDisplacementMap', { in: 'SourceGraphic', in2: this.swim.add('map'), xChannelSelector: 'R', yChannelSelector: 'G', result: 'bent' });
    for (const by of ['0.4 0', '0 0.4']) set('feGaussianBlur', { in: 'bent', stdDeviation: by, result: 'bent' });      // hides the single pixels, see lens.js
    this.shape = set('feImage', { preserveAspectRatio: 'none', result: 'shape' }); set('feComposite', { in: 'bent', in2: 'shape', operator: 'in' });
    [this.hills, this.mask] = [0, 1].map(() => document.createElement('canvas').getContext('2d', { willReadFrequently: true }));
  }
  grind({ bezel, depth }) { this.step = bezel * 0.1875; this.depth = depth; this.swim.scale = 1.72 * depth; this.hill.setAttribute('stdDeviation', bezel * 0.31); }
  strength(k) { this.bend.setAttribute('scale', (1.72 * this.depth * k).toFixed(2)); }
  sway(at) { this.swim.put(at); }
  size(w, h) {
    this.w = w; this.h = h; for (const e of [this.el, this.steep]) { e.setAttribute('width', w); e.setAttribute('height', h); }
    const { canvas } = this.hills; canvas.width = Math.ceil(w / 2); canvas.height = Math.ceil(h / 2);      // fine enough for something that is blurred
  }
  /** The outline, the box that it fills (left, top, right, bottom), and the one that the page sways in. */
  cut(path, [l, t, r, b], [x, y, w, h]) {
    const { w: W, h: H, hills: c, mask: m, step: s } = this, { width, height } = c.canvas, kx = width / W, ky = height / H, shape = new Path2D(path);
    const lay = (dx, dy, fill, how) => { c.setTransform(kx, 0, 0, ky, dx * kx, dy * ky); c.globalCompositeOperation = how; c.fillStyle = fill; c.fill(shape); };
    c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'source-over'; c.fillStyle = '#808000'; c.fillRect(0, 0, width, height);
    lay(-s, 0, '#7f0000', 'lighter'); lay(0, -s, '#007f00', 'lighter'); lay(s, 0, '#7f0000', 'difference'); lay(0, s, '#007f00', 'difference');
    this.steep.setAttribute('href', c.canvas.toDataURL());
    const X = Math.max(0, Math.floor(l) - 1), Y = Math.max(0, Math.floor(t) - 1), at = { x: X, y: Y, width: Math.max(1, Math.min(W, Math.ceil(r) + 1) - X), height: Math.max(1, Math.min(H, Math.ceil(b) + 1) - Y) };
    m.canvas.width = at.width; m.canvas.height = at.height; m.translate(-X, -Y); m.fill(shape);
    for (const n in at) this.shape.setAttribute(n, at[n]); this.shape.setAttribute('href', m.canvas.toDataURL());
    this.swim.lay(W, H, ...[x, y, w, h].map((v) => v.toFixed(2)));
  }
  destroy() { this.el.remove(); }
}

export class Menu extends Pane {
  constructor(el, options = {}) {
    super(el, options);
    const { key, list } = this, on = listener((this.off = []));
    const open = () => this.opened;
    on(key, 'pointerdown', (e) => { if (e.button || key.disabled || open()) return; this.open(); this.grab(e, true); });
    on(list, 'pointerdown', (e) => { if (e.button || !open()) return; this.grab(e, false); this.follow(e); });
    // What a finger does has been dealt with when it is lifted. The click that a browser sends after that may well hit an item that was not there when the finger came down.
    on(el, 'click', (e) => { if (this.done) { e.stopImmediatePropagation(); e.preventDefault(); } }, true);
    on(key, 'click', () => { this.toggle(); if (open()) this.go(0); });
    on(list, 'click', (e) => { if (this.itemOf(e.target) && !e.defaultPrevented) this.close(); });
    on(el, 'keydown', (e) => this.keyed(e));
    on(el, 'focusout', (e) => { if (open() && e.relatedTarget && !el.contains(e.relatedTarget)) this.close(); });
    this.beside = (e) => {
      if (el.contains(e.target)) return;
      this.close();
      // Whoever wants to get rid of a menu does not mean what lies under his finger.
      const eat = (c) => { c.stopPropagation(); c.preventDefault(); }, end = () => setTimeout(() => removeEventListener('click', eat, true), 60);
      addEventListener('click', eat, true); addEventListener('pointerup', end, { once: true }); addEventListener('pointercancel', end, { once: true });
    };
    this.move = (e) => { if (e.pointerId === this.id) this.follow(e); };
    this.lift = (e) => { if (e.pointerId === this.id) this.letGo(e); };
  }

  build() {
    const { el } = this, [key, list] = [...el.children].filter((e) => e.localName !== 'lg-layer');
    if (!key || !list) throw new Error('liquid-glass: a menu is a button and, after it, what it turns into');
    this.key = key; this.list = list; this.hid = list.hidden; list.hidden = false;
    el.classList.add('lg-menu'); key.classList.add('lg-key'); list.classList.add('lg-list');
    const items = this.items; items.forEach((e) => { e.classList.add('lg-item'); this.say(e, 'role', 'menuitem'); this.say(e, 'tabindex', -1); });
    this.say(list, 'role', items.length ? 'menu' : 'dialog'); this.say(key, 'aria-haspopup', list.getAttribute('role')); key.setAttribute('aria-expanded', false);
    this.pane = make('lg-pane', el); this.pane.setAttribute('aria-hidden', 'true');
    this.outside = make('lg-out', this.pane); this.cast = make('lg-cast', this.outside); this.view = make('lg-view', this.pane); this.skin = make('lg-skin', this.pane); this.tint = make('lg-tint', this.skin);
    const shine = sheet(this.skin); this.hair = line(sheet(this.outside), 'stroke:#000'); this.lines = [1, 2.2].map(() => line(shine, 'fill:#fff;fill-rule:evenodd'));
    this.lens = this.way === 'live' ? new Soft() : null;
    this.p = new Spring(); this.hang = new Spring(); this.up = new Spring(); this.turned = new Spring(); this.hold = new Spring(); this.x = new Spring(); this.y = new Spring(); this.tide = new Sway();
  }
  /** An attribute, unless the page has its own word on that. It is taken off again in the end. */
  say(e, name, value) { if (e.hasAttribute(name)) return; e.setAttribute(name, value); (this.said ||= []).push([e, name]); }

  get items() { return [...this.list.querySelectorAll('button,a[href],[role^=menuitem]')]; }
  itemOf(e) { const it = e?.closest?.('.lg-item'); return it && this.list.contains(it) && !it.disabled && it.getAttribute('aria-disabled') !== 'true' ? it : null; }
  get opened() { return this.p.to === 1; }

  thin([r, g, b, a]) { return `rgba(${r},${g},${b},${Math.min(a, this.tone === 'light' ? 0.3 : 0.42)})`; }
  // On a picture it is as clear as a window, and that is seen in it. But white glass makes that a little paler and more colourful, or dark letters could not be read on a dark photo
  looks(tone) { const light = tone === 'light'; return { bezel: 16, depth: 36, gap: 0, profile: 'bowl', blur: 0, sway: 1, contrast: light ? 0.76 : 0.8, saturate: light ? 1.6 : 1.4, bright: light ? 1.2 : 0.95, shine: light ? 0.5 : 0.28, shade: light ? 0.24 : 0.32 }; }
  resolve() { const o = super.resolve(); this.fog = 'blur' in this.own || 'blur' in cssOptions(this.el) ? 0 : FOG * o.scale; this.apart = !restsOn(this.el, sourceOf(this.el, this.own.source)); return o; }
  /** How much larger the page shows it than it is. A button may be 42.5 px wide and says 43 if it is asked; the layer is as large as it says. */
  get large() { const { pane } = this; return pane?.offsetWidth ? pane.getBoundingClientRect().width / pane.offsetWidth : 1; }
  box() { const { el, large: k } = this, b = el.getBoundingClientRect(), w = b.width / k || el.offsetWidth, h = b.height / k || el.offsetHeight; return { w, h, r: Math.min(this.o.radius ?? radiusOf(el, w, h), w / 2, h / 2) }; }
  resized() { const b = this.box(); if (!this.b || Math.abs(b.w - this.b.w) > 0.1 || Math.abs(b.h - this.b.h) > 0.1) this.refresh(); }

  bend(b, o) { if (this.lens) this.lens.grind(o); this.measure(); }
  shine(b, o) {
    this.rims = [o.rim * o.scale * 0.7, o.rim * o.scale * 2];
    this.hair.style.strokeWidth = 1.7 * o.scale + 'px'; this.hair.style.strokeOpacity = o.shade; this.lines.forEach((e, i) => { e.style.fillOpacity = (o.shine * (i ? 0.25 : 0.75)).toFixed(3); });
  }
  apply(o) {
    if (!this.A) return;
    const k = part(o.amount) * (this.seen ?? 1), f = this.f = { ...o, k, contrast: 1 + (o.contrast - 1) * k, saturate: 1 + (o.saturate - 1) * k, bright: 1 + (o.bright - 1) * k };
    for (const e of [this.skin, this.outside]) e.style.opacity = k < 1 ? k : '';
    this.lens?.strength(k);
    if (this.bed) this.now = { sway: this.now?.sway, k, hue: 0, blur: k < 1 ? visible(o.blur * k) : o.blur, contrast: f.contrast, saturate: f.saturate, bright: f.bright };
    this.veil(); this.draw();
  }
  /**
   * What the browser itself does with the page behind the glass. Where it does not lie on a picture it is frosted, because
   * letters on letters cannot be read, and if something is written on the picture it frosts over while it opens. Apart from
   * that a canvas does all the rest.
   */
  veil() {
    const { f, bed } = this, { k } = f, clear = bed ? 0 : f.blur, fog = this.over || this.apart ? Math.max(clear, this.fog) : clear, at = mix(this.apart ? fog : clear, fog, part(this.p.x)) * k, blur = k < 1 || fog !== clear ? visible(+at.toFixed(2)) : at;
    const css = k === 0 ? 'none' : bed ? (blur ? `blur(${blur}px)` : '') : filterCss(this.frost({ ...f, blur }), this.lens?.url); if (css !== this.css) setBackdrop(this.view, (this.css = css));
  }

  /** Where the button and the menu are, in px from the corner of the element. */
  measure() {
    const { el, list, o } = this, { w, h, r } = this.box(), shut = !('lgList' in el.dataset); if (shut) el.dataset.lgList = '';
    this.place();
    const W = list.offsetWidth, H = list.offsetHeight; this.A = { x: w / 2 - el.clientLeft, y: h / 2 - el.clientTop, w, h, r };
    this.B = { x: list.offsetLeft + W / 2, y: list.offsetTop + H / 2, w: W, h: H, r: radiusOf(list, W, H) }; if (shut) delete el.dataset.lgList;
    const { A, B } = this, m = ROOM * Math.max(1, o.scale), side = (f, s) => f(A.x + (s * A.w) / 2, B.x + (s * B.w) / 2) + s * m, end = (f, s) => f(A.y + (s * A.h) / 2, B.y + (s * B.h) / 2) + s * m;
    this.room = [side(Math.min, -1), end(Math.min, -1), side(Math.max, 1), end(Math.max, 1)].map(Math.round);
    this.frame();
  }
  /** Up or to the other side, if there is no room for it where the page has put it. */
  place() {
    const { el, list } = this, d = el.dataset; delete d.lgUp; delete d.lgSide;
    let [l, t, r, b] = [0, 0, document.documentElement.clientWidth, innerHeight];
    for (let e = el.parentElement; e && e !== document.body && e !== document.documentElement; e = e.parentElement) if (getComputedStyle(e).overflow !== 'visible') { const c = e.getBoundingClientRect(); l = Math.max(l, c.left); t = Math.max(t, c.top); r = Math.min(r, c.right); b = Math.min(b, c.bottom); }
    const a = el.getBoundingClientRect(), k = this.large, x = a.left + list.offsetLeft * k, y = a.top + list.offsetTop * k, w = list.offsetWidth * k, h = list.offsetHeight * k;
    if (y + h > b && a.bottom - h > t) d.lgUp = '';
    if (x < l && a.left + w < r) d.lgSide = 'start'; else if (x + w > r && a.right - w > l) d.lgSide = 'end';
  }
  /** The layer is only as large as it has to be: what is behind it is worked out again whenever the page changes. */
  frame() {
    const { A, room, pane } = this, m = 12, big = 'lgList' in this.el.dataset, [l, t, r, b] = big ? room : [A.x - A.w / 2 - m, A.y - A.h / 2 - m, A.x + A.w / 2 + m, A.y + A.h / 2 + m].map(Math.round), key = [l, t, r, b].join(); if (this.framed === key) return;
    this.framed = key; this.area = { x: l, y: t }; Object.assign(pane.style, { left: l + 'px', top: t + 'px', width: r - l + 'px', height: b - t + 'px' }); this.lens?.size(r - l, b - t);
  }

  open() { return this.turn(1); }
  close() { return this.turn(0); }
  toggle() { return this.opened ? this.close() : this.open(); }
  turn(to) {
    const { el, key, list, p } = this; if (p.to === to || this.dead) return this;
    if ('lgComing' in el.dataset) this.show(true);            // somebody is faster than the glass that is just forming
    p.to = to; key.setAttribute('aria-expanded', !!to); list.inert = !to;
    if (to) { el.dataset.lgList = el.dataset.lgOpen = ''; this.measure(); this.peep(); addEventListener('pointerdown', this.beside, true); }
    else { delete el.dataset.lgOpen; removeEventListener('pointerdown', this.beside, true); this.mark(null); if (list.contains(document.activeElement)) key.focus({ preventScroll: true }); }
    // Safari moves and blurs a layer of its own on the graphics card, and anything else by hand
    if (this.way === 'copy') key.style.willChange = list.style.willChange = 'transform,filter,opacity';
    el.dispatchEvent(new CustomEvent(to ? 'glass:open' : 'glass:close', { bubbles: true }));
    if (calm()) for (const s of [p, this.turned]) s.jump(to); animate(this);
    return this;
  }
  /** Is anything written where the menu is going to lie? If the glass is drawn on a picture, anything else on that counts as well: the canvas knows nothing of it. */
  peep() {
    const { el, B, large: k } = this, a = el.getBoundingClientRect(), source = this.bed?.source, known = new Map();
    const what = (e) => {
      const cs = getComputedStyle(e), pic = /^(img|video|canvas)$/.test(e.localName) || cs.backgroundImage !== 'none', full = rgba(cs.backgroundColor)[3];
      return { solid: pic || full > 0.9, written: /^(svg|input|textarea|select)$/.test(e.localName) || (!!source && (pic || full > 0)) || [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) };
    };
    const written = (x, y) => {
      for (const e of document.elementsFromPoint(x, y)) {
        if (e === source) return false; if (el.contains(e) || (source && e.contains(source))) continue;
        if (!known.has(e)) known.set(e, what(e)); const it = known.get(e); if (it.written) return true; if (it.solid) return false;
      }
      return false;
    };
    this.over = false; for (let i = 0; i < 25 && !this.over; i++) this.over = written(a.left + (B.x + B.w * ((i % 5) / 4 - 0.5) * 0.96) * k, a.top + (B.y + B.h * (Math.floor(i / 5) / 4 - 0.5) * 0.96) * k);
    this.apply(this.o);
  }

  tick(dt) {
    const { p, hang, up, turned, hold, x, y } = this, out = p.to === 1, m = out ? OUT : BACK;
    for (let left = dt, h; left > 1e-5; left -= h) {
      h = Math.min(left, 0.009); p.step(h, m.speed, m.damp); turned.to = p.to; turned.step(h, 42, 1);
      hang.to = out ? m.hang * p.v : m.hang * Math.max(0, -p.v) * Math.max(0, p.x) ** 1.64; hang.step(h, m.after, 1);
      up.to = out ? 0 : 0.121 * p.v; up.step(h, 25.6, 0.82);
    }
    hold.step(dt, 24, 0.72); for (const s of [x, y]) s.step(dt, 22, hold.to ? 0.9 : 0.55);
    const still = p.still(0.0012) && hang.still(0.003) && up.still(0.004) && turned.still(0.01) && hold.still(0.002) && x.still() && y.still(), was = this.melt?.a;
    if (still) { for (const s of [p, turned, hold, x, y]) s.jump(s.to); hang.jump(0); up.jump(0); }
    this.draw(still); const { a } = this.melt || {}, { tide, o } = this;
    if (was && o.sway > 0 && !calm()) this.sway(tide.step(dt, (a.x - was.x) / dt, (a.y - was.y) / dt, Math.min(a.w, a.h), o.sway));
    if (!still) this.calmed = false; else if (!hold.to && !this.calmed) { this.calmed = true; this.rest(); }
    return !still || !tide.still();
  }
  rest() { const { el, key, list } = this; if (!this.opened) { delete el.dataset.lgList; this.frame(); this.draw(true); } key.style.willChange = list.style.willChange = ''; }

  /** Everything in its place for this moment. */
  draw(still = !this.p.v && !this.hold.x) {
    const { p, hang, up, turned, hold, x, y, A, B, area, key, list } = this; if (!A || !area) return;
    let a = p.x === 0 && still ? A : B, b = null, soft = 0;
    if (!still || (p.x && p.x !== 1)) [a, b, soft] = between(p.x, hang.x, up.x, 1.67 * turned.x, A, B);
    const big = 1 + Math.min(0.095, 16 / B.w) * hold.x;
    if (hold.x || x.x || y.x) { a = { ...a, x: a.x + x.x, y: a.y + y.x, w: a.w * big + Math.abs(x.x) * 0.55, h: a.h * big + Math.abs(y.x) * 0.55, r: a.r * big }; if (b) b = { ...b, x: b.x + x.x, y: b.y + y.x }; }
    this.melt = { a, b, soft }; if (this.over) this.veil();

    const list2 = b && outline(a, b, soft), path = (down, wide) => (b ? trace(list2, -area.x, down - area.y, wide) : round({ ...a, w: a.w + wide * 2, r: a.r + wide }, -area.x, down - area.y)), d = path(0, 0);
    if (d !== this.drawn) {
      this.drawn = d; this.lens?.cut(d, list2 ? span(list2, area) : [a.x - a.w / 2 - area.x, a.y - a.h / 2 - area.y, a.x + a.w / 2 - area.x, a.y + a.h / 2 - area.y], [a.x - a.w / 2 - area.x, a.y - a.h / 2 - area.y, a.w, a.h]); this.skin.style.clipPath = `path("${d}")`;
      // The light lies where the glass slopes up or down the page. Another outline, a little lower and a little wider, leaves just that out
      this.lines.forEach((e, i) => e.setAttribute('d', d + path(this.rims[i], this.rims[i] * 0.8) + d + path(-this.rims[i], this.rims[i] * 0.8)));
      this.hair.setAttribute('d', d); this.outside.style.clipPath = `path(evenodd,"M-99-99H4999V4999H-99Z${d}")`;
      const box = { left: a.x - a.w / 2 - area.x + 'px', top: a.y - a.h / 2 - area.y + 'px', width: a.w + 'px', height: a.h + 'px', borderRadius: Math.min(a.r, a.w / 2, a.h / 2) + 'px' };
      const c = b && p.x < 0.35 ? b : a; Object.assign(this.cast.style, box, c === a ? null : { left: c.x - c.w / 2 - area.x + 'px', top: c.y - c.h / 2 - area.y + 'px', width: c.w + 'px', height: c.h + 'px', borderRadius: c.r + 'px' }); this.cast.style.setProperty('--lg-far', part(p.x).toFixed(3));
      if (!this.lens) Object.assign(this.view.style, box);
      this.bed?.soon();
    }

    // What lies on it. On the way out it comes to light as the glass grows, on the way back it is gone at once.
    const t = p.x, w = turned.x, put = (e, dx, dy, sx, sy, seen, blur) => { const s = e.style, f = visible(blur); s.transform = dx || dy || sx !== 1 || sy !== 1 ? `translate(${dx.toFixed(2)}px,${dy.toFixed(2)}px) scale(${sx.toFixed(4)},${sy.toFixed(4)})` : ''; s.opacity = seen < 1 ? part(seen).toFixed(3) : ''; s.filter = f > 0 ? `blur(${f.toFixed(2)}px)` : ''; };
    if ('lgList' in this.el.dataset) put(list, a.x - B.x, a.y - B.y, a.w / B.w, a.h / B.h, mix(part((t - 0.77) / 0.2), part((t - 0.2) / 0.8) ** 1.3, w), mix(Math.min(8, 60 * Math.max(0, 1 - t)), 10 * part(1 - t), w));
    const q = part(t), c = b || A; put(key, q ? c.x - A.x : 0, q ? c.y - A.y : 0, q ? mix(1 - 0.65 * q, 1, w) : 1, q ? mix(1 - 0.65 * q, 1, w) : 1, mix((1 - q) ** 0.6, 1 - q / 0.2, w), q < 1 ? w * Math.min(6, 30 * q) : 0);
  }

  // ---- the hand
  /** `fresh`: this finger has just opened it, and has not chosen anything yet. */
  grab(e, fresh) {
    this.unhook(); this.id = e.pointerId; this.from = fresh ? [e.clientX, e.clientY] : null; this.done = false;
    addEventListener('pointermove', this.move, { passive: true }); addEventListener('pointerup', this.lift); addEventListener('pointercancel', this.lift);
  }
  follow(e) {
    if (!this.opened) return; if (this.from) { if (Math.hypot(e.clientX - this.from[0], e.clientY - this.from[1]) < 9) return; this.from = null; }
    this.hold.to = 1; const { el, B, large: k } = this, a = el.getBoundingClientRect(), over = (v, at, half) => { const d = (v / k) - at; return Math.sign(d) * give(Math.max(0, Math.abs(d) - half)); };
    this.x.to = over(e.clientX - a.left, B.x, B.w / 2); this.y.to = over(e.clientY - a.top, B.y, B.h / 2);
    this.mark(this.itemOf(document.elementFromPoint(e.clientX, e.clientY))); animate(this);
  }
  /** It lets go: over an item that is a choice. */
  letGo(e) {
    const it = e.type === 'pointerup' && this.at; this.unhook(); this.hold.to = this.x.to = this.y.to = 0; animate(this);
    if (it) it.click(); this.mark(null); this.done = true; setTimeout(() => { this.done = false; }, 400);
  }
  mark(it) { if (it === this.at) return; if (this.at) delete this.at.dataset.lgOver; if ((this.at = it)) it.dataset.lgOver = ''; }
  unhook() { removeEventListener('pointermove', this.move); removeEventListener('pointerup', this.lift); removeEventListener('pointercancel', this.lift); }

  // ---- the keyboard
  go(i) { const all = this.items.filter((e) => this.itemOf(e)); all[(i + all.length) % all.length]?.focus({ preventScroll: true }); }
  keyed(e) {
    this.done = false; if (!this.opened) { if (e.key === 'ArrowDown' && e.target === this.key) { e.preventDefault(); this.open(); this.go(0); } return; }
    const all = this.items.filter((i) => this.itemOf(i)), at = all.indexOf(document.activeElement), to = { ArrowDown: at + 1, ArrowUp: at < 0 ? -1 : at - 1, Home: 0, End: -1 }[e.key];
    if (to !== undefined && all.length) { e.preventDefault(); this.go(to); } else if (e.key === 'Escape') { e.stopPropagation(); this.close(); this.key.focus({ preventScroll: true }); } else if (e.key === 'Tab' && all.length) this.close();
  }

  destroy() {
    stop(this); this.unhook(); removeEventListener('pointerdown', this.beside, true); this.off.forEach((f) => f());
    const { el, key, list } = this; for (const e of [key, list]) { for (const n of ['transform', 'opacity', 'filter', 'willChange']) e.style[n] = ''; if (!e.getAttribute('style')) e.removeAttribute('style'); }
    const bare = (e, name) => { e.classList.remove(name); if (!e.classList.length) e.removeAttribute('class'); };
    this.mark(null); this.items.forEach((e) => bare(e, 'lg-item')); this.said?.forEach(([e, n]) => e.removeAttribute(n)); key.removeAttribute('aria-expanded'); bare(key, 'lg-key'); bare(list, 'lg-list'); list.inert = false; list.hidden = this.hid;
    for (const n of ['lgOpen', 'lgList', 'lgUp', 'lgSide']) delete el.dataset[n]; el.classList.remove('lg-menu'); super.destroy();
  }
}
