// The other kind of drop: a loupe. It is one piece of glass over everything that lies under it, the page and the bar with its
// edge. In a ring along its rim all that is drawn out, the labels too, what lies beside it is seen once more, and the colours
// part. Further in only the page still gives a little, less and less, and the labels lie on it as still as if there were no glass.
//
// That it looks at everything at once, how large it gets, and into how many colours it takes the light apart are taken from
// the bottom tabs of AndroidLiquidGlass by Kyant (https://github.com/Kyant0/AndroidLiquidGlass, Copyright 2025 Kyant, Apache
// License 2.0). It is written anew for browsers: as an SVG filter for Chromium, as a shader for Safari and Firefox. See NOTICE.
import { bendTable } from './optics.js';
import { boxLight, boxLoupe } from './paint.js';
import { Drop, BLEED, boxPath, cut, dpr, dropDefaults, rehearse } from './drop.js';
import { node, nextId, pictures, shelf } from './lens.js';
import { Eyepiece, READINGS, eyesAhead } from './eyepiece.js';
import { stampOf } from './stamp.js';
import { SPILL } from './print.js';
import { rgba, setBackdrop, setLight } from './base.js';

/** Lengths in px, for an item that is ITEM px high. With another one the lens grows, as a thicker piece of glass would. */
export const ITEM = 56;
export const loupeDefaults = {
  ...dropDefaults,
  bezel: 26, depth: 4.4, gap: 0, profile: 'ring',
  grow: 0.196, wide: 1.1,
};
const BAND = 0.46;         // in so much of its bezel the colours part
const RING = 0.38;         // and so far in it bends the labels as well

/** Chromium: the lens as a filter, for a drop of W x H. */
class Eye {
  /** maps: see boxLoupe. melt: a last blur that hides the single pixels. */
  constructor({ W, H }, maps, melt) {
    const id = nextId(), kids = document.createDocumentFragment(), all = { x: 0, y: 0, width: W + BLEED * 2, height: H + BLEED * 2 };
    const set = (tag, a) => node(tag, a, kids), matrix = (from, values, result) => set('feColorMatrix', { in: from, values, result }), alpha = (blue) => `0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 ${blue}`;
    const mix = (a, operator, b, result) => set('feComposite', { in: a, in2: b, operator, result, ...(operator === 'arithmetic' && { k1: 0, k2: 1, k3: 1, k4: 0 }) });
    const push = (from, by, result) => set('feDisplacementMap', { in: from, in2: by, xChannelSelector: 'R', yChannelSelector: 'G', result });
    this.url = `url(#${id})`; this.scale = maps.bend.scale;
    this.el = node('filter', { id, ...all, filterUnits: 'userSpaceOnUse', primitiveUnits: 'userSpaceOnUse', 'color-interpolation-filters': 'sRGB' }, shelf());
    for (const name of ['bend', 'turn']) for (const [, , el] of pictures(maps[name], name, kids)) for (const n in all) el.setAttribute(n, all[n]);
    this.bent = push('SourceGraphic', 'bend', 'bent'); this.taps = [];
    READINGS.forEach(([at, ...rgb], i) => {
      if (at) this.taps.push([at, push('bent', 'turn', 'b' + i)]);
      matrix(at ? 'b' + i : 'bent', rgb.map((v, c) => [0, 1, 2, 3, 4].map((n) => (n === c ? +v.toFixed(4) : 0)).join(' ')).join(' ') + ' 0 0 0 1 0', 'c' + i);
      if (i) mix(i > 1 ? 's' + (i - 1) : 'c0', 'arithmetic', 'c' + i, 's' + i);
    });
    mix('s' + (READINGS.length - 1), 'in', 'bend', 'soft');
    for (const by of [`${melt} 0`, `0 ${melt}`]) set('feGaussianBlur', { in: 'soft', stdDeviation: by, result: 'soft' });
    // In the middle nothing is bent, so there everything stays as it is, and sharp. The blue of the map tells where that is.
    matrix('bend', alpha('1 0 0'), 'rim'); mix('soft', 'in', 'rim', 'outer');
    matrix('bend', alpha('-1 1 0'), 'mid'); mix('SourceGraphic', 'in', 'mid', 'inner');
    mix('outer', 'arithmetic', 'inner', 'all');
    this.el.replaceChildren(kids);
  }
  strength(k) { this.bent.setAttribute('scale', (this.scale * k).toFixed(2)); }
  /** How far the colours part along the rim, px to each side: red one way, blue the other. */
  part(px) { for (const [at, el] of this.taps) el.setAttribute('scale', (-2 * px * at).toFixed(2)); }
  destroy() { this.el.remove(); }
}

