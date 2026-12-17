// The other kind of drop: a loupe. It is one thick lens over everything that lies under it, the page, the bar with its edge
// and the labels, and it bends all of that alike: at its rim a label flows into the glass, and the colours part there.
//
// How it bends, how the colours part, what it sees of the bar and how large it gets are taken from the bottom tabs of
// AndroidLiquidGlass by Kyant (https://github.com/Kyant0/AndroidLiquidGlass, Copyright 2025 Kyant, Apache License 2.0).
// It is written anew for browsers: as an SVG filter for Chromium, as a shader for Safari and Firefox. See NOTICE.
import { boxLight, boxLoupe } from './paint.js';
import { Drop, BLEED, boxPath, cut, dpr, dropDefaults, rehearse } from './drop.js';
import { Lens, Swim, node, nextId, pictures, shelf } from './lens.js';
import { reachOf } from './sway.js';
import { Eyepiece, READINGS, eyesAhead } from './eyepiece.js';
import { stampOf } from './stamp.js';
import { SPILL } from './print.js';
import { make, rgba, setBackdrop, setLight } from './base.js';

/** Lengths in px, for an item that is ITEM px high. With another one the lens grows, as a thicker piece of glass would. */
export const ITEM = 56;
export const loupeDefaults = {
  ...dropDefaults,
  bezel: 13.9, depth: 19.5, gap: 0, profile: 'dome',
  rainbow: 1,        // how far the colours part, 1 is as far as in nature's own prisms: more than half of the bend
  zoom: 1.2, grow: 0.196, wide: 1.1,
};

/** Chromium: the lens as a filter, for a drop of W x H with round corners R. */
class Eye {
  constructor({ W, H, R }, o, k, melt) {
    const maps = boxLoupe(W, H, R, o, READINGS.map(([t]) => t * o.rainbow), k, BLEED), id = nextId(), kids = document.createDocumentFragment();
    const set = (tag, a) => node(tag, a, kids), matrix = (from, values, result) => set('feColorMatrix', { in: from, values, result }), alpha = (blue) => `0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 ${blue}`;
    const mix = (a, operator, b, result) => set('feComposite', { in: a, in2: b, operator, result, ...(operator === 'arithmetic' && { k1: 0, k2: 1, k3: 1, k4: 0 }) });
    this.url = `url(#${id})`; this.map = maps[3]; this.scale = maps[3].scale; this.melt = melt;
    this.el = node('filter', { id, x: 0, y: 0, width: W + BLEED * 2, height: H + BLEED * 2, filterUnits: 'userSpaceOnUse', primitiveUnits: 'userSpaceOnUse', 'color-interpolation-filters': 'sRGB' }, shelf());
    // What lies under it sways, and the lens bends what comes of that. It is moved once, and not in every one of the readings
    const far = 2 * Math.max(1, reachOf(Math.min(W, H), o.sway)); this.swim = new Swim(kids, far); this.swim.lay(W + BLEED * 2, H + BLEED * 2, BLEED, BLEED, W, H);
    set('feDisplacementMap', { in: 'SourceGraphic', in2: 'far', xChannelSelector: 'R', yChannelSelector: 'G', scale: far, result: 'page' });
    this.bends = READINGS.map(([, ...rgb], i) => {
      for (const [, , el] of pictures(maps[i], 'm' + i, kids)) for (const [n, v] of [['x', 0], ['y', 0], ['width', W + BLEED * 2], ['height', H + BLEED * 2]]) el.setAttribute(n, v);
      const el = set('feDisplacementMap', { in: 'page', in2: 'm' + i, xChannelSelector: 'R', yChannelSelector: 'G', result: 'b' + i });
      matrix('b' + i, rgb.map((v, c) => [0, 1, 2, 3, 4].map((n) => (n === c ? +v.toFixed(4) : 0)).join(' ')).join(' ') + ' 0 0 0 1 0', 'c' + i);
      if (i) mix(i > 1 ? 's' + (i - 1) : 'c0', 'arithmetic', 'c' + i, 's' + i);
      return el;
    });
    mix('s' + (READINGS.length - 1), 'in', 'm3', 'soft');
    for (const by of [`${melt} 0`, `0 ${melt}`]) set('feGaussianBlur', { in: 'soft', stdDeviation: by, result: 'soft' });
    // In the middle nothing is bent, so there everything stays as it is, and sharp. The blue of a map tells where that is.
    matrix('m3', alpha('1 0 0'), 'rim'); mix('soft', 'in', 'rim', 'outer');
    // Only while it sways it is smoothed: things are moved by whole px, and a slanting edge would get steps.
    this.soft = [0, 1].map(() => set('feGaussianBlur', { in: 'page', stdDeviation: 0, result: 'page' }));
    matrix('m3', alpha('-1 1 0'), 'mid'); mix('page', 'in', 'mid', 'inner');
    mix('outer', 'arithmetic', 'inner', 'all');
    this.el.replaceChildren(kids);
  }
  strength(k) { for (const e of this.bends) e.setAttribute('scale', (this.scale * k).toFixed(2)); }
  sway(at) {
    this.swim.put(at); const s = (this.melt * Math.min(1, Math.max(...at.map(Math.abs)) / 1.5)).toFixed(2); if (s === this.s) return;
    this.s = s; this.soft.forEach((e, i) => e.setAttribute('stdDeviation', i ? `0 ${s}` : `${s} 0`));
  }
  destroy() { this.el.remove(); }
}

