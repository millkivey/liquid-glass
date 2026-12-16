// What is printed on a bar, its labels, its icons and a badge, lies right under the drop, and the page is far below it.
// So the print gets a lens of its own. In the middle of the drop a label keeps its shape. Where the rim comes over it,
// it is drawn out towards the rim and folds back there, and its colours part.
import { boxBend, spanOf } from './paint.js';
import { node, nextId, pictures, shelf } from './lens.js';
import { config } from './base.js';

/** The print has this much room around the bar, px, because the drop is larger than the bar. The same as in style.js. */
export const SPILL = 60;

const glass = (scale, most) => ({ bezel: Math.min(10.5 * scale, most), depth: 4 * scale, gap: 23.5 * scale, ior: 1.5, profile: 'round', most: 13 * scale, near: true });
export const INSET = 0.3;                 // the print ends this much inside the rim: the very last of the glass would look right across the bar
const PART = 0.2, ALONG = 1.4;     // how much more red and blue are bent than green, and how far they go along the rim, px
const SOFT = 0.3;                  // where the glass stretches the print, its edges turn soft. Otherwise they would be made of steps
// The print is read four times, every time bent a little more. What each reading gives to red, green and blue: they
// overlap, so one colour runs into the next. With one reading for each there would be three hard copies.
const READINGS = [[-0.85, 0.6, 0, 0], [-0.3, 0.4, 0.5, 0], [0.3, 0, 0.5, 0.4], [0.85, 0, 0, 0.6]], PLENTY = 0.6;
// Safari and Firefox work their filters out on the processor, pixel by pixel and step by step. So there only the rim goes
// through the filter, the middle of the print simply lies there, and on a fine screen the rim has fewer pixels than the
// screen: it is drawn out and soft anyway. In Safari it is also read only once, and its colours stay together.
const ONCE = [[0, 1, 1, 1]], safari = () => typeof GestureEvent !== 'undefined', FINE = 2;
const NEGATIVE = '-1 0 0 0 1 0 -1 0 0 1 0 0 -1 0 1 0 0 0 1 0', only = (blue) => `0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 ${blue}`;