/** A drop that has the place `box` and the shape s, without the outermost px of its glass, as a path on the print. */
const within = ({ x, y, w, h }, s, px) => { const kx = w / s.W, ky = h / s.H, r = Math.max(0, s.R - px); return boxPath({ x: x + SPILL + px * kx, y: y + SPILL + px * ky, w: w - px * kx * 2, h: h - px * ky * 2, rx: r * kx, ry: r * ky }); };
const over = ([r, g, b, a], k = 1) => { const q = a * k; return [(r / 255) * q, (g / 255) * q, (b / 255) * q, q]; };
let stamps = 0;

export class Loupe extends Drop {
  static defaults = loupeDefaults;
  static pills = ['rgba(255,255,255,.42)', 'rgba(0,0,0,.28)'];
  /** The bar it goes with: clear, so that there is something to look at. It stays as it is when it is held, so that one sees what the loupe does. */
  static bar = {
    bezel: 16, depth: 16, gap: 0, profile: 'bowl', blur: 0.4, glow: 0, shine: 0.5, thin: 0.2, calm: 0.2,
    // Anything may lie under it there, words as well. So it is as frosted as the bar this one is taken from
    plain: { blur: 8, thin: 0.4, pills: ['rgba(0,0,0,.1)', 'rgba(255,255,255,.12)'] },
  };
  constructor(...a) { super(...a); if (this.way === 'copy') { this.bent.style.display = 'none'; this.piece = new Eyepiece(this); } }
  get drawn() { return this.way !== 'live'; }
  get deep() { return true; }
  lie(pane) { this.pane = pane; pane.drop = this; pane.paint(); this.arrange(); }
  arrange() { if (this.pane?.bed) this.piece?.rest(); else if (this.piece) eyesAhead(); this.spot = null; this.forget(); this.draw(); }