/**
 * Chromium: what the loupe sees of its bar. That is the same glass once more, only there where the loupe is, and while the
 * loupe lifts it gets a little narrower than the bar: otherwise the edge of the bar would hide behind the rim, where
 * nothing is seen. The bar itself has a hole there.
 */
class Well {
  constructor(before) { this.el = make('lg-well'); before.before(this.el); this.view = make('lg-view', this.el); this.tint = make('lg-tint', this.el); this.light = make('lg-light', this.el); this.lens = new Lens(); }
  /** Takes its look from the pane: the same lens, the same colour, the same light. `more`: so many px it moves the page at most, to show it larger. */
  fit(pane, more) {
    const { lens, tint, light, o } = pane, key = lens?.map; if ((this.key !== key || this.more !== more) && key) { this.key = key; this.more = more; pane.grind(this.lens, more); }
    this.el.style.borderRadius = pane.b.r + 'px';
    if (this.look !== pane.view.style.backdropFilter) { this.look = pane.view.style.backdropFilter; setBackdrop(this.view, this.look.replace(/url\([^)]*\)/, this.lens.url)); }
    for (const [a, b] of [[this.tint, tint], [this.light, light]]) { const css = b.style.cssText.replace(/(^|; *)(clip-path|-webkit-clip-path): [^;]*;/g, '$1'); if (a.css !== css) { a.css = css; a.style.cssText = css; } }
    return o;
  }
  /** rect: where the loupe is in the bar. x and y: how much narrower it is now on every side, px. z: how much larger the page is seen there, and `more` how far it is moved for that at most. */
  draw(pane, s, rect, x, y, z, more) {
    this.el.style.display = rect ? 'block' : 'none'; if (!rect) { this.lens.hole(null, 0, 0, null); return; }
    this.fit(pane, more); const { b, halo } = pane, w = b.w - x * 2, h = b.h - y * 2, path = (by) => `path("${boxPath({ ...rect, x: rect.x - x + by, y: rect.y - y + by })}")`;
    this.el.style.inset = `${y}px ${x}px`; this.lens.stretch(w, h);
    const at = { ...rect, x: rect.x - x, y: rect.y - y }; this.lens.hole(s.lens?.map, s.W, s.H, at, 1, true); this.lens.swell(at, z);
    this.tint.style.clipPath = path(0); this.light.style.clipPath = path(halo);
  }
  destroy() { this.lens.destroy(); this.el.remove(); }
}

