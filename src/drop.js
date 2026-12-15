// The drop: a small lens that lifts off, gives like water while it travels and settles again.
// Tabs, the switch and the slider are all the same drop with different things under it.
// How it moves is in water.js; here it gets its glass and is put on the page.
import { boxBend, boxTurn, boxLight } from './paint.js';
import { Lens } from './lens.js';
import { Mirror } from './mirror.js';
import { Spring, animate, stop, calm } from './spring.js';
import { Glint } from './glint.js';
import { Water } from './water.js';
import { config, filterCss, make, setBackdrop, setLight } from './base.js';

export const dropDefaults = {
  // The rim is turned up, so near the edge the drop looks outwards: a strip of what lies
  // around it is stretched along the rim, and the middle stays clear.
  bezel: 22, depth: 23, gap: 8, ior: 1.5, profile: 'lip',
  zoom: 1.13,       // how much larger the label under it gets
  blur: 0, saturate: 1,
  rainbow: 1.1,     // px the colours part along the rim while it is still
  rush: 2.4,        // times more than that at full speed
  glint: 0,         // how bright the pieces of a rainbow are that run along the rim while it travels
  light: 0, shine: 0.26, glow: 0, rim: 1, shade: 0.27, back: 1, side: 0,
  grow: 0.16,       // how much it gains on every side when it lifts, as a part of its height
  wide: 1.33,       // and this many times more at its ends
  speed: 16.6,      // how quickly it flies to another place
  stretch: 1,       // how much it gives on the way: 0 for a stone, 1 for water
  fine: 0, melt: 0, // px of map per px of glass, and the last blur in px of the screen: a rim that bends hard needs more of both
  scale: 1,         // makes everything above that is in px larger
};

const STEP = 10, ROOM = 80, BLEED = 4;
const SPARE = 1.24;      // the copy must never be scaled up, so its lens is made this much larger than the drop at rest
const dpr = () => Math.min(3, Math.max(1, window.devicePixelRatio || 1));

export class Drop {
  /** onframe(rect, lift) is called whenever the drop is drawn. rect: { x, y, w, h, rx, ry }, in host px. */
  constructor(host, options, onframe) {
    this.host = host; this.o = { ...dropDefaults, ...options }; this.onframe = onframe;
    this.rest = make('lg-rest', host);                        // what it looks like lying down
    this.el = make('lg-drop', host);
    this.view = make('lg-view', this.el); this.light = make('lg-light', this.el);
    // The glass itself is a little larger than its outline and cut to it: a browser hands a
    // lens nothing that lies beyond its own box, and at the rim it may look there.
    this.bent = make('lg-bent', this.view);
    [this.rest, this.el].forEach((e) => e.setAttribute('aria-hidden', 'true'));
    if (config.engine === 'copy') {
      this.room = make('lg-room', this.bent);
      this.space = make('lg-space', this.room);               // host coordinates, whatever the drop does
      this.ghost = make('lg-ghost');                          // the resting look again, for copies that cover it
      this.fit();
    }
    this.shapes = new Map(); this.rush = this.gleam = 0;
    this.m = new Water(); this.w = new Spring(); this.h = new Spring(); this.up = new Spring();
    this.draw();
  }

  // Safari repaints a moving box by its own size, not by what sticks out of it, so the
  // copy gets a box with room to spare: the host plus ROOM px on every side. It is also
  // moved with left/top: inside a filtered element Safari loses track of long translates.
  fit() {
    if (!this.space) return;
    const w = this.host.clientWidth, h = this.host.clientHeight;
    Object.assign(this.space.style, { width: w + 'px', height: h + 'px' });
    Object.assign(this.room.style, { width: w + ROOM * 2 + 'px', height: h + ROOM * 2 + 'px' });
  }

  /** Where it should lie, in px from the host's top left corner. `inHand`: something carries it, so it goes along at once. */
  aim({ x, y, w, h }, radius, inHand) {
    this.m.aim(x + w / 2, y + h / 2, inHand); this.w.to = w; this.h.to = h;
    if (radius !== undefined) this.radius = radius;
    if (!this.placed || calm()) return this.jump();
    animate(this);
  }
  jump() {
    this.placed = true;
    this.m.jump(this.m.x.to, this.m.y.to); this.w.jump(this.w.to); this.h.jump(this.h.to);
    if (calm()) this.up.jump(0);
    this.busy = false;
    this.draw();
  }
  lift(on) { this.up.to = on && !calm() ? 1 : 0; animate(this); }
  get lifted() { return this.up.to === 1; }
  /** The left edge of the place it is meant for. */
  get goal() { return this.m.x.to - this.w.to / 2; }
  /** How far it still has to go, px. */
  get left() { const { x, y } = this.m; return Math.hypot(x.x - x.to, y.x - y.to); }