export class Print {
  /**
   * For a drop of W x H with round corners R. `night`: the bar is dark.
   * In Chromium the filter sits on the print, which stays where it is, and what moves over it are the maps. Elsewhere it
   * sits on a window as large as the drop, which moves, and the print is kept in its place behind that. That window is
   * laid out smaller, `size` times, and drawn larger again: so it has fewer pixels.
   */
  constructor({ W, H, R, z = 1 }, scale, night) {
    const dpr = window.devicePixelRatio || 1; this.window = config.engine === 'copy';
    const k = this.small = this.window ? Math.min(1, FINE / dpr / z) : 1; W *= k; H *= k; R *= k; scale *= k;
    const inset = INSET * scale, size = this.size = { W: W - inset * 2, H: H - inset * 2, inset }, o = glass(scale, Math.min(size.W, size.H) / 2);
    const id = nextId(), kids = document.createDocumentFragment(), set = (tag, a) => node(tag, a, kids), matrix = (from, values, result) => set('feColorMatrix', { in: from, values, result });
    const mix = (a, operator, b, result) => set('feComposite', { in: a, in2: b, operator, result, ...(operator === 'arithmetic' && { k1: 0, k2: 1, k3: 1, k4: 0 }) });
    this.url = `url(#${id})`; this.pictures = []; this.rim = o.bezel + inset;
    const readings = this.window && safari() ? ONCE : READINGS, split = readings.length > 1;
    this.el = node('filter', { id, x: 0, y: 0, width: 1, height: 1, filterUnits: 'objectBoundingBox', primitiveUnits: 'userSpaceOnUse', 'color-interpolation-filters': 'sRGB' }, shelf());
    if (split) {
      // Print on a dark bar shines. On a bright one it takes light away, so there its negative is used, and turned back at the end.
      if (!night) matrix('SourceGraphic', NEGATIVE, 'negative');
      set('feFlood', { 'flood-color': '#000', result: 'black' }); mix(night ? 'SourceGraphic' : 'negative', 'over', 'black', 'print');
    }
    this.bends = readings.map(([at, ...rgb], i) => {
      const map = boxBend(size.W, size.H, Math.max(0, R - inset), o, 1 / k, 2, true, at * ALONG * scale);
      this.pictures.push(...pictures(map, 'map' + i, kids));
      const el = set('feDisplacementMap', { in: split ? 'print' : 'SourceGraphic', in2: 'map' + i, xChannelSelector: 'R', yChannelSelector: 'G', result: 'b' + i });
      if (split) {
        matrix('b' + i, rgb.map((v, c) => [0, 1, 2, 3, 4].map((n) => (n === c ? +(v / PLENTY).toFixed(4) : 0)).join(' ')).join(' ') + ` 0 0 0 0 ${PLENTY}`, 'c' + i);
        if (i) mix(i > 1 ? 's' + (i - 1) : 'c0', 'arithmetic', 'c' + i, 's' + i);
      }
      return [map.scale * (1 + at * PART), el];
    });
    if (split) {
      // This has no see-through parts any more. Every colour now covers as much as it shines, so where it arrives alone it glows.
      for (const i of [0, 1, 2]) {
        matrix('s' + (readings.length - 1), [0, 1, 2].map((c) => `0 0 0 0 ${+(c === i)}`).join(' ') + ' ' + [0, 1, 2, 3, 4].map((n) => +(n === i)).join(' '), 'p' + i);
        if (i) set('feBlend', { in: 'p' + i, in2: i > 1 ? 'q1' : 'p0', mode: 'lighten', result: 'q' + i });
      }
      if (!night) matrix('q2', NEGATIVE, 'q2');
    }
    const melt = Math.max(SOFT * scale, 0.65 / dpr).toFixed(3);
    if (this.window) { set('feGaussianBlur', { in: split ? 'q2' : 'b0', stdDeviation: melt }); this.lay(inset, inset, 1, 1); this.el.replaceChildren(kids); return; }
    mix(split ? 'q2' : 'b0', 'in', 'map0', 'soft');            // it ends where the drop does
    for (const by of [`${melt} 0`, `0 ${melt}`]) set('feGaussianBlur', { in: 'soft', stdDeviation: by, result: 'soft' });
    // All that is only for the rim. In the middle the print is left as it is, so that it stays sharp. The blue of a map tells where that is.
    matrix('map0', only('1 0 0'), 'rim'); mix('soft', 'in', 'rim', 'outer');
    matrix('map0', only('-1 1 0'), 'mid'); mix('SourceGraphic', 'in', 'mid', 'inner');
    mix('outer', 'arithmetic', 'inner', 'all');
    this.el.replaceChildren(kids);
  }

  /** Puts the maps, or the parts they are cut into, where the drop is. */
  lay(x0, y0, kx, ky) {
    const { W, H } = this.size;
    for (const [m, p, el] of this.pictures) {
      const [x, w] = spanOf(p.x, W, m.c, m.m), [y, h] = spanOf(p.y, H, m.c, m.m), a = { x: x0 + x * kx, y: y0 + y * ky, width: w * kx, height: h * ky };
      for (const k in a) el.setAttribute(k, a[k].toFixed(3));
    }
  }

  /** rect: where the drop is in its host, px. `pull`: 0 is a flat window, 1 the full bend. */
  draw(rect, host, pull) {
    const { W, H, inset } = this.size, kx = rect.w / (W + inset * 2), ky = rect.h / (H + inset * 2);
    if (!this.window) {
      const w = host.clientWidth + SPILL * 2, h = host.clientHeight + SPILL * 2, x = rect.x + SPILL + inset * kx, y = rect.y + SPILL + inset * ky;
      const a = { x: (x - 2) / w, y: (y - 2) / h, width: (W * kx + 4) / w, height: (H * ky + 4) / h };
      for (const k in a) this.el.setAttribute(k, a[k].toFixed(4));
      this.lay(x, y, kx, ky);
    }
    for (const [scale, el] of this.bends) el.setAttribute('scale', (scale * pull * (this.window ? 1 : (kx + ky) / 2)).toFixed(2));
  }
  destroy() { this.el.remove(); }
}