const over = ([r, g, b, a], k = 1) => { const q = a * k; return [(r / 255) * q, (g / 255) * q, (b / 255) * q, q]; };
let stamps = 0;

export class Loupe extends Drop {
  static defaults = loupeDefaults;
  static pills = ['rgba(255,255,255,.42)', 'rgba(0,0,0,.28)'];
  /** The bar it goes with: clear, so that there is something to look at. It stays as it is when it is held, so that one sees what the loupe does. */
  static bar = {
    bezel: 24, depth: 24, gap: 0, profile: 'dome', blur: 0.4, glow: 0, shine: 0.5, thin: 0.2, calm: 0.2,
    // Anything may lie under it there, words as well. So it is as frosted as the bar this one is taken from
    plain: { blur: 8, thin: 0.4, pills: ['rgba(0,0,0,.1)', 'rgba(255,255,255,.12)'] },
  };
  constructor(...a) { super(...a); if (this.way === 'copy') { this.bent.style.display = 'none'; this.piece = new Eyepiece(this); } }
  get drawn() { return this.way !== 'live'; }
  get deep() { return true; }
  lie(pane) { this.pane = pane; pane.drop = this; pane.paint(); if (this.way === 'live') this.well = new Well(this.el); this.arrange(); }
  arrange() { if (this.pane?.bed) this.piece?.rest(); else if (this.piece) eyesAhead(); this.spot = null; this.forget(); this.draw(); }
  /** Layers that get brighter together with the bar when it is held. */
  get washes() { return this.well ? [this.well.tint] : []; }

  /** items: what is printed, see tabs.js. A shader wants that as a picture, and until it has one the print lies over the loupe as it is. */
  print(ink, night, items) {
    this.inks.forEach((e) => e.remove()); this.inks = [ink]; this.night = night;
    if (this.piece) { this.top.before(ink); this.stampIt(items); } else { this.el.before(ink); if (this.placed) rehearse(this, ink, night); }
    if (this.now && this.seen) this.draw();
  }
  async stampIt(items) {
    const { host, o } = this, ask = this.asked = {}, room = Math.ceil(8 * o.scale), colour = getComputedStyle(host).getPropertyValue('--lg-accent').trim(); this.stamp = null; if (!items) return;
    const it = await stampOf(host, items, colour, Math.min(4, Math.max(2, dpr() * o.zoom)), room); if (this.asked !== ask || !it) return;
    // every label has all the room up to its neighbours
    const W = host.clientWidth, H = host.clientHeight, a = this.axis, half = (t, p, s, all) => {
      const before = items.filter((n) => n !== t && n[p] + n[s] <= t[p] + 1).map((n) => n[p] + n[s]), after = items.filter((n) => n !== t && n[p] >= t[p] + t[s] - 1).map((n) => n[p]);
      return 2 * Math.min(before.length ? t[p] - Math.max(...before) : 1e4, after.length ? Math.min(...after) - t[p] - t[s] : 1e4, a === p ? room : Math.min(t[p], all - t[p] - t[s]) + room) / 2 + t[s];
    };
    this.stamp = { ...it, id: ++stamps, tabs: items.map((t) => ({ x: t.x + t.w / 2, y: t.y + t.h / 2, w: half(t, 'x', 'w', W), h: half(t, 'y', 'h', H) })) };
    this.pane?.bed?.soon(); if (this.seen) this.draw();
  }
  printed(on) { this.inked = on; if (this.piece) return this.draw(); this.inks.forEach((e) => { e.style.display = on ? '' : 'none'; }); }
  fit() {}
  reflect() {}

