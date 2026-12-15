// Turns a bend map into something the browser can apply: an SVG filter.
// One <filter> per pane of glass, all kept in a single invisible <svg>.

import { config } from './base.js';

const NS = 'http://www.w3.org/2000/svg';
let store, count = 0;

function node(tag, attrs, parent) {
  const el = document.createElementNS(NS, tag);
  for (const k in attrs) el.setAttribute(k, attrs[k]);
  return parent ? parent.appendChild(el) : el;
}

function shelf() {
  if (store && store.isConnected) return store;
  store = node('svg', { width: 0, height: 0, 'aria-hidden': 'true', class: 'lg-store' });
  store.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;pointer-events:none';
  return document.body.appendChild(store);
}

// Glass bends blue light more than red. So the page is read three times: green where it
// is, red a little further one way along the rim, blue a little further the other way.
// First number: which way. The rest: what the sample gives to red, green and blue.
const PRISM = [[-1, 1, 0, 0], [0, 0, 1, 0], [1, 0, 0, 1]];

export class Lens {
  constructor() {
    this.id = 'lg-' + ++count;
    this.url = `url(#${this.id})`;
    // Safari measures a region given in px from the corner of the page instead of the element's, so
    // there the filter is told to cover the element's own box. A backdrop has no such box: px it is.
    this.boxed = config.engine === 'copy';
    this.el = node('filter', {
      id: this.id, x: 0, y: 0, width: 1, height: 1, filterUnits: this.boxed ? 'objectBoundingBox' : 'userSpaceOnUse', primitiveUnits: 'userSpaceOnUse',
      'color-interpolation-filters': 'sRGB',
    }, shelf());
  }
  size(w, h) { if (!this.boxed) { this.el.setAttribute('width', w); this.el.setAttribute('height', h); } }

  /**
   * map: { url, scale, m }, box: w x h in CSS px, `pad` px of extra room on every side.
   * `turn`, a second map, says which way the rim runs; with it the colours part.
   * `blur` puts the frost inside the filter. Safari misplaces url() when it comes after
   * a blur() in the same list, so copies are blurred here and only live glass uses blur().
   * `melt` is a last blur that hides the single pixels; glass that magnifies needs a little more.
   */
  set(map, w, h, { turn = null, pad = 0, blur = null, melt = 0.4, on = null } = {}) {
    this.map = map; this.turned = turn; this.pad = pad; this.pictures = [];
    this.size(w + pad * 2, h + pad * 2);
    if (on) this.over(on, w, h);
    const kids = document.createDocumentFragment();
    const picture = (m, result) => this.pictures.push([m, node('feImage', { href: m.url, x: pad - m.m - (on?.x || 0), y: pad - m.m - (on?.y || 0), width: w + m.m * 2, height: h + m.m * 2, preserveAspectRatio: 'none', result }, kids)]);
    const push = (from, by, result) => node('feDisplacementMap', { in: from, in2: by, xChannelSelector: 'R', yChannelSelector: 'G', ...(result && { result }) }, kids);
    picture(map, 'map');
    if (turn) picture(turn, 'turn');
    this.fog = blur === null ? null : node('feGaussianBlur', { in: 'SourceGraphic', stdDeviation: blur, result: 'page' }, kids);
    this.bend = push(this.fog ? 'page' : 'SourceGraphic', 'map', 'bent');
    this.taps = [];
    if (turn) {
      PRISM.forEach(([at, r, g, b], i) => {
        if (at) this.taps.push([at, push('bent', 'turn', 't' + i)]);
        node('feColorMatrix', { in: at ? 't' + i : 'bent', type: 'matrix', values: `${r} 0 0 0 0 0 ${g} 0 0 0 0 0 ${b} 0 0 0 0 0 1 0`, result: 'c' + i }, kids);
        if (i) node('feComposite', { in: i > 1 ? 's' + (i - 1) : 'c0', in2: 'c' + i, operator: 'arithmetic', k1: 0, k2: 1, k3: 1, k4: 0, result: 's' + i }, kids);
      });
    }
    this.last = node('feGaussianBlur', { stdDeviation: melt }, kids);      // see the note on dithering in paint.js
    this.el.replaceChildren(kids);
    this.strength(1); this.part(0);
  }

  /** The filter sits on something that lies at `on` under the glass, and covers all of the glass, not just that. */
  over(on, w, h) {
    const a = { filterUnits: 'objectBoundingBox', x: -on.x / on.w, y: -on.y / on.h, width: w / on.w, height: h / on.h };
    for (const k in a) this.el.setAttribute(k, a[k]);
  }

  /** Fits the maps it already has to another size. */
  stretch(w, h) {
    if (!this.pictures) return;
    this.size(w + this.pad * 2, h + this.pad * 2);
    for (const [m, el] of this.pictures) { el.setAttribute('width', w + m.m * 2); el.setAttribute('height', h + m.m * 2); }
  }

  /** 0 = flat window, 1 = the full bend. Cheap: no map is redrawn. */
  strength(k) { this.bend.setAttribute('scale', (this.map.scale * k).toFixed(2)); }

  /** How far the colours part along the rim, px to each side. Just as cheap. */
  part(px) { for (const [at, el] of this.taps) el.setAttribute('scale', (2 * px * at).toFixed(2)); }

  frost(blur) { this.fog?.setAttribute('stdDeviation', blur); }
  melt(blur) { this.last.setAttribute('stdDeviation', blur); }
  destroy() { this.el.remove(); }
}
