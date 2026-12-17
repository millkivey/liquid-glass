// Turns a bend map into something the browser can apply: an SVG filter.
// One <filter> per pane of glass, all kept in a single invisible <svg>.

import { config } from './base.js';
import { MIDDLE, spanOf } from './paint.js';

const NS = 'http://www.w3.org/2000/svg';
let store, count = 0;

export function node(tag, attrs, parent) {
  const el = document.createElementNS(NS, tag);
  for (const k in attrs) el.setAttribute(k, attrs[k]);
  return parent ? parent.appendChild(el) : el;
}

export function shelf() {
  if (store && store.isConnected) return store;
  store = node('svg', { width: 0, height: 0, 'aria-hidden': 'true', class: 'lg-store' });
  store.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;pointer-events:none';
  return document.body.appendChild(store);
}

// Glass bends blue light more than red. So the page is read three times: green where it
// is, red a little further one way along the rim, blue a little further the other way.
// First number: which way. The rest: what the sample gives to red, green and blue.
const PRISM = [[-1, 1, 0, 0], [0, 0, 1, 0], [1, 0, 0, 1]];

export const nextId = () => 'lg-' + ++count;

/** Puts a map into a filter, whole or in the parts it was cut into. Returns every part with its <feImage>. */
export function pictures(m, result, kids) {
  const names = m.parts.length > 1 ? m.parts.map((p, i) => result + i) : [result], list = [];
  if (m.flat) { list.push([m, MIDDLE, node('feFlood', { 'flood-color': 'rgb(128,128,0)', result: result + '-' }, kids)]); names.unshift(result + '-'); }
  m.parts.forEach((p, i) => list.push([m, p, node('feImage', { href: p.url, preserveAspectRatio: 'none', result: names[i + !!m.flat] }, kids)]));
  if (names.length > 1) { const all = node('feMerge', { result }, kids); for (const n of names) node('feMergeNode', { in: n }, all); }
  return list;
}

export const CENTRE = 128 / 255;       // what a map says where nothing is bent

export class Lens {
  /** `boxed`: it is put on something with a box of its own, a copy of the page, and not on what lies behind an element. */
  constructor(boxed = config.engine === 'copy') {
    this.id = nextId();
    this.url = `url(#${this.id})`;
    // Safari measures a region given in px from the corner of the page instead of the element's, so
    // there the filter is told to cover the element's own box. A backdrop has no such box: px it is.
    this.boxed = boxed;
    this.bends = []; this.taps = []; this.last = [];           // glass that has not been seen yet has no map, but it may already be told to hide
    this.el = node('filter', {
      id: this.id, x: 0, y: 0, width: 1, height: 1, filterUnits: this.boxed ? 'objectBoundingBox' : 'userSpaceOnUse', primitiveUnits: 'userSpaceOnUse',
      'color-interpolation-filters': 'sRGB',
    }, shelf());
  }
  /** A pane rarely ends exactly between two pixels, and Chromium draws the last ones as well. With a hole in it nothing may be left there. */
  size(w, h) { this.w = w; this.h = h; if (!this.boxed) { const more = this.gap ? 1 : 0; this.el.setAttribute('width', w + more); this.el.setAttribute('height', h + more); } }

  /**
   * map: { parts, scale, m }, box: w x h in CSS px, `pad` px of extra room on every side.
   * `turn`, a second map, says which way the rim runs; with it the colours part. Or the map brings its twin,
   * map.blue, and the colours are parted already.
   * `blur` puts the frost inside the filter. Safari misplaces url() when it comes after
   * a blur() in the same list, so copies are blurred here and only live glass uses blur().
   * `melt` is a last blur that hides the single pixels; glass that magnifies needs a little more.
   */
  set(map, w, h, { turn = null, pad = 0, blur = null, melt = 0.4, on = null } = {}) {
    this.map = map; this.turned = turn; this.pad = pad; this.on = on; this.pictures = [];
    this.gap = null; this.size(w + pad * 2, h + pad * 2);
    if (on) this.over(on, w, h);
    const kids = document.createDocumentFragment();
    const picture = (m, result) => this.pictures.push(...pictures(m, result, kids));
    const push = (from, by, result) => node('feDisplacementMap', { in: from, in2: by, xChannelSelector: 'R', yChannelSelector: 'G', result }, kids);
    const only = (from, r, g, b, result) => node('feColorMatrix', { in: from, type: 'matrix', values: `${r} 0 0 0 0 0 ${g} 0 0 0 0 0 ${b} 0 0 0 0 0 1 0`, result }, kids);
    const add = (a, b, result) => node('feComposite', { in: a, in2: b, operator: 'arithmetic', k1: 0, k2: 1, k3: 1, k4: 0, result }, kids);
    picture(map, 'map');
    if (turn) picture(turn, 'turn'); else if (map.blue) picture(map.blue, 'blue');
    this.fog = blur === null ? null : node('feGaussianBlur', { in: 'SourceGraphic', stdDeviation: blur, result: 'page' }, kids);
    const page = this.fog ? 'page' : 'SourceGraphic'; this.bends = [push(page, 'map', 'bent')]; this.taps = [];
    if (turn) {
      PRISM.forEach(([at, ...rgb], i) => {
        if (at) this.taps.push([at, push('bent', 'turn', 't' + i)]);
        only(at ? 't' + i : 'bent', ...rgb, 'c' + i); if (i) add(i > 1 ? 's1' : 'c0', 'c' + i, 's' + i);
      });
    } else if (map.blue) { this.bends.push(push(page, 'blue', 'bent2')); only('bent', 1, 0.5, 0, 'c0'); only('bent2', 0, 0.5, 1, 'c1'); add('c0', 'c1', 's1'); }
    // See the note on dithering in paint.js. Across first, then down: for a small blur in both directions at once
    // Chromium has a shader of its own, and the page stands still for a tenth of a second while that is built.
    this.last = this.boxed ? [node('feGaussianBlur', { stdDeviation: melt }, kids)] : ['across', 'down'].map(() => node('feGaussianBlur', {}, kids));
    this.melt(melt);
    if (map.shaped) node('feComposite', { in2: 'map', operator: 'in' }, kids);      // the glass ends where its map does
    kids.lastChild.setAttribute('result', 'glass');
    this.lay(w, h); this.el.replaceChildren(kids);
    this.strength(1); this.part(0);
  }