  shape(w, h, radius, z = 1) {
    const W = Math.ceil(w / 2) * 2, H = Math.ceil(h / 2) * 2, R = Math.min(radius, W / 2, H / 2), key = W + 'x' + H + 'x' + R.toFixed(1);
    let s = this.shapes.get(key);
    if (!s) {
      const a = this.o, o = { ...a, bezel: Math.min(a.bezel * z, W / 2, H / 2), depth: a.depth * z, gap: a.gap * z };
      // Chromium hands all seven maps to the graphics card in every frame. Half as fine as the screen looks the same and takes a quarter of that
      const k = a.fine || Math.max(0.75, Math.min(2, dpr()) / 2);
      s = { W, H, R, o, z: 1, key, pad: BLEED, band: 1, lens: this.way === 'live' ? new Eye({ W, H, R }, o, k, Math.max(0.4, a.melt / dpr())) : null, light: boxLight(W, H, R, a, dpr(), true) };
      this.shapes.set(key, s);
      if (this.shapes.size > 40) { const [old] = this.shapes.keys(); if (old !== this.now?.key) { this.drown(this.shapes.get(old)); this.shapes.delete(old); } }
    }
    return s;
  }
  lensFor(w, h, r, now = w) { const { x, y } = this.gainOf(h); return this.shape(this.step(w, now) + x * 2, h + y * 2, r + y, h / ITEM); }

  use(s) {
    if (this.now === s) return;
    this.now = s; this.k = -1;
    for (const e of [this.el, this.top]) Object.assign(e.style, { width: s.W + 'px', height: s.H + 'px', borderRadius: s.R + 'px' });
    setLight(this.light, s.light);
    if (s.lens) { this.bent.style.inset = -BLEED + 'px'; this.view.classList.add('lg-shaped'); setBackdrop(this.bent, s.lens.url); }
  }

  draw() {
    if (!this.placed) return;
    const { box, k, s, sx, sy } = this.put(), { piece, inks } = this, up = k > 0.004, sway = this.swayed(sx, sy);
    // A shader draws it as long as the labels are printed, even while it lies flat. The labels themselves are back only after that
    const drawn = !!piece && (up || !!this.inked) && (this.pane?.bed ? this.pane.bed.sees : piece.ready), seen = up || drawn;
    if (seen !== this.seen || drawn !== this.lit) {
      if (seen && !this.seen) this.paints = null;
      this.seen = seen; this.lit = drawn; for (const e of [this.el, this.top]) e.style.display = seen ? 'block' : 'none';
      if (!drawn) { this.spot = null; piece?.hide(); if (piece) this.open(null, 0); } else if (!seen) this.open(null, 0);
    }
    this.rest.style.opacity = drawn ? 0 : (1 - k).toFixed(3);
    if (seen) {
      this.top.style.opacity = k.toFixed(3); this.el.style.setProperty('--lg-up', k.toFixed(3));
      if (s.lens && (Math.abs(k - this.k) > 0.004 || (k === 1 && this.k !== 1))) { this.k = k; s.lens.strength(k); }
      s.lens?.sway(sway.map((v) => v * k));
      if (!piece || drawn) this.open(box, k);
    } else if (!piece) this.open(null, 0);
    if (drawn) {
      const g = { box, shape: s, k, sway, hue: 0, blur: 0, saturate: 1, bright: 1, there: 1, sight: this.sight(box, k) };
      if (this.pane?.bed) this.spot = g; else { this.spot = null; piece.draw({ x: box.x + box.w / 2, y: box.y + box.h / 2, sx: box.w / s.W, sy: box.h / s.H, w: s.W, h: s.H, r: s.R, k, sway, pull: 0, hue: 0, band: 1, seen: 1, o: s.o, sight: g.sight }); }
    }
    this.pane?.bed?.soon();
    const [ink] = inks, plain = !!this.inked && !(drawn && this.stamp); if (ink) { if (piece) ink.style.display = plain ? '' : 'none'; if (plain) ink.style.clipPath = `path("${boxPath({ ...box, x: box.x + SPILL, y: box.y + SPILL })}")`; }
    this.onframe?.(box, k, s.pad);
  }

  /** How much narrower its bar is, seen through the loupe. */
  inner(k) { const a = this.axis, { x = 0, y = 0 } = this.inset || {}; return { x: a === 'x' ? 0 : Math.max(0, x) * k, y: a === 'y' ? 0 : Math.max(0, y) * k }; }