  tick(dt) {
    const { m, w, h, up, o } = this;
    m.step(dt, o.speed, o.stretch, o.scale);
    w.step(dt, o.speed, 1); h.step(dt, o.speed, 1);
    up.step(dt, 24, 1);
    // the faster it goes, the further its colours part
    const v = Math.min(1, m.v / (700 * o.scale));
    this.rush += (v - this.rush) * (1 - Math.exp(-dt * (v > this.rush ? 22 : 7)));
    // the glints come with the movement, lifting off included, and stay a moment longer
    const go = o.glint ? 1 - Math.exp(-(m.v + Math.abs(up.v) * 24 * o.scale) / (170 * o.scale)) : 0;
    this.gleam += (go - this.gleam) * (1 - Math.exp(-dt * (go > this.gleam ? 20 : 5)));
    const rest = m.still() && w.still() && h.still() && up.still(0.002) && ((this.rush < 0.02 && this.gleam < 0.01) || !up.to);
    if (rest) { m.jump(m.x.to, m.y.to); for (const s of [w, h, up]) s.jump(s.to); this.rush = this.gleam = 0; }
    this.busy = !rest;
    this.draw();
    if (rest && !up.still(0.002)) this.busy = true;           // while it was drawn it was told to lie down
    else if (rest) this.onrest?.();
    return this.busy;
  }

  /** What it gains on each side when it is up, px. */
  get gain() { const y = this.h.to * this.o.grow; return { x: y * this.o.wide, y }; }

  /**
   * Makes the lens for a drop that is w x h when it is up, or takes it from the shelf.
   * Stretching is done by scaling, as water does it: the rim gets thinner where the drop is
   * flat. Items of different widths get a lens for every STEP px between them.
   */
  shape(w, h, radius) {
    const copy = config.engine === 'copy', z = copy ? SPARE : 1;
    const W = Math.ceil((w * z) / 2) * 2, H = Math.ceil((h * z) / 2) * 2, R = Math.min(radius * z, W / 2, H / 2), key = W + 'x' + H + 'x' + R.toFixed(1);
    let s = this.shapes.get(key);
    if (!s) {
      const a = this.o, q = a.scale * z, o = { ...a, bezel: Math.min(a.bezel * q, W / 2, H / 2), depth: a.depth * q, gap: a.gap * q }, lens = config.engine === 'none' ? null : new Lens(), k = a.fine || Math.min(2, dpr());
      // a copy with see-through parts cannot be split into colours and put together again
      const turn = o.rainbow && !(copy && !this.mirror) ? boxTurn(W, H, R, o.bezel * 0.5, k, BLEED, !copy) : null;
      const map = boxBend(W, H, R, { ...o, zoom: 1 }, k, BLEED, !copy);
      const pad = Math.ceil(map.out) + BLEED;                  // how far outside its outline the lens looks
      lens?.set(map, W, H, { turn, pad, blur: copy && a.blur ? a.blur * q : null, melt: Math.max(0.4, a.melt / dpr()) });
      s = { W, H, R, lens, pad, shaped: map.shaped, light: boxLight(W / z, H / z, R / z, a, dpr(), true), z, key };
      this.shapes.set(key, s);
      if (this.shapes.size > 40) { const [old] = this.shapes.keys(); if (old !== this.now?.key) { this.shapes.get(old).lens?.destroy(); this.shapes.delete(old); } }
    }
    return s;
  }

  /** The lens for an item. `now` is the width the drop has while it comes from a wider or a narrower one. */
  lensFor(w, h, r, now = w) {
    const y = h * this.o.grow;
    return this.shape((Math.abs(now - w) < 1 ? w : Math.ceil(now / STEP) * STEP) + y * this.o.wide * 2, h + y * 2, r + y);
  }

  /** Makes the lenses a flight will need before it starts. */
  warm(sizes) {
    const list = sizes.map((s) => [s.w, s.h, s.r]), all = sizes.map((s) => s.w), most = Math.max(...all);
    for (let k = Math.ceil(Math.min(...all) / STEP) * STEP; most - k > 1; k += STEP) list.push([sizes[0].w, sizes[0].h, sizes[0].r, k]);
    clearTimeout(this.later);
    const next = () => { const t = performance.now(); while (list.length && performance.now() - t < 6) this.lensFor(...list.shift()); if (list.length) this.later = setTimeout(next, 30); };
    this.later = setTimeout(next, 120);
  }

  use(s) {
    if (this.now === s) return;
    this.now = s;
    Object.assign(this.el.style, { width: s.W + 'px', height: s.H + 'px', borderRadius: s.R + 'px' });
    this.bent.style.inset = -s.pad + 'px'; this.view.classList.toggle('lg-shaped', !!(s.lens && s.shaped));
    setLight(this.light, s.light);
    if (s.z !== 1) {                                          // the light is not filtered, so it keeps its own size
      const { out } = s.light;
      Object.assign(this.light.style, { right: 'auto', bottom: 'auto', left: -out * s.z + 'px', top: -out * s.z + 'px', width: s.W / s.z + out * 2 + 'px', height: s.H / s.z + out * 2 + 'px', transformOrigin: '0 0', transform: `scale(${s.z})` });
    }
    if (this.o.glint) (this.glint ||= new Glint(this.el)).fit(s.W / s.z, s.H / s.z, s.R / s.z, this.o.scale, dpr());
    this.k = -1; this.hue = -1;
    const f = filterCss({ ...this.o, blur: this.o.blur * this.o.scale }, s.lens ? s.lens.url : '');
    if (this.room) this.bent.style.filter = filterCss({ ...this.o, blur: 0 }, s.lens.url);
    else setBackdrop(this.bent, f);
  }

