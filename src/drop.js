// The drop: a small lens that lifts off, gives like water while it travels and settles again.
// Tabs, the switch and the slider are all the same drop with different things under it.
// How it moves is in water.js; here it gets its glass and is put on the page.
import { bandOf, boxBend, boxTurn, boxLight } from './paint.js';
import { Lens } from './lens.js';
import { Mirror } from './mirror.js';
import { Spring, animate, stop, calm } from './spring.js';
import { Glint } from './glint.js';
import { Print, SPILL, INSET } from './print.js';
import { Edge, pullOf } from './edge.js';
import { Water } from './water.js';
import { Sway, reachOf } from './sway.js';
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
  sway: 1,          // how much the page sways in it while it travels, and after that
  fine: 0, melt: 0, // px of map per px of glass, and the last blur in px of the screen: a rim that bends hard needs more of both
  scale: 1,         // makes everything above that is in px larger
};

export const BLEED = 4;
const STEP = 10, ROOM = 80, CLEAR = 0.4;
const VIVID = 0.4;       // how much of its bar's brighter colours it takes over. With all of them the strip beside the bar would look painted
const STRIP = 22;        // px: the rainbow stays near the rim, however wide that is
const SPARE = 1.24;      // the copy must never be scaled up, so its lens is made this much larger than the drop at rest
export const dpr = () => Math.min(3, Math.max(1, window.devicePixelRatio || 1));

/**
 * When a graphics card meets an effect for the first time it has to build a program for it, and the window stands
 * still meanwhile. Chromium keeps the programs for the next visit, but on the first one every first flight would
 * stumble. So a double of the drop, too faint to be seen, makes a short flight in a corner of the window while nothing
 * else moves. Which programs are needed depends on the size of things as well, so the double has the real size.
 */