  /** What a shader has to know, see eyepiece.js. In px of the bar. */
  sight(box, k) {
    const { pane, o, stamp, now } = this, { x, y } = this.inner(k), p = pane?.o, b = pane?.b, n = pane?.now;
    const c = this.paints ||= { tint: pane ? rgba(getComputedStyle(pane.tint).backgroundColor) : [0, 0, 0, 0], more: pane ? parseFloat(pane.tint.style.getPropertyValue('--lg-more')) || 0 : 0, pill: rgba(getComputedStyle(this.rest).backgroundColor) };
    const w = b ? b.w - x * 2 : 1, h = b ? b.h - y * 2 : 1, there = pane && pane.tint.style.opacity !== '' ? +pane.tint.style.opacity : 1, hold = c.more * (this.held || 0) * there, tint = over(c.tint, there).map((v) => hold + v * (1 - hold)), pill = over(c.pill, 1 - k);
    const reach = (now.o.depth * (1 + o.rainbow) + reachOf(Math.min(now.W, now.H), o.sway)) * k, big = 1 + (o.zoom - 1) * k, cx = box.x + box.w / 2, cy = box.y + box.h / 2;
    const tabs = stamp ? stamp.tabs.filter((t) => Math.abs(t.x - cx) < (box.w + t.w * big) / 2 + reach && Math.abs(t.y - cy) < (box.h + t.h * big) / 2 + reach).sort((m, q) => Math.hypot(m.x - cx, m.y - cy) - Math.hypot(q.x - cx, q.y - cy)) : [];
    const light = p ? { ...p, shine: p.shine * there, glow: p.glow * there, shade: p.shade * there } : { shine: 0, glow: 0, rim: 1, shade: 0, back: 0, side: 0, light: 0 };
    return {
      bar: b ? { x: b.w / 2, y: b.h / 2, sx: 1, sy: 1, w, h, r: Math.min(b.r, w / 2, h / 2), k: n?.k ?? 0, pull: 1 - 1 / p.zoom, hue: 0, band: 1, o: { ...p, bezel: Math.min(p.bezel, w / 2, h / 2) } } : { x: -1e5, y: -1e5, sx: 1, sy: 1, w, h, r: 0, k: 0, pull: 0, hue: 0, band: 1, o: now.o },
      blur: n?.blur ?? 0, contrast: n?.contrast ?? 1, saturate: n?.saturate ?? 1, bright: n?.bright ?? 1, tint, pill, light, big, hue: o.rainbow, fine: p?.scale || 1, tabs,
      ink: stamp || { x: 0, y: 0, w: 1, h: 1, canvas: null }, key: [big, ...tint, ...pill, light.shine, light.glow].map((v) => v.toFixed(3)).join() + (stamp?.id || 0),
    };
  }

  /** The bar opens, and in the hole it is seen through the loupe. */
  open(rect, k) {
    const { pane, now: s } = this; if (!pane?.b) return;
    const { lens, tint, light, halo, b: { w, h } } = pane, { x, y } = this.inner(k);
    if (this.way === 'live') lens?.hole(s.lens?.map, s.W, s.H, rect, 1);
    cut(tint, rect, 0, 0, w, h); cut(light, rect, -halo, -halo, w + halo * 2, h + halo * 2); if (pane.cast) cut(pane.cast, rect, 0, 0, w, h, 400);
    // What it sees of the page grows together with the labels, so one lens lies over both of them
    const { zoom } = this.o; this.well?.draw(pane, s, rect, x, y, 1 + (zoom - 1) * k, Math.ceil(((1 - 1 / zoom) * (Math.max(this.widest || 0, this.w.to) + this.gain.x * 2) * 1.15) / 2));
  }
  destroy() { this.asked = null; this.piece?.rest(); this.well?.destroy(); super.destroy(); }
}