  /** The filter sits on something that lies at `on` under the glass, and covers all of the glass, not just that. */
  over(on, w, h) {
    const a = { filterUnits: 'objectBoundingBox', x: -on.x / on.w, y: -on.y / on.h, width: w / on.w, height: h / on.h };
    for (const k in a) this.el.setAttribute(k, a[k]);
  }

  /** Puts the maps, or the parts they are cut into, where they belong. */
  lay(w, h) {
    const { pad, on } = this;
    for (const [m, p, el] of this.pictures) {
      const [x, W] = spanOf(p.x, w, m.c, m.m), [y, H] = spanOf(p.y, h, m.c, m.m), a = { x: pad + x - (on?.x || 0), y: pad + y - (on?.y || 0), width: W, height: H };
      for (const k in a) el.setAttribute(k, a[k]);
    }
  }

  /**
   * Leaves a hole in the glass, where the page is seen as it is. A hole cut with CSS would do, if Chromium did not
   * forget it as soon as one of the parents has round corners and hides what sticks out of them.
   * map: one that ends where its glass does, made for w x h. rect: where in this glass that lies now, null for no hole.
   * k: how far the hole is open, 0..1.
   */
  hole(map, w, h, rect, k) {
    if (!this.gap || !rect || this.gap.map !== map) {
      this.gap?.nodes.forEach((e) => e.remove()); this.gap = null;
      if (!rect || !this.pictures) { if (this.pictures) this.size(this.w, this.h); return; }
      const kids = document.createDocumentFragment(), list = pictures(map, 'hole', kids), open = node('feColorMatrix', { in: 'hole', result: 'open' }, kids);
      node('feComposite', { in: 'glass', in2: 'open', operator: 'out' }, kids);
      this.gap = { map, list, open, nodes: [...kids.children] }; this.el.append(kids); this.size(this.w, this.h);
    }
    if (this.gap.k !== k) { this.gap.k = k; this.gap.open.setAttribute('values', `0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 ${k.toFixed(3)} 0`); }
    const kx = rect.w / w, ky = rect.h / h;
    for (const [m, p, el] of this.gap.list) {
      const [x, W] = spanOf(p.x, w, m.c, m.m), [y, H] = spanOf(p.y, h, m.c, m.m), a = { x: this.pad + rect.x + x * kx, y: this.pad + rect.y + y * ky, width: W * kx, height: H * ky };
      for (const k in a) el.setAttribute(k, a[k].toFixed(3));
    }
  }

  /** Fits the maps it already has to another size. */
  stretch(w, h) {
    if (!this.pictures) return;
    this.size(w + this.pad * 2, h + this.pad * 2); this.lay(w, h);
  }

  /** 0 = flat window, 1 = the full bend. Cheap: no map is redrawn. */
  strength(k) { for (const e of this.bends) e.setAttribute('scale', (this.map.scale * k).toFixed(2)); }

  /** How far the colours part along the rim, px to each side. Just as cheap. */
  part(px) { for (const [at, el] of this.taps) el.setAttribute('scale', (2 * px * at).toFixed(2)); }

  frost(blur) { this.fog?.setAttribute('stdDeviation', blur); }
  melt(blur) { this.last.forEach((e, i) => e.setAttribute('stdDeviation', this.boxed ? blur : i ? `0 ${blur}` : `${blur} 0`)); }
  destroy() { this.el.remove(); }
}