const flown = new Set();
export function rehearse(drop, ink, night) {
  if (drop.way !== 'live' || calm()) return;
  const { o, host, pane } = drop, w = ink ? drop.w.to : 56, h = ink ? drop.h.to : 40, W = ink ? host.clientWidth : 200, H = ink ? host.clientHeight : 60;
  const kind = [o.rainbow > 0, o.glint > 0, o.blur > 0, !!ink, !!night, w * h > 9e3, pane && [pane.o.blur * o.frost > 0, pane.o.rainbow > 0, pane.o.zoom !== 1]].join();
  if (flown.has(kind)) return;
  flown.add(kind);
  atRest(() => {
    const stage = make('lg-stage', document.documentElement), d = new drop.constructor(stage, { ...o, scale: ink ? o.scale : 1 }), at = { x: ink ? drop.m.x.to - w / 2 : 24, y: ink ? drop.m.y.to - h / 2 : 10, w, h };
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
 * side. And it is moved with left and top, because inside a filtered element Safari loses track of long translates. But
 * browsers lay a box only on whole px, so what is left over goes into the transform.
 */
class Room {
  constructor(window) { this.el = make('lg-room', window); this.space = make('lg-space', this.el); }
  fit(host) {
    const w = host.clientWidth, h = host.clientHeight;
    Object.assign(this.space.style, { width: w + 'px', height: h + 'px' }); Object.assign(this.el.style, { width: w + ROOM * 2 + 'px', height: h + ROOM * 2 + 'px' });
  }
  /** The window has its middle at (cx, cy), and (x, y) from its own corner. It is stretched by sx and sy. */
  stay(cx, cy, sx, sy, x, y) {
    const left = x - (cx + ROOM) / sx, top = y - (cy + ROOM) / sy, l = Math.round(left), t = Math.round(top);
    Object.assign(this.el.style, { left: l + 'px', top: t + 'px', transform: `translate(${(left - l).toFixed(3)}px,${(top - t).toFixed(3)}px) scale(${(1 / sx).toFixed(5)},${(1 / sy).toFixed(5)})` });
  }
}

export class Drop {
  static defaults = dropDefaults;
  static pills = ['rgba(0,0,0,.1)', 'rgba(0,0,0,.28)'];      // what it looks like lying down, on a light bar and on a dark one
  /** onframe(rect, lift) is called whenever the drop is drawn. rect: { x, y, w, h, rx, ry }, in host px. `way`: how it is drawn, the same as its pane, see bed.js. */
  constructor(host, options, onframe, way = config.engine) {
    this.host = host; this.way = way; this.o = { ...this.constructor.defaults, ...options }; this.onframe = onframe;
    this.rest = make('lg-rest', host);                        // what it looks like lying down
    this.el = make('lg-drop', host);
    this.view = make('lg-view', this.el);
    this.top = make('lg-top', host); this.light = make('lg-light', this.top);      // the light lies over everything, over the print as well
    // The glass itself is a little larger than its outline and cut to it: a browser hands a
    // lens nothing that lies beyond its own box, and at the rim it may look there.
    this.bent = make('lg-bent', this.view);
    [this.rest, this.el, this.top].forEach((e) => e.setAttribute('aria-hidden', 'true'));
    if (way === 'copy') {
      this.room = new Room(this.bent); this.space = this.room.space;
      this.ghost = make('lg-ghost');                          // the resting look again, for copies that cover it
      this.fit();
    }
    this.shapes = new Map(); this.inks = []; this.rush = this.gleam = 0;
    this.m = new Water(); this.flow = new Sway(); this.w = new Spring(); this.h = new Spring(); this.up = new Spring();
    this.draw();
  }

  /**
   * The pane of glass it lies in. Seen through one lens, the page and the edge of the pane would be bent alike, and the
   * edge would cut what is bent in two. So each gets its own. The drop lies under the pane, and the pane opens above it:
   * the drop bends the page itself, as frosted as the pane is. Above that comes the veil, the pane's colour with its
   * edge, see edge.js. Where the drop has a copy of the page, it simply covers the pane.
   */
  lie(pane) { this.pane = pane; pane.drop = this; pane.paint(); this.veil = make('lg-veil'); this.edge = new Edge(this.veil); this.arrange(); }
  /** Is its glass drawn by a shader, together with that of its pane, see bed.js, or by itself, see groove.js? */
  get drawn() { return !!this.lent || !!this.pane?.bed; }
  lend(on) {
    if (!!this.lent === on) return; this.lent = on;
    this.bent.style.display = on ? 'none' : ''; if (on) { this.mirror?.destroy(); this.mirror = null; }
    this.forget(); this.draw();
  }
  /** Does it lie under its pane? In Chromium, and where the glass is drawn on the picture, see bed.js. */
  get deep() { return this.way === 'live' || !!this.pane?.bed; }
  /** The pane may go from one way to the other. */
  arrange() {
    if (!this.veil) return;
    const { deep } = this; this.el.style.zIndex = deep ? -2 : ''; if (deep) this.rest.before(this.veil); else this.el.after(this.veil);
    if (this.way === 'live') return;
    this.bent.style.display = deep ? 'none' : ''; this.mirror?.destroy(); this.mirror = null; this.spot = null;
    this.forget(); this.draw();
  }
  /** What stays in it of the glass of its pane. */
  get glass() {
    const { o, pane } = this, p = pane?.o;
    return { blur: visible(o.blur * o.scale + (p ? p.blur * o.frost : 0)), contrast: p?.contrast ?? 1, saturate: o.saturate * (1 + ((p?.saturate ?? 1) - 1) * VIVID), bright: p?.bright ?? 1 };
  }

  /** Lying down it looks like the rest of the pane. It has its own look before it has grown over the edge of it. */
  open(k, rect, hue) {
    const { pane, now: s, veil, o } = this, t = Math.min(1, k / CLEAR), h = t * t * (3 - 2 * t);
    // the veil is cut out in the same way as the hole it fills: a box that is moved and stretched would be off by half a pixel, and that is a line
    veil.style.clipPath = rect ? `path("${boxPath({ ...rect, x: rect.x + SPILL, y: rect.y + SPILL })}")` : '';
    if (rect) { veil.style.opacity = pane.tint.style.opacity; this.edge.wash.style.opacity = (1 - (1 - o.veil) * h).toFixed(3); this.edge.draw(pane, rect, s, o.scale, k, hue); }
    if (!this.deep) return;
    const { lens, tint, light, halo, b: { w, h: H } } = pane;
    if (pane.bed) { if (this.spot) this.spot.there = h; } else lens?.hole(s.lens?.map, s.W, s.H, rect, h);
    cut(tint, rect, 0, 0, w, H); cut(light, rect, -halo, -halo, w + halo * 2, H + halo * 2); if (pane.cast) cut(pane.cast, rect, 0, 0, w, H, 400);
  }

  /**
   * A layer of the host with something printed on it. It is seen only through the drop, and it lies right under the
   * glass, so it bends in a way of its own, see print.js. `night`: the host is dark.
   */
  print(ink, night) {
    this.inks.forEach((e) => e.remove()); this.inks = [ink];
    if (this.room) {                                          // Safari, Firefox: twice, once for the middle of the drop and once for its rim
      this.sheets ||= [0, 1].map(() => make('lg-sheet')); this.desks ||= this.sheets.map((e) => new Room(e)); this.top.prepend(...this.sheets);
      this.inks.push(ink.cloneNode(true)); this.desks.forEach((d, i) => d.space.append(this.inks[i])); this.fit();
    } else { this.host.insertBefore(ink, this.top); if (this.placed) rehearse(this, ink, night); }
    const other = this.night !== night; this.night = night;
    for (const s of this.shapes.values()) { if (other) { s.print?.destroy(); s.print = null; } this.paper(s); }
    if (this.now) { this.wear(this.now); if (this.seen) this.draw(); }
  }
  /** Puts the print behind the lens for this shape. */
  wear({ W, H, R, print: p }) {
    const { sheets, inks } = this; if (!inks.length || !p) return;
    if (!sheets) { inks[0].style.filter = p.url; return; }
    // The middle reaches a little under the rim: two edges that only touch would let a thin line shine through
    const k = p.small, deep = p.rim / k, box = (by) => boxPath({ x: by * k, y: by * k, w: (W - by * 2) * k, h: (H - by * 2) * k, rx: Math.max(0, R - by) * k, ry: Math.max(0, R - by) * k });
    sheets[0].style.clipPath = `inset(${(deep - 1).toFixed(2)}px round ${Math.max(0, R - deep + 1).toFixed(2)}px)`;
    Object.assign(sheets[1].style, { right: 'auto', bottom: 'auto', width: W * k + 'px', height: H * k + 'px', borderRadius: 0, transformOrigin: '0 0', transform: `scale(${1 / k})`, clipPath: `path(evenodd,"${box(INSET * this.o.scale)}${box(deep)}")`, filter: p.url });
  }
  /** Shows what is printed, or hides it: then the labels themselves are back. */
  printed(on) {
    this.inks.forEach((e) => { e.style.display = on ? '' : 'none'; }); this.inked = on;
    if (!on && !this.seen) { this.wide = false; this.top.style.display = 'none'; }
  }
  /** The lens for what is printed. */
  paper(s) {
    if (s.print || !this.inks.length || this.way === 'none') return;
    s.print = new Print(s, this.o.scale * s.z, this.night, !!this.room);
  }

  fit() { this.room?.fit(this.host); this.desks?.forEach((d) => d.fit(this.host)); }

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
    const { flow } = this; if (o.sway > 0) flow.step(dt, m.v * m.wx, m.v * m.wy, Math.min(w.x, h.x), o.sway);
    const rest = m.still() && w.still() && h.still() && up.still(0.002) && ((this.rush < 0.02 && this.gleam < 0.01 && flow.still()) || !up.to);
    if (rest) { m.jump(m.x.to, m.y.to); for (const s of [w, h, up]) s.jump(s.to); this.rush = this.gleam = 0; flow.calm(); }
    this.busy = !rest;
    this.draw();
    if (rest && !up.still(0.002)) this.busy = true;           // while it was drawn it was told to lie down
    else if (rest) this.onrest?.();
    return this.busy;
  }

  /** What it gains on each side when it is up, px. */
  get gain() { return this.gainOf(this.h.to); }
  gainOf(h) { const y = h * this.o.grow; return { x: y * this.o.wide, y }; }
  /** Layers that get brighter together with the bar when it is held. */
  get washes() { return this.edge ? [this.edge.wash] : []; }

  /**
   * Makes the lens for a drop that is w x h when it is up, or takes it from the shelf.
   * Stretching is done by scaling, as water does it: the rim gets thinner where the drop is
   * flat. Items of different widths get a lens for every STEP px between them.
   */
  shape(w, h, radius) {
    const copy = this.way === 'copy', z = copy ? SPARE : 1;
    const W = Math.ceil((w * z) / 2) * 2, H = Math.ceil((h * z) / 2) * 2, R = Math.min(radius * z, W / 2, H / 2), key = W + 'x' + H + 'x' + R.toFixed(1);
    let s = this.shapes.get(key);
    if (!s) {
      const a = this.o, q = a.scale * z, o = { ...a, bezel: Math.min(a.bezel * q, W / 2, H / 2), depth: a.depth * q, gap: a.gap * q }, strip = { bezel: Math.min(o.bezel, STRIP * q) };
      const lens = this.way === 'none' || this.drawn ? null : new Lens(copy), k = a.fine || Math.min(2, dpr()); let pad = BLEED, shaped = false;
      if (lens) {
        // a copy with see-through parts cannot be split into colours and put together again
        const turn = o.rainbow && !(copy && !this.mirror) ? boxTurn(W, H, R, strip, k, BLEED, !copy) : null, sways = !copy && o.sway > 0, map = boxBend(W, H, R, { ...o, zoom: 1, least: sways ? reachOf(Math.min(W, H), o.sway) : 0 }, k, BLEED, !copy);
        pad += Math.ceil(map.out); shaped = map.shaped;        // how far outside its outline the lens looks
        lens.set(map, W, H, { turn, pad, blur: copy && this.glass.blur ? this.glass.blur * z : null, melt: Math.max(0.4, a.melt / dpr()), sways });
      }
      s = { W, H, R, o, lens, pad, band: bandOf(W, H, strip), pull: pullOf(o), shaped, light: boxLight(W / z, H / z, R / z, a, dpr(), true), z, key };
      this.shapes.set(key, s); this.paper(s);
      if (this.shapes.size > 40) { const [old] = this.shapes.keys(); if (old !== this.now?.key) { this.drown(this.shapes.get(old)); this.shapes.delete(old); } }
    }
    return s;
  }

  /** The lens for an item. `now` is the width the drop has while it comes from a wider or a narrower one. */
  lensFor(w, h, r, now = w) {
    const { x, y } = this.gainOf(h);
    return this.shape(this.step(w, now) + x * 2, h + y * 2, r + y);
  }
  step(w, now) { return Math.abs(now - w) < 1 ? w : Math.ceil(now / STEP) * STEP; }

  /** Makes the lenses a flight will need before it starts. */
  warm(sizes) {
    const list = sizes.map((s) => [s.w, s.h, s.r]), all = sizes.map((s) => s.w), least = Math.min(...all), most = this.widest = Math.max(...all);
    if (most - least > 1) for (let k = Math.ceil(least / STEP) * STEP; k < most + STEP - 1; k += STEP) list.push([sizes[0].w, sizes[0].h, sizes[0].r, k]);
    clearTimeout(this.later);
    const next = () => { const t = performance.now(); while (list.length && performance.now() - t < 6) this.lensFor(...list.shift()); if (list.length) this.later = setTimeout(next, 30); };
    this.later = setTimeout(next, 120);
  }

  use(s) {
    const g = this.glass, look = [g.blur, g.contrast, g.saturate, g.bright].join(' ');
    if (this.now === s && this.look === look) return;
    this.now = s; this.look = look;
    for (const e of [this.el, this.top]) Object.assign(e.style, { width: s.W + 'px', height: s.H + 'px', borderRadius: s.R + 'px' });
    this.wear(s);
    this.bent.style.inset = -s.pad + 'px'; this.view.classList.toggle('lg-shaped', !!(s.lens && s.shaped));
    setLight(this.light, s.light);
    if (s.z !== 1) {                                          // the light is not filtered, so it keeps its own size
      const { out } = s.light;
      Object.assign(this.light.style, { right: 'auto', bottom: 'auto', left: -out * s.z + 'px', top: -out * s.z + 'px', width: s.W / s.z + out * 2 + 'px', height: s.H / s.z + out * 2 + 'px', transformOrigin: '0 0', transform: `scale(${s.z})` });
    }
    if (this.o.glint) (this.glint ||= new Glint(this.top)).fit(s.W / s.z, s.H / s.z, s.R / s.z, this.o.scale, dpr());
    this.k = -1; this.hue = -1;
    if (this.drawn) return;
    if (this.room) { s.lens?.frost(g.blur * s.z); this.bent.style.filter = filterCss({ blur: 0, saturate: this.o.saturate }, s.lens?.url || ''); }
    else setBackdrop(this.bent, filterCss(g, s.lens?.url || ''));
  }

  /** How far the page has been taken along in it, in px of the lens: that is stretched by sx and sy. */
  swayed(sx, sy) { const [a, b, c, d] = this.flow.at; return [a / sx, b / sy, c / sx, d / sy]; }

  /** Puts everything where it belongs now, and tells where that is: cx and cy are its middle, sx and sy how far it is stretched, k is how far it is up. */
  put() {
    const { m, w, h, o } = this, up = Math.max(0, this.up.x), k = Math.min(1, up), g = this.gain;
    const { x: cx, y: cy, w: ww, h: hh } = m.box(w.x + g.x * 2 * up, h.x + g.y * 2 * up, o.scale);
    this.use(this.lensFor(w.to, h.to, this.radius ?? 1e3, w.x));
    const s = this.now, sx = ww / s.W, sy = hh / s.H;
    const put = (e, W, H) => { e.style.transform = `translate(${(cx - W / 2).toFixed(2)}px,${(cy - H / 2).toFixed(2)}px) scale(${(ww / W).toFixed(4)},${(hh / H).toFixed(4)})`; };
    put(this.el, s.W, s.H); put(this.top, s.W, s.H); put(this.rest, w.to, h.to);
    if (this.lying !== s.key + this.radius) { this.lying = s.key + this.radius; Object.assign(this.rest.style, { width: w.to + 'px', height: h.to + 'px', borderRadius: (this.radius ?? 1e3) + 'px' }); }
    return { s, up, k, cx, cy, sx, sy, box: { x: cx - ww / 2, y: cy - hh / 2, w: ww, h: hh, rx: s.R * sx, ry: s.R * sy } };
  }

  draw() {
    if (!this.placed) return;
    const { s, up, k, cx, cy, sx, sy, box } = this.put(), { m, o } = this, { w: ww, h: hh } = box;
    const seen = k > 0.004;
    const woke = seen && !this.seen;
    const pane = (this.mirror || this.deep) && this.pane, bed = pane?.bed;
    if (seen !== this.seen) {
      this.seen = seen; this.el.style.display = seen ? 'block' : 'none';
      if (this.veil) Object.assign(this.veil.style, { display: seen && pane ? 'block' : 'none' });
      if (!seen) { if (pane) this.open(0, null); this.light.style.opacity = 0; this.glint?.draw(0, 0); }
    }
    // Safari and Firefox: what is printed is seen through a window that goes along with the drop. The drop is flat before it
    // has come to rest, and the labels themselves are back only then. So long the window stays open.
    const open = seen || !!(this.desks && this.inked);
    if (open !== this.wide) { this.wide = open; this.top.style.display = open ? 'block' : 'none'; }
    const hue = o.rainbow * k * (1 + (o.rush - 1) * this.rush);
    if (bed) { this.spot = seen ? { ...this.glass, box, shape: s, k, sway: this.swayed(sx, sy), hue: hue * o.scale * s.z, there: 0 } : null; bed.soon(); }
    s.print?.draw(box, this.host, o.smear * k);
    this.rest.style.opacity = (1 - k).toFixed(3);
    if (seen) {
      this.light.style.opacity = k.toFixed(3);
      this.el.style.setProperty('--lg-up', k.toFixed(3));
      if (pane) this.open(k, box, hue * 2);
      if (Math.abs(k - this.k) > 0.004 || (k === 1 && this.k !== 1)) { this.k = k; s.lens?.strength(k); }
      s.lens?.sway(this.swayed(sx, sy));
      if (Math.abs(hue - this.hue) * o.scale > 0.04) { this.hue = hue; s.lens?.part(hue * o.scale * s.z); }
      this.glint?.draw(((m.x.x + m.y.x) * 0.4) / this.glint.rim + up * 0.12, o.glint * k * this.gleam);
      if (this.room && !this.drawn) {
        this.room.stay(cx, cy, sx, sy, s.pad + s.W / 2, s.pad + s.H / 2);
        if (woke) this.mirror?.sync();
        if (this.mirror) Object.assign(this.ghost.style, { left: cx - ww / 2 + 'px', top: cy - hh / 2 + 'px', width: ww + 'px', height: hh + 'px', borderRadius: `${s.R * sx}px/${s.R * sy}px`, opacity: 1 - k });
      }
    }
    if (open) this.desks?.forEach((d, i) => { const q = i ? s.print.small : 1; d.stay(cx, cy, sx / q, sy / q, (s.W / 2) * q, (s.H / 2) * q); });
    this.onframe?.(box, k, s.pad);
  }

  /** Safari and Firefox: a copy of the page under the drop, so it has something to bend. `own`: the source it was given, if any. */
  reflect(source, look, own) {
    this.fit(); if (this.bent) this.bent.style.display = source || !this.inks.length ? '' : 'none';      // on a bar with no picture behind it there is nothing to bend but the print
    if (!this.space || ((this.mirror?.source || null) === source && (!source || this.mirror.look === (look || '')))) return;
    this.mirror?.destroy(); this.mirror = source ? new Mirror(source, this.space, look, () => sourceOf(this.host, own), ROOM / 2) : null;
    this.ghost.style.display = source ? '' : 'none';
    this.forget(); this.draw(); this.mirror?.sync();
  }

  drown(s) { s.lens?.destroy(); s.print?.destroy(); }
  forget() { this.shapes.forEach((s) => this.drown(s)); this.shapes.clear(); this.now = null; }
  set(o) { Object.assign(this.o, o); this.forget(); this.draw(); }
  destroy() { stop(this); clearTimeout(this.later); this.forget(); this.mirror?.destroy(); for (const e of [this.el, this.top, this.rest, ...this.inks, this.veil]) e?.remove(); }
}

/** SVG path of a rounded box with elliptical corners. */
export function boxPath({ x, y, w, h, rx, ry }) {
  const n = (v) => v.toFixed(2), a = `a${n(rx)} ${n(ry)} 0 0 1 `;
  return `M${n(x + rx)} ${n(y)}h${n(w - 2 * rx)}${a}${n(rx)} ${n(ry)}v${n(h - 2 * ry)}${a}${n(-rx)} ${n(ry)}h${n(2 * rx - w)}${a}${n(-rx)} ${n(-ry)}v${n(2 * ry - h)}${a}${n(rx)} ${n(-ry)}z`;
}

/** Cuts the drop's outline out of an element that lies at (x, y) in the host, and is seen so far around its own box. */
export function cut(el, rect, x = 0, y = 0, w = 0, h = 0, far = 99) {
  el.style.clipPath = rect ? `path(evenodd,"M${-far}${-far}h${(w + far * 2).toFixed(0)}v${(h + far * 2).toFixed(0)}h${(-w - far * 2).toFixed(0)}z${boxPath({ ...rect, x: rect.x - x, y: rect.y - y })}")` : '';
}
