// The drop: a small lens that lifts off, stretches while it travels and settles again.
// Tabs, the switch and the slider are all the same drop with different things under it.
import { boxBend, boxTurn, boxLight } from './paint.js';
import { Lens } from './lens.js';
import { Mirror } from './mirror.js';
import { Spring, animate, stop, calm } from './spring.js';
import { config, filterCss, make, setBackdrop, setLight } from './base.js';

export const dropDefaults = {
  // The rim is turned up, so near the edge the drop looks outwards: a strip of what lies
  // around it is stretched along the rim, and the middle stays clear.
  bezel: 22, depth: 23, gap: 8, ior: 1.5, profile: 'lip',
  zoom: 1.13,       // how much larger the label under it gets
  blur: 0, saturate: 1,
  rainbow: 1.1,     // px the colours part along the rim while it is still
  rush: 2.4,        // times more than that at full speed
  light: 0, shine: 0.26, glow: 0, rim: 1, shade: 0.27, back: 1, side: 0,
  grow: 0.16,       // how much it gains on every side when it lifts, as a part of its height
  wide: 1.28,       // and this many times more at its ends
  speed: 19,        // how quickly it travels
};

const STEP = 10, ROOM = 80, BLEED = 4;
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
    this.shapes = new Map(); this.rush = 0;
    this.l = new Spring(); this.r = new Spring(); this.t = new Spring(); this.b = new Spring();
    this.w = new Spring(); this.h = new Spring(); this.up = new Spring();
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

  /** Where it should lie, in px from the host's top left corner. */
  aim({ x, y, w, h }, radius) {
    this.l.to = x; this.r.to = x + w; this.t.to = y; this.b.to = y + h; this.w.to = w; this.h.to = h;
    if (radius !== undefined) this.radius = radius;
    if (!this.placed || calm()) return this.jump();
    animate(this);
  }
  jump() {
    this.placed = true;
    for (const s of [this.l, this.r, this.t, this.b, this.w, this.h]) s.jump(s.to);
    if (calm()) this.up.jump(0);
    this.draw();
  }
  lift(on) { this.up.to = on && !calm() ? 1 : 0; animate(this); }
  get lifted() { return this.up.to === 1; }

  tick(dt) {
    const { l, r, t, b, w, h, up, o } = this, x0 = l.x + r.x, y0 = t.x + b.x;
    this.pull(l, r, dt); this.pull(t, b, dt);
    w.step(dt, o.speed, 1); h.step(dt, o.speed, 1);
    up.step(dt, up.to ? 20 : 13, up.to ? 0.62 : 0.85);
    // the faster it goes, the further its colours part
    const v = Math.min(1, Math.hypot(l.x + r.x - x0, t.x + b.x - y0) / 2 / dt / 700);
    this.rush += (v - this.rush) * (1 - Math.exp(-dt * (v > this.rush ? 22 : 7)));
    const rest = [l, r, t, b, w, h].every((s) => s.still()) && up.still(0.002) && (this.rush < 0.02 || !up.to);
    if (rest) { for (const s of [l, r, t, b, w, h, up]) s.jump(s.to); this.rush = 0; }
    this.draw();
    if (rest) this.onrest?.();
    return !rest;
  }

  // Two springs, one for each end. The end that leads is stiffer than the one that
  // trails, so the drop gets longer when it speeds up and gathers itself on arrival.
  // Nothing in here knows about "stretching": it simply comes out that way.
  pull(a, z, dt) {
    const way = a.to + z.to - a.x - z.x, far = Math.min(1, Math.abs(way) / 40), s = this.o.speed;
    const front = way > 0 ? z : a, back = way > 0 ? a : z;
    front.step(dt, s * (1 + 0.3 * far), 0.8);
    back.step(dt, s * (1 - 0.28 * far), 0.86);
  }

  /** What it gains on each side when it is up, px. */
  get gain() { const y = this.h.to * this.o.grow; return { x: y * this.o.wide, y }; }

  /**
   * Makes the lens for a given size, or takes it from the shelf. Sizes go in steps of
   * STEP px and the few px in between are done by scaling, so one flight needs about
   * five lenses and the ends of the drop stay round however long it gets.
   */
  shape(w, h, radius) {
    const W = Math.ceil(w / STEP) * STEP, H = Math.ceil(h / 2) * 2, R = Math.min(radius, W / 2, H / 2), key = W + 'x' + H + 'x' + R.toFixed(1);
    let s = this.shapes.get(key);
    if (!s) {
      const o = { ...this.o, bezel: Math.min(this.o.bezel, W / 2, H / 2) }, lens = config.engine === 'none' ? null : new Lens(), k = Math.min(2, dpr());
      // a copy with see-through parts cannot be split into colours and put together again
      const copy = config.engine === 'copy', turn = o.rainbow && !(copy && !this.mirror) ? boxTurn(W, H, R, o.bezel * 0.5, k, BLEED) : null;
      const map = boxBend(W, H, R, { ...o, zoom: 1 }, k, BLEED);
      const pad = Math.ceil(map.out) + BLEED;                  // how far outside its outline the lens looks
      lens?.set(map, W, H, { turn, pad, blur: copy && o.blur ? o.blur : null });
      s = { W, H, R, lens, pad, light: boxLight(W, H, R, o, dpr()), key };
      this.shapes.set(key, s);
      if (this.shapes.size > 40) { const [old] = this.shapes.keys(); if (old !== this.now?.key) { this.shapes.get(old).lens?.destroy(); this.shapes.delete(old); } }
    }
    return s;
  }

  /** Makes the lenses a flight will need before it starts. */
  warm(sizes) {
    const list = [], { grow, wide } = this.o;
    for (const { w, h, r } of sizes) { const y = h * grow * 2, x = y * wide; for (let k = w + x; k <= w * 1.6 + x; k += STEP) list.push([k, h * 1.06 + y * 1.1, r + y / 2]); }
    clearTimeout(this.later);
    const next = () => { const t = performance.now(); while (list.length && performance.now() - t < 6) this.shape(...list.pop()); if (list.length) this.later = setTimeout(next, 30); };
    this.later = setTimeout(next, 120);
  }

  use(s) {
    if (this.now === s) return;
    this.now = s;
    Object.assign(this.el.style, { width: s.W + 'px', height: s.H + 'px', borderRadius: s.R + 'px' });
    this.bent.style.inset = -s.pad + 'px';
    setLight(this.light, s.light);
    this.k = -1; this.hue = -1;
    const f = filterCss(this.o, s.lens ? s.lens.url : '');
    if (this.room) this.bent.style.filter = filterCss({ ...this.o, blur: 0 }, s.lens.url);
    else setBackdrop(this.bent, f);
  }

  draw() {
    if (!this.placed) return;
    const { l, r, t, b, w, h, o } = this, up = Math.max(0, this.up.x), k = Math.min(1, up), g = this.gain;
    // water keeps its volume: longer means thinner
    const long = (r.x - l.x) / Math.max(1, w.x), tall = (b.x - t.x) / Math.max(1, h.x);
    const thin = (v) => Math.max(0.78, Math.min(1.06, 1 / Math.sqrt(Math.max(0.2, v))));
    const ww = (r.x - l.x) * thin(tall) + g.x * 2 * up, hh = (b.x - t.x) * thin(long) + g.y * 2 * up;
    const cx = (l.x + r.x) / 2, cy = (t.x + b.x) / 2;
    // Always a little bigger than needed, never smaller: Safari misplaces what is inside
    // a filtered element that is being scaled up, and scaling down also looks sharper.
    this.use(this.shape(Math.min(ww + g.x * 2 * (1 - up), w.to * 2.4 + g.x * 2), h.to * 1.06 + g.y * 2.2, (this.radius ?? 1e3) + g.y));
    const s = this.now, sx = ww / s.W, sy = hh / s.H;
    const put = (e, W, H) => { e.style.transform = `translate(${(cx - W / 2).toFixed(2)}px,${(cy - H / 2).toFixed(2)}px) scale(${(ww / W).toFixed(4)},${(hh / H).toFixed(4)})`; };
    put(this.el, s.W, s.H); put(this.rest, w.to, h.to);
    if (this.lying !== s.key + this.radius) { this.lying = s.key + this.radius; Object.assign(this.rest.style, { width: w.to + 'px', height: h.to + 'px', borderRadius: (this.radius ?? 1e3) + 'px' }); }
    const seen = k > 0.004;
    const woke = seen && !this.seen;
    if (seen !== this.seen) { this.seen = seen; this.el.style.display = seen ? 'block' : 'none'; }
    this.rest.style.opacity = (1 - k).toFixed(3);
    if (seen) {
      this.light.style.opacity = k.toFixed(3);
      this.el.style.setProperty('--lg-up', k.toFixed(3));
      if (Math.abs(k - this.k) > 0.004 || (k === 1 && this.k !== 1)) { this.k = k; s.lens?.strength(k); }
      const hue = o.rainbow * k * (1 + (o.rush - 1) * this.rush);
      if (Math.abs(hue - this.hue) > 0.04) { this.hue = hue; s.lens?.part(hue); }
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
    if (!this.space || (this.mirror?.source || null) === source) return;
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