  /** items: what is printed, see tabs.js. A shader wants that as a picture, and until it has one the print lies over the loupe as it is. */
  print(ink, night, items) {
    this.inks.forEach((e) => e.remove()); this.inks = [ink]; this.night = night;
    if (this.piece) { this.top.before(ink); this.stampIt(items); } else {
      // Chromium: once under the glass, for the ring, and once on top of it. They are cut so that each shows what the other does not
      if (this.way === 'live') { this.inks.push(ink.cloneNode(true)); this.top.before(this.inks[1]); }
      this.el.before(ink); if (this.placed) rehearse(this, ink, night);
    }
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
      const a = this.o, o = { ...a, bezel: Math.min(a.bezel * z, W / 2, H / 2), depth: a.depth * z, gap: a.gap * z, rainbow: a.rainbow * z }, band = o.bezel * BAND, ring = o.bezel * RING;
      // Chromium hands the maps to the graphics card in every frame. Half as fine as the screen looks the same and takes a quarter of that
      const k = a.fine || Math.max(0.75, Math.min(2, dpr()) / 2);
      s = { W, H, R, o, z: 1, key, pad: BLEED, band, ring, out: -bendTable(o).at(ring), lens: this.way === 'live' ? new Eye({ W, H }, boxLoupe(W, H, R, o, band, k, BLEED), Math.max(0.4, a.melt / dpr())) : null, light: boxLight(W, H, R, a, dpr(), true) };
      this.shapes.set(key, s);
      if (this.shapes.size > 40) { const [old] = this.shapes.keys(); if (old !== this.now?.key) { this.drown(this.shapes.get(old)); this.shapes.delete(old); } }
    }
    return s;
  }
  lensFor(w, h, r, now = w) { const { x, y } = this.gainOf(h); return this.shape(this.step(w, now) + x * 2, h + y * 2, r + y, h / ITEM); }

  use(s) {
    if (this.now === s) return;
    this.now = s; this.k = this.hue = -1;
    for (const e of [this.el, this.top]) Object.assign(e.style, { width: s.W + 'px', height: s.H + 'px', borderRadius: s.R + 'px' });
    setLight(this.light, s.light);
    if (s.lens) { this.bent.style.inset = -BLEED + 'px'; this.view.classList.add('lg-shaped'); setBackdrop(this.bent, s.lens.url); }
  }

  draw() {
    if (!this.placed) return;
    const { box, k, s } = this.put(), { piece, inks } = this, up = k > 0.004, hue = s.o.rainbow * k * (1 + (this.o.rush - 1) * this.rush);
    // A shader draws it as long as the labels are printed, even while it lies flat. The labels themselves are back only after that
    const drawn = !!piece && (up || !!this.inked) && (this.pane?.bed ? this.pane.bed.sees : piece.ready), seen = up || drawn;
    if (seen !== this.seen || drawn !== this.lit) {
      if (seen && !this.seen) this.paints = null;
      this.seen = seen; this.lit = drawn; for (const e of [this.el, this.top]) e.style.display = seen ? 'block' : 'none';
      if (!drawn) { this.spot = null; piece?.hide(); this.open(null); }
    }
    this.rest.style.opacity = drawn ? 0 : (1 - k).toFixed(3);
    if (seen) {
      this.top.style.opacity = k.toFixed(3); this.el.style.setProperty('--lg-up', k.toFixed(3));
      if (s.lens && (Math.abs(k - this.k) > 0.004 || (k === 1 && this.k !== 1))) { this.k = k; s.lens.strength(k); }
      if (s.lens && Math.abs(hue - this.hue) > 0.04) { this.hue = hue; s.lens.part(hue); }
    }
    if (drawn) {
      this.open(box);
      const g = { box, shape: s, k, hue, blur: 0, saturate: 1, bright: 1, there: 1, sight: this.sight(box, k) };
      if (this.pane?.bed) this.spot = g; else { this.spot = null; piece.draw({ x: box.x + box.w / 2, y: box.y + box.h / 2, sx: box.w / s.W, sy: box.h / s.H, w: s.W, h: s.H, r: s.R, k, pull: 0, hue, band: s.band, seen: 1, o: s.o, sight: g.sight }); }
    }
    this.pane?.bed?.soon();
    const [ink, still] = inks, plain = !!this.inked && !(drawn && this.stamp); if (ink && piece) ink.style.display = plain ? '' : 'none';
    if (ink && plain) {
      // The innermost of the ring looks as far out as `out`: what is printed further in than that lies only on top. The two overlap
      // a little, and a hair of the lower one sticks out of the drop: the ring should not see the soft edge of a cut
      const all = within(box, s, still ? -0.4 / dpr() : 0); ink.style.clipPath = still ? `path(evenodd,"${all}${within(box, s, s.ring - s.out * k + 1)}")` : `path("${all}")`;
      if (still) still.style.clipPath = `path("${within(box, s, s.ring)}")`;
    }
    this.onframe?.(box, k, s.pad);
  }

  /** What a shader has to know, see eyepiece.js. In px of the bar. */
  sight(box, k) {
    const { pane, o, stamp, now } = this, p = pane?.o, b = pane?.b, n = pane?.now;
    const c = this.paints ||= { tint: pane ? rgba(getComputedStyle(pane.tint).backgroundColor) : [0, 0, 0, 0], more: pane ? parseFloat(pane.tint.style.getPropertyValue('--lg-more')) || 0 : 0, pill: rgba(getComputedStyle(this.rest).backgroundColor) };
    const { w, h, r } = b || { w: 1, h: 1, r: 0 }, there = pane && pane.tint.style.opacity !== '' ? +pane.tint.style.opacity : 1, hold = c.more * (this.held || 0) * there, tint = over(c.tint, there).map((v) => hold + v * (1 - hold)), pill = over(c.pill, 1 - k);
    const reach = (now.o.depth + now.o.rainbow * o.rush) * k, big = 1 + (o.zoom - 1) * k, cx = box.x + box.w / 2, cy = box.y + box.h / 2;
    const tabs = stamp ? stamp.tabs.filter((t) => Math.abs(t.x - cx) < (box.w + t.w * big) / 2 + reach && Math.abs(t.y - cy) < (box.h + t.h * big) / 2 + reach).sort((m, q) => Math.hypot(m.x - cx, m.y - cy) - Math.hypot(q.x - cx, q.y - cy)) : [];
    const light = p ? { ...p, shine: p.shine * there, glow: p.glow * there, shade: p.shade * there } : { shine: 0, glow: 0, rim: 1, shade: 0, back: 0, side: 0, light: 0 };
    return {
      bar: b ? { x: w / 2, y: h / 2, sx: 1, sy: 1, w, h, r, k: n?.k ?? 0, pull: 1 - 1 / p.zoom, hue: 0, band: 1, o: { ...p, bezel: Math.min(p.bezel, w / 2, h / 2) } } : { x: -1e5, y: -1e5, sx: 1, sy: 1, w, h, r, k: 0, pull: 0, hue: 0, band: 1, o: now.o },
      blur: n?.blur ?? 0, contrast: n?.contrast ?? 1, saturate: n?.saturate ?? 1, bright: n?.bright ?? 1, tint, pill, light, big, fine: p?.scale || 1, ring: now.ring, tabs,
      ink: stamp || { x: 0, y: 0, w: 1, h: 1, canvas: null }, key: [big, ...tint, ...pill, light.shine, light.glow].map((v) => v.toFixed(3)).join() + (stamp?.id || 0),
    };
  }

  /** Chromium lets it look at the bar itself. A shader draws the bar once more, as it is seen in the loupe, so there the bar opens. */
  open(rect) {
    const { pane } = this; if (!this.piece || !pane?.b) return;
    const { tint, light, halo, b: { w, h } } = pane;
    cut(tint, rect, 0, 0, w, h); cut(light, rect, -halo, -halo, w + halo * 2, h + halo * 2); if (pane.cast) cut(pane.cast, rect, 0, 0, w, h, 400);
  }
  destroy() { this.asked = null; this.piece?.rest(); super.destroy(); }
}
