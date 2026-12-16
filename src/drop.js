// The drop: a small lens that lifts off, gives like water while it travels and settles again.
// Tabs, the switch and the slider are all the same drop with different things under it.
// How it moves is in water.js; here it gets its glass and is put on the page.
import { boxBend, boxTurn, boxLight } from './paint.js';
import { Lens } from './lens.js';
import { Mirror } from './mirror.js';
import { Spring, animate, stop, calm } from './spring.js';
import { Glint } from './glint.js';
import { Print, SPILL } from './print.js';
import { Edge, pullOf } from './edge.js';
import { Water } from './water.js';
import { atRest } from './rest.js';
import { config, filterCss, make, setBackdrop, setLight, sourceOf, visible } from './base.js';

export const dropDefaults = {
  // A narrow rim that is turned up a little. It draws in what lies around it, and the rest of the drop is as flat as a window.
  bezel: 14, depth: 9, gap: 22, ior: 1.5, profile: 'lip',
  zoom: 1.13,       // how much larger the label under it gets
  smear: 1,         // how far the rim draws out a label or a badge it passes over
  veil: 1,          // how much of its bar's colour stays in it
  frost: 1,         // and how much of the bar's frost. Both 0: as clear as water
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

const STEP = 10, ROOM = 80, BLEED = 4, CLEAR = 0.4;
const VIVID = 0.4;       // how much of its bar's brighter colours it takes over. With all of them the strip beside the bar would look painted
const STRIP = 22;        // px: the rainbow stays near the rim, however wide that is
const SPARE = 1.24;      // the copy must never be scaled up, so its lens is made this much larger than the drop at rest
const dpr = () => Math.min(3, Math.max(1, window.devicePixelRatio || 1));

/**
 * When a graphics card meets an effect for the first time it has to build a program for it, and the window stands
 * still meanwhile. Chromium keeps the programs for the next visit, but on the first one every first flight would
 * stumble. So a double of the drop, too faint to be seen, makes a short flight in a corner of the window while nothing
 * else moves. Which programs are needed depends on the size of things as well, so the double has the real size.
 */
const flown = new Set();
export function rehearse(drop, ink, night) {
  if (config.engine !== 'live' || calm()) return;
  const { o, host, pane } = drop, w = ink ? drop.w.to : 56, h = ink ? drop.h.to : 40, W = ink ? host.clientWidth : 200, H = ink ? host.clientHeight : 60;
  const kind = [o.rainbow > 0, o.glint > 0, o.blur > 0, !!ink, !!night, w * h > 9e3, pane && [pane.o.blur * o.frost > 0, pane.o.rainbow > 0, pane.o.zoom !== 1]].join();
  if (flown.has(kind)) return;
  flown.add(kind);
  atRest(() => {
    const stage = make('lg-stage', document.documentElement), d = new Drop(stage, { ...o, scale: ink ? o.scale : 1 }), at = { x: ink ? drop.m.x.to - w / 2 : 24, y: ink ? drop.m.y.to - h / 2 : 10, w, h };
    stage.setAttribute('aria-hidden', 'true'); Object.assign(stage.style, { width: W + 'px', height: H + 'px' });
    const bar = pane && new pane.constructor(stage, { ...pane.o, radius: pane.b.r }); if (bar) d.lie(bar);
    if (ink) { const p = ink.cloneNode(true); p.style.display = ''; d.print(p, night); }
    d.aim(at, drop.radius ?? 20); d.lift(true);
    setTimeout(() => d.aim({ ...at, x: at.x + (at.x + w * 2 < W ? w : -w) }, drop.radius ?? 20), 120);
    setTimeout(() => { d.onrest = () => { d.destroy(); bar?.destroy(); stage.remove(); }; d.lift(false); }, 380);
  });
}

/**
 * A piece of the host seen through a window that moves over it: whatever the window does, what is in `space` stays where
 * it is. Safari repaints a moving box by its own size, not by what sticks out of it, so there is ROOM px to spare on every
 * side. And it is moved with left and top, because inside a filtered element Safari loses track of long translates.
 */
class Room {
  constructor(window) { this.el = make('lg-room', window); this.space = make('lg-space', this.el); }
  fit(host) {
    const w = host.clientWidth, h = host.clientHeight;
    Object.assign(this.space.style, { width: w + 'px', height: h + 'px' }); Object.assign(this.el.style, { width: w + ROOM * 2 + 'px', height: h + ROOM * 2 + 'px' });
  }
  /** The window has its middle at (cx, cy), and (x, y) from its own corner. It is stretched by sx and sy. */
  stay(cx, cy, sx, sy, x, y) {
    Object.assign(this.el.style, { left: (x - (cx + ROOM) / sx).toFixed(3) + 'px', top: (y - (cy + ROOM) / sy).toFixed(3) + 'px', transform: `scale(${(1 / sx).toFixed(5)},${(1 / sy).toFixed(5)})` });
  }
}

export class Drop {
  /** onframe(rect, lift) is called whenever the drop is drawn. rect: { x, y, w, h, rx, ry }, in host px. */
  constructor(host, options, onframe) {
    this.host = host; this.o = { ...dropDefaults, ...options }; this.onframe = onframe;
    this.rest = make('lg-rest', host);                        // what it looks like lying down
    this.el = make('lg-drop', host);
    this.view = make('lg-view', this.el);
    this.top = make('lg-top', host); this.light = make('lg-light', this.top);      // the light lies over everything, over the print as well
    // The glass itself is a little larger than its outline and cut to it: a browser hands a
    // lens nothing that lies beyond its own box, and at the rim it may look there.
    this.bent = make('lg-bent', this.view);
    [this.rest, this.el, this.top].forEach((e) => e.setAttribute('aria-hidden', 'true'));
    if (config.engine === 'copy') {
      this.room = new Room(this.bent); this.space = this.room.space;
      this.ghost = make('lg-ghost');                          // the resting look again, for copies that cover it
      this.fit();
    }
    this.shapes = new Map(); this.rush = this.gleam = 0;
    this.m = new Water(); this.w = new Spring(); this.h = new Spring(); this.up = new Spring();
    this.draw();
  }

  /**
   * The pane of glass it lies in. Seen through one lens, the page and the edge of the pane would be bent alike, and the
   * edge would cut what is bent in two. So each gets its own. The drop lies under the pane, and the pane opens above it:
   * the drop bends the page itself, as frosted as the pane is. Above that comes the veil, the pane's colour with its
   * edge, see edge.js. Where the drop has a copy of the page, it simply covers the pane.
   */
  lie(pane) {
    this.pane = pane; this.veil = make('lg-veil'); this.edge = new Edge(this.veil);
    if (config.engine === 'live') { this.el.style.zIndex = -2; this.rest.before(this.veil); } else this.el.after(this.veil);
  }
  /** What stays in it of the glass of its pane. */
  get glass() {
    const { o, pane } = this, p = pane?.o;
    return { blur: visible(o.blur * o.scale + (p ? p.blur * o.frost : 0)), saturate: o.saturate * (1 + ((p?.saturate ?? 1) - 1) * VIVID), bright: p?.bright ?? 1 };
  }

  /** Lying down it looks like the rest of the pane. It has its own look before it has grown over the edge of it. */
  open(k, rect, hue) {
    const { pane, now: s, veil, o } = this, t = Math.min(1, k / CLEAR), h = t * t * (3 - 2 * t);
    // the veil is cut out in the same way as the hole it fills: a box that is moved and stretched would be off by half a pixel, and that is a line
    veil.style.clipPath = rect ? `path("${boxPath({ ...rect, x: rect.x + SPILL, y: rect.y + SPILL })}")` : '';
    if (rect) { veil.style.opacity = pane.tint.style.opacity; this.edge.wash.style.opacity = (1 - (1 - o.veil) * h).toFixed(3); this.edge.draw(pane, rect, s, o.scale, k, hue); }
    if (this.room) return;
    const { lens, tint, light, halo, b: { w, h: H } } = pane;
    lens?.hole(s.lens?.map, s.W, s.H, rect, h); cut(tint, rect, 0, 0, w, H); cut(light, rect, -halo, -halo, w + halo * 2, H + halo * 2);
  }

  /**
   * A layer of the host with something printed on it. It is seen only through the drop, and it lies right under the
   * glass, so it bends in a way of its own, see print.js. `night`: the host is dark.
   */
  print(ink, night) {
    this.ink?.remove(); this.ink = ink;
    if (this.room) { if (!this.sheet) { this.sheet = make('lg-sheet'); this.top.prepend(this.sheet); this.desk = new Room(this.sheet); } this.desk.space.append(ink); this.fit(); }
    else { this.host.insertBefore(ink, this.top); if (this.placed) rehearse(this, ink, night); }
    const other = this.night !== night; this.night = night;
    for (const s of this.shapes.values()) { if (other) { s.print?.destroy(); s.print = null; } this.paper(s); }
    if (this.now) { (this.sheet || ink).style.filter = this.now.print?.url || ''; if (this.seen) this.draw(); }
  }
  /** The lens for what is printed. */
  paper(s) {
    if (s.print || !this.ink || !s.lens) return;
    s.print = new Print(s, this.o.scale * s.z, this.night);
  }

  fit() { this.room?.fit(this.host); this.desk?.fit(this.host); }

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
      const turn = o.rainbow && !(copy && !this.mirror) ? boxTurn(W, H, R, { bezel: Math.min(o.bezel, STRIP * q) }, k, BLEED, !copy) : null;
      const map = boxBend(W, H, R, { ...o, zoom: 1 }, k, BLEED, !copy);
      const pad = Math.ceil(map.out) + BLEED;                  // how far outside its outline the lens looks
      lens?.set(map, W, H, { turn, pad, blur: copy && this.glass.blur ? this.glass.blur * z : null, melt: Math.max(0.4, a.melt / dpr()) });
      s = { W, H, R, lens, pad, pull: pullOf(o), shaped: map.shaped, light: boxLight(W / z, H / z, R / z, a, dpr(), true), z, key };
      this.shapes.set(key, s); this.paper(s);
      if (this.shapes.size > 40) { const [old] = this.shapes.keys(); if (old !== this.now?.key) { this.drown(this.shapes.get(old)); this.shapes.delete(old); } }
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
    const g = this.glass, look = g.blur + ' ' + g.saturate + ' ' + g.bright;
    if (this.now === s && this.look === look) return;
    this.now = s; this.look = look;
    for (const e of [this.el, this.top]) Object.assign(e.style, { width: s.W + 'px', height: s.H + 'px', borderRadius: s.R + 'px' });
    if (this.ink) (this.sheet || this.ink).style.filter = s.print?.url || '';
    this.bent.style.inset = -s.pad + 'px'; this.view.classList.toggle('lg-shaped', !!(s.lens && s.shaped));
    setLight(this.light, s.light);
    if (s.z !== 1) {                                          // the light is not filtered, so it keeps its own size
      const { out } = s.light;
      Object.assign(this.light.style, { right: 'auto', bottom: 'auto', left: -out * s.z + 'px', top: -out * s.z + 'px', width: s.W / s.z + out * 2 + 'px', height: s.H / s.z + out * 2 + 'px', transformOrigin: '0 0', transform: `scale(${s.z})` });
    }
    if (this.o.glint) (this.glint ||= new Glint(this.top)).fit(s.W / s.z, s.H / s.z, s.R / s.z, this.o.scale, dpr());
    this.k = -1; this.hue = -1;
    if (this.room) { s.lens?.frost(g.blur * s.z); this.bent.style.filter = filterCss({ blur: 0, saturate: this.o.saturate }, s.lens?.url || ''); }
    else setBackdrop(this.bent, filterCss(g, s.lens?.url || ''));
  }

  draw() {
    if (!this.placed) return;
    const { m, w, h, o } = this, up = Math.max(0, this.up.x), k = Math.min(1, up), g = this.gain;
    const { x: cx, y: cy, w: ww, h: hh } = m.box(w.x + g.x * 2 * up, h.x + g.y * 2 * up, o.scale);
    this.use(this.lensFor(w.to, h.to, this.radius ?? 1e3, w.x));
    const s = this.now, sx = ww / s.W, sy = hh / s.H;
    const put = (e, W, H) => { e.style.transform = `translate(${(cx - W / 2).toFixed(2)}px,${(cy - H / 2).toFixed(2)}px) scale(${(ww / W).toFixed(4)},${(hh / H).toFixed(4)})`; };
    put(this.el, s.W, s.H); put(this.top, s.W, s.H); put(this.rest, w.to, h.to);
    if (this.lying !== s.key + this.radius) { this.lying = s.key + this.radius; Object.assign(this.rest.style, { width: w.to + 'px', height: h.to + 'px', borderRadius: (this.radius ?? 1e3) + 'px' }); }
    const seen = k > 0.004;
    const woke = seen && !this.seen;
    const pane = (this.mirror || config.engine === 'live') && this.pane, box = { x: cx - ww / 2, y: cy - hh / 2, w: ww, h: hh, rx: s.R * sx, ry: s.R * sy };
    if (seen !== this.seen) {
      this.seen = seen; for (const e of [this.el, this.top]) e.style.display = seen ? 'block' : 'none';
      if (this.veil) Object.assign(this.veil.style, { display: seen && pane ? 'block' : 'none' });
      if (!seen && pane) this.open(0, null);
    }
    const hue = o.rainbow * k * (1 + (o.rush - 1) * this.rush);
    if (this.ink) s.print?.draw(box, this.host, o.smear * k);
    this.rest.style.opacity = (1 - k).toFixed(3);
    if (seen) {
      this.light.style.opacity = k.toFixed(3);
      this.el.style.setProperty('--lg-up', k.toFixed(3));
      if (pane) this.open(k, box, hue * 2);
      if (Math.abs(k - this.k) > 0.004 || (k === 1 && this.k !== 1)) { this.k = k; s.lens?.strength(k); }
      if (Math.abs(hue - this.hue) * o.scale > 0.04) { this.hue = hue; s.lens?.part(hue * o.scale * s.z); }
      this.glint?.draw(((m.x.x + m.y.x) * 0.4) / this.glint.rim + up * 0.12, o.glint * k * this.gleam);
      this.desk?.stay(cx, cy, sx, sy, s.W / 2, s.H / 2);
      if (this.room) {
        this.room.stay(cx, cy, sx, sy, s.pad + s.W / 2, s.pad + s.H / 2);
        if (woke) this.mirror?.sync();
        if (this.mirror) Object.assign(this.ghost.style, { left: cx - ww / 2 + 'px', top: cy - hh / 2 + 'px', width: ww + 'px', height: hh + 'px', borderRadius: `${s.R * sx}px/${s.R * sy}px`, opacity: 1 - k });
      }
    }
    this.onframe?.(box, k, s.pad);
  }

  /** Safari and Firefox: a copy of the page under the drop, so it has something to bend. `own`: the source it was given, if any. */
  reflect(source, look, own) {
    this.fit();
    if (!this.space || ((this.mirror?.source || null) === source && (!source || this.mirror.look === (look || '')))) return;
    this.mirror?.destroy(); this.mirror = source ? new Mirror(source, this.space, look, () => sourceOf(this.host, own), ROOM / 2) : null;
    this.ghost.style.display = source ? '' : 'none';
    this.forget(); this.draw(); this.mirror?.sync();
  }

  drown(s) { s.lens?.destroy(); s.print?.destroy(); }
  forget() { this.shapes.forEach((s) => this.drown(s)); this.shapes.clear(); this.now = null; }
  set(o) { Object.assign(this.o, o); this.forget(); this.draw(); }
  destroy() { stop(this); clearTimeout(this.later); this.forget(); this.mirror?.destroy(); for (const e of [this.el, this.top, this.rest, this.ink, this.veil]) e?.remove(); }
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