  draw() {
    if (!this.placed) return;
    const { m, w, h, o } = this, up = Math.max(0, this.up.x), k = Math.min(1, up), g = this.gain;
    const { x: cx, y: cy, w: ww, h: hh } = m.box(w.x + g.x * 2 * up, h.x + g.y * 2 * up, o.scale);
    this.use(this.lensFor(w.to, h.to, this.radius ?? 1e3, w.x));
    const s = this.now, sx = ww / s.W, sy = hh / s.H;
    const put = (e, W, H) => { e.style.transform = `translate(${(cx - W / 2).toFixed(2)}px,${(cy - H / 2).toFixed(2)}px) scale(${(ww / W).toFixed(4)},${(hh / H).toFixed(4)})`; };
    put(this.el, s.W, s.H); put(this.rest, w.to, h.to);
    if (this.lying !== s.key + this.radius) { this.lying = s.key + this.radius; Object.assign(this.rest.style, { width: w.to + 'px', height: h.to + 'px', borderRadius: (this.radius ?? 1e3) + 'px' }); }
    // `holds`: the labels are printed inside the copy, so it stays until the drop has come to rest
    const seen = k > 0.004 || !!(this.holds && this.busy);
    const woke = seen && !this.seen;
    if (seen !== this.seen) { this.seen = seen; this.el.style.display = seen ? 'block' : 'none'; }
    this.rest.style.opacity = (1 - k).toFixed(3);
    if (seen) {
      this.light.style.opacity = k.toFixed(3);
      this.el.style.setProperty('--lg-up', k.toFixed(3));
      if (Math.abs(k - this.k) > 0.004 || (k === 1 && this.k !== 1)) { this.k = k; s.lens?.strength(k); }
      const hue = o.rainbow * o.scale * k * (1 + (o.rush - 1) * this.rush);
      if (Math.abs(hue - this.hue) > 0.04) { this.hue = hue; s.lens?.part(hue * s.z); }
      this.glint?.draw(((m.x.x + m.y.x) * 0.4) / this.glint.rim + up * 0.12, o.glint * k * this.gleam);
      if (this.room) {                                        // undoes the drop's own move and stretch
        const r = this.room.style; r.left = (s.pad + s.W / 2 - (cx + ROOM) / sx).toFixed(3) + 'px'; r.top = (s.pad + s.H / 2 - (cy + ROOM) / sy).toFixed(3) + 'px';
        r.transform = `scale(${(1 / sx).toFixed(5)},${(1 / sy).toFixed(5)})`;
        if (woke) this.mirror?.sync();
        if (this.mirror) Object.assign(this.ghost.style, { left: cx - ww / 2 + 'px', top: cy - hh / 2 + 'px', width: ww + 'px', height: hh + 'px', borderRadius: `${s.R * sx}px/${s.R * sy}px`, opacity: 1 - k });
      }
    }
    this.onframe?.({ x: cx - ww / 2, y: cy - hh / 2, w: ww, h: hh, rx: s.R * sx, ry: s.R * sy }, k, s.pad);
  }

  /** Safari and Firefox: a copy of the page under the drop, so it has something to bend. */
  reflect(source, look) {
    this.fit();
    if (!this.space || ((this.mirror?.source || null) === source && (!source || this.mirror.look === (look || '')))) return;
    this.mirror?.destroy(); this.mirror = source ? new Mirror(source, this.space, look) : null;
    this.ghost.style.display = source ? '' : 'none';
    this.forget(); this.draw(); this.mirror?.sync();
  }

  forget() { this.shapes.forEach((s) => s.lens?.destroy()); this.shapes.clear(); this.now = null; }
  set(o) { Object.assign(this.o, o); this.forget(); this.draw(); }
  destroy() { stop(this); clearTimeout(this.later); this.forget(); this.mirror?.destroy(); this.el.remove(); this.rest.remove(); }
}

/** SVG path of a rounded box with elliptical corners. */
export function boxPath({ x, y, w, h, rx, ry }) {
  const n = (v) => v.toFixed(2), a = `a${n(rx)} ${n(ry)} 0 0 1 `;
  return `M${n(x + rx)} ${n(y)}h${n(w - 2 * rx)}${a}${n(rx)} ${n(ry)}v${n(h - 2 * ry)}${a}${n(-rx)} ${n(ry)}h${n(2 * rx - w)}${a}${n(-rx)} ${n(-ry)}v${n(2 * ry - h)}${a}${n(rx)} ${n(-ry)}z`;
}

/** Cuts the drop's outline out of an element that lies at (x, y) in the host. */
export function cut(el, rect, x = 0, y = 0, w = 0, h = 0) {
  el.style.clipPath = rect ? `path(evenodd,"M-99-99h${(w + 198).toFixed(0)}v${(h + 198).toFixed(0)}h${(-w - 198).toFixed(0)}z${boxPath({ ...rect, x: rect.x - x, y: rect.y - y })}")` : '';
}
