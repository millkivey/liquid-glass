// Safari and Firefox do not let a page bend what is behind an element, but they let a shader look at a picture. So where
// a photo or a film lies under the glass, a canvas is laid right on it, under everything else, and all the glass on this
// picture is drawn there at once, as the picture looks through it. For a graphics card that is next to nothing. The
// other way, a filter on a copy of the page (mirror.js), is worked out by the processor, pixel by pixel and again for
// every frame: on a telephone a film under glass turns into a slide show.
import { Shader, HEAD, LENS, QUAD, grid, px, smaller, unpack } from './shader.js';
import { EYE, EYE_TEXTURES, drawEye, moved, stamped } from './eyepiece.js';
import { PICTURES, fitted, follow, shownOf } from './film.js';
import { dyeOf } from './dye.js';
import { lookOn, onMove } from './moves.js';
import { afloat } from './mirror.js';
import { animate, stop } from './spring.js';
import { atRest, piecesAtRest } from './rest.js';
import { inPortions } from './portions.js';
import { config, make, pocket, radiusOf, sourceOf } from './base.js';

const TAPS = 16;           // how many places frosted glass looks at for every pixel
const GLASS = [QUAD, `${HEAD}${LENS}uniform Glass g;
uniform sampler2D A;       // the picture
uniform vec4 view,at,area; // the size of the canvas and how fine it is; where the picture lies; the middle and half the size of the box it is seen in
uniform vec2 edge;         // how round that box is, and whether the picture ends before the box does
uniform mat4 dye;          // what CSS does to its colours
uniform vec4 look;         // frost, colour, brightness, and how much of the glass is there
uniform vec4 mate;         // a second piece that runs into this one, see melt.js: where its middle is, and half its size
uniform vec2 neck;         // how round that is, and from how far off they reach for each other. 0: there is no such piece
uniform float even;        // contrast
in vec2 p;out vec4 o;
vec4 pic(vec2 q,float far){vec2 u=(q-at.xy)/at.zw,i=step(0.,u)*step(u,vec2(1));return texture(A,u,far)*mix(1.,i.x*i.y,edge.y);}
float both(vec2 p,out vec2 to,out vec2 aside){
  vec2 z=g.spot.zw,q=(p-g.spot.xy)/z,n,m;float a=rim(q,g.form.xy,g.form.z,n),b=rim(q-mate.xy,mate.zw,neck.x,m),t=max(0.,neck.y-abs(a-b))/neck.y,d=max(a,b)+t*t*neck.y*.25;
  n=mix(m,n,a>b?1.-t*.5:t*.5);n/=max(length(n),1e-3);
  to=p+n*(d<g.lens.x?textureLod(T,vec2((clamp(d/g.lens.x,0.,1.)*255.+.5)/256.,g.lens.w),0.).x:0.)*g.lens.y*z-sway(g,p);aside=vec2(0);
  return d*length(n*z);
}
void main(){
  vec2 to,aside,n;float d;vec4 c;if(neck.y>0.)d=both(p,to,aside);else d=through(g,p,to,aside);
  if(look.x*view.z<.35){c=pic(to,0.);if(g.part.x>0.)c.rb=vec2(pic(to-aside,0.).r,pic(to+aside,0.).b);}
  else{
    // Frost: a round handful of places all about, and the near ones count more. Each is looked up in a smaller copy of the picture, as coarse as the places are far apart
    c=vec4(0);float all=0.,far=log2(max(1.,look.x*view.z));vec2 s=vec2(2.2*look.x,0);
    for(int i=0;i<${TAPS};i++){
      float t=(float(i)+.5)/${TAPS}.,w=exp(-2.42*t);vec2 q=to+s*sqrt(t);s=mat2(-.7374,.6755,-.6755,-.7374)*s;
      vec4 b=pic(q,far);if(g.part.x>0.)b.rb=vec2(pic(q-aside,far).r,pic(q+aside,far).b);
      c+=b*w;all+=w;
    }
    c/=all;
  }
  c.rgb=clamp((dye*vec4(c.rgb,1)).rgb,0.,1.);
  c.rgb=(c.rgb-.5)*even+.5;c.rgb=clamp(mix(vec3(dot(c.rgb,vec3(.213,.715,.072))),c.rgb,look.y),0.,1.)*look.z;
  float cover=clamp(d*view.z+.5,0.,1.)*clamp(rim(p-area.xy,area.zw,edge.x,n)*view.z+.5,0.,1.)*look.w*c.a;
  o=vec4(min(c.rgb,1.)*cover,cover);
}`];

/** So much room a piece of glass takes up: left, top, right, bottom. */
function extent({ x, y, w, h, sx, sy, mate: m }) {
  let l = -w / 2, t = -h / 2, r = w / 2, b = h / 2; if (m) { const n = m.soft / 4; l = Math.min(l, m.x - m.w / 2) - n; t = Math.min(t, m.y - m.h / 2) - n; r = Math.max(r, m.x + m.w / 2) + n; b = Math.max(b, m.y + m.h / 2) + n; }
  return [x + l * sx, y + t * sy, x + r * sx, y + b * sy];
}

/** A canvas, and what it takes to draw on it. It is lent to one picture after the other: a browser has only so many to give. */
class Sheet extends Shader {
  constructor() {
    const el = make('lg-bed'), c = make('', el, 'canvas'); super(c); this.el = el; el.setAttribute('aria-hidden', 'true');
    c.addEventListener('webglcontextlost', (e) => e.preventDefault());
    c.addEventListener('webglcontextrestored', () => { this.start(); if (el.bed) { el.bed.have = el.bed.was = el.bed.coming = null; el.bed.soon(); } });
    this.start();
  }
  start() { super.start(); this.pane = this.program(GLASS, ['A', 'T']); this.eye = null; this.empty(); if (pocket) this.blank((this.tex.N = { unit: this.units++ })); }
  /** The program for a loupe, see eyepiece.js. Most pictures never see one. */
  get sees() { return this.done(this.eye ||= this.program(EYE, EYE_TEXTURES, true)); }
  /**
   * Nobody sees it any more, so it shall not take up any room. Making a canvas smaller can hold up the page: that is done when
   * nothing moves. A telephone has only a few of them and keeps them as they are, for making one larger takes it as long.
   */
  hide() { const { el, canvas: c } = this; el.style.display = 'none'; if (!pocket) atRest(() => { if (!el.bed?.area) c.width = c.height = 1; }); }
  empty() { this.blank(this.tex.A); this.goOn(); }
  /** Looked at from its edge, a picture goes on as in a mirror. */
  goOn() { const { gl } = this; for (const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, w, gl.MIRRORED_REPEAT); }
  /** A photo that was taken in beside the one that is seen comes in its place. */
  turn() { const { gl, tex: { A, N } } = this; [A.id, N.id] = [N.id, A.id]; gl.activeTexture(gl.TEXTURE0 + A.unit); gl.bindTexture(gl.TEXTURE_2D, A.id); this.goOn(); this.blank(N); }

  /** list: all the glass, from below. */
  draw(list, values) {
    const { gl, canvas: c, pane, eye } = this;
    gl.viewport(0, 0, c.width, c.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); if (eye?.ok && !eye.dry) this.dry(eye);
    gl.useProgram(pane.p); this.set(pane, values); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    for (const g of list) {
      if (g.sight) { drawEye(this, eye, g, values); gl.useProgram(pane.p); continue; }
      const [l, t, r, b] = extent(g), m = g.mate;
      this.glass(pane, 'g', g); this.set(pane, { box: [l - 1, t - 1, r + 1, b + 1], look: [g.blur, g.saturate, g.bright, g.seen], mate: m ? [m.x, m.y, m.w / 2, m.h / 2] : [0, 0, 0, 0], neck: m ? [m.r, m.soft] : [0, 0], even: g.contrast });
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
  }
}

const MOST = pocket ? 4 : 8;      // so many pictures have a canvas at the same time. There a page gets eight of them in all, elsewhere twice as many
const FINE = 3.2e6;        // so many pixels it has at most
const LINGER = 800;        // ms: so long glass is still seen on the picture it has left, while the next one fades in
const beds = new WeakMap(), barred = new WeakSet(), all = new Set(), awake = new Set(), idle = [];
let able = true, warming = false;

/** A canvas for a picture: one that lies idle, a new one, or that of a picture which is far away now. */
function lend(bed) {
  let s = idle.pop();
  if (!s && awake.size < MOST) s = new Sheet();
  if (!s) { const far = [...awake].find((b) => !b.near); if (far) { far.give(); s = idle.pop(); } }
  if (s) { s.el.bed = bed; awake.add(bed); }
  return s;
}

/** What two elements have in common, and whether the first is painted above the second. */
const common = (a, b) => { let top = b.parentElement; while (top && !top.contains(a)) top = top.parentElement; return top; };
export function above(a, b, top = common(a, b)) {
  const level = (e) => { let z = 0; for (; e && e !== top; e = e.parentElement) { const v = getComputedStyle(e).zIndex; if (v !== 'auto') z = +v; } return z; }, x = level(a), y = level(b);
  return x > y || (x === y && !!(b.compareDocumentPosition(a) & 4));
}

/**
 * The way from some glass up to the place that it has in common with the picture. null if the canvas would not do: it lies
 * right on the picture, so nothing may cut the glass off on that way or move it without the picture, and the glass has
 * to lie above.
 */
function wayUp(el, source) {
  const top = common(el, source), path = [], apart = /fixed|sticky/; if (!top || el.contains(source)) return null;
  for (let e = el; e !== top; e = e.parentElement) {
    const cs = getComputedStyle(e); path.push(e);
    if (apart.test(cs.position) || (e !== el && (cs.overflow.split(' ').some((v) => v !== 'visible') || (cs.clipPath || 'none') !== 'none'))) return null;
  }
  for (let e = source; e !== top; e = e.parentElement) {
    const cs = getComputedStyle(e);
    if (apart.test(cs.position) || (e !== source && /auto|scroll/.test(cs.overflow))) return null;
  }
  return above(el, source, top) ? path : null;
}

/** Does this glass lie on a picture for good? What is fixed to the window does not: there the page runs through under it, words and all. */
export const restsOn = (el, pic) => !!pic && (!!PICTURES[pic.tagName] || !pic.textContent.trim()) && !!wayUp(el, pic);

/**
 * Which way the glass on this element is drawn. A telephone with Chromium could bend the live page as well as any computer.
 * But for every piece of glass its graphics chip has to put the whole window away and fetch it back, again and again in every
 * frame, and with two or three of them the page turns into a slide show. So where the page has named a picture that lies
 * under the glass, it is drawn on that, as in Safari. Anywhere else it bends what is there.
 */
export function wayOf(el, source) {
  if (!pocket || config.engine !== 'live' || !able || typeof WebGL2RenderingContext === 'undefined') return config.engine;
  const s = sourceOf(el, source); return PICTURES[s?.tagName] && !barred.has(s) && wayUp(el, s) ? 'copy' : 'live';
}

/** The bed for a pane whose source this is. null: there is none, and a copy will have to do. */
export function bedFor(pane, source) {
  if (!able || !PICTURES[source?.tagName] || barred.has(source)) return null;
  const path = wayUp(pane.el, source); if (!path) return null;
  let bed = beds.get(source); if (!bed) beds.set(source, (bed = new Bed(source)));
  pane.path = path; return bed;
}

/** Gets a canvas ready for a picture that is going to be put on the page in a moment, or `some day`. */
export async function bedAhead(pic, someDay) {
  if (!able || !all.size || barred.has(pic)) return;
  let bed = beds.get(pic); if (!bed) beds.set(pic, (bed = new Bed(pic)));
  if (pic.tagName === 'VIDEO') follow(pic, () => {})();        // now its poster is fetched
  const until = performance.now() + 1500; while (!bed.prepare(true) && performance.now() < until) await new Promise((f) => requestAnimationFrame(f));
  clearTimeout(bed.spare); if (!someDay) bed.spare = setTimeout(() => { if (!bed.panes.size) bed.close(); }, 4000);
}

/**
 * While nothing moves, the pictures further down get their canvas ready, one after the other. Then nobody has to wait once
 * he is there. The same goes for a picture that lies in the same place as another one, and may appear instead of it.
 */
function warm() {
  if (warming) return; warming = true;
  piecesAtRest(() => {
    if (awake.size >= MOST) return (warming = false);
    const bed = [...all].find((b) => !b.sheet && b.wanted && b.source.getBoundingClientRect().width); if (bed) { bed.ahead = true; bed.look(); return true; }
    for (const { source: s } of all) for (const n of s.parentNode?.children || []) if (PICTURES[n.tagName] && !beds.has(n) && !barred.has(n)) {
      const a = s.getBoundingClientRect(), b = n.getBoundingClientRect(); if (a.width && Math.abs(a.left - b.left) + Math.abs(a.top - b.top) + Math.abs(a.width - b.width) + Math.abs(a.height - b.height) < 2) { bedAhead(n, true); return true; }
    }
    return (warming = false);
  });
}
/** Has anything moved? */
const lookAll = () => { let moved = false; for (const b of all) if (b.look()) moved = true; return moved; };

const ease = (t) => t * t * (3 - 2 * t), round = (v, k) => Math.round(v * k);

export class Bed {
  constructor(source) { this.source = source; this.panes = new Set(); this.going = new Map(); this.in = 0; this.tries = 0; }

  /** `at once`: the pane comes from another picture, where its glass was already seen. */
  join(pane, atOnce) {
    if (!all.has(this)) this.open();
    this.panes.add(pane); this.going.delete(pane); this.order = null; if (atOnce) this.in = 1;
    if (this.source.tagName === 'CANVAS') this.fresh = true;  // nobody knows when that was drawn on
    this.soon();
  }
  /** `slowly`: it has gone over to another picture, which may still be fading in. Until then its glass is seen here as well. */
  leave(pane, slowly) {
    this.panes.delete(pane); this.going.delete(pane); this.order = null;
    if (slowly && this.was) { this.going.set(pane, {}); lookOn(); }
    this.soon();
  }
  /** Is there any glass that shows something of the picture? */
  get wanted() { return [...this.panes].some((p) => p.now); }

  open() {
    const { source: s } = this; all.add(this); onMove(lookAll); clearTimeout(this.spare);
    this.off = [];
    const on = (o, ...a) => { o.observe(...a); this.off.push(() => o.disconnect()); }, hear = (n, fn) => { s.addEventListener(n, fn); this.off.push(() => s.removeEventListener(n, fn)); };
    on(new ResizeObserver(() => this.soon()), s); on(new MutationObserver(() => this.soon()), s, { attributes: true, attributeFilter: ['class', 'style', 'src', 'srcset', 'hidden'] });
    hear('load', () => this.soon());
    // A page that fades one picture into another often puts a new element in the old one's place.
    this.nest = new MutationObserver(() => { for (const p of [...this.panes]) { const now = sourceOf(p.el, p.o.source); if (now && now !== s) p.refresh(); } });
    this.off.push(() => this.nest.disconnect()); this.home = null;
    // The film tells of every new picture before the springs move anything, and both are drawn at once.
    if (s.tagName === 'VIDEO') this.off.push(follow(s, () => { this.fresh = true; this.later ||= requestAnimationFrame(() => { this.later = 0; this.look(); }); }));
  }
  close() {
    stop(this); cancelAnimationFrame(this.later); clearTimeout(this.echo); this.later = 0; this.off?.forEach((f) => f()); this.off = null; this.give();
    all.delete(this); beds.delete(this.source); this.going.clear();
  }
  /** No graphics card, none to spare, or a picture from another site, which no shader may look at. Then the glass has to do with a copy. */
  fail() { barred.add(this.source); const list = [...this.panes]; this.panes.clear(); this.close(); list.forEach((p) => p.refresh(true)); }

  /** Can it draw a loupe as well? Asked for the first time, it begins to get ready for that. */
  get sees() {
    const { sheet } = this; if (!sheet || !this.area) return false;
    let ok = false; try { ok = sheet.ready && sheet.sees; } catch (e) { console.warn(e); barred.add(this.source); }
    if (!ok) this.wait ||= requestAnimationFrame(() => { this.wait = 0; for (const p of this.panes) p.drop?.draw(); });
    return ok;
  }

  /** Somebody may take hold of a loupe here. Its program is built and tried before that, while nothing moves. */
  foresee(n = 0) { if (!this.sheet || n > 99) this.asked = false; else if (this.sees) { this.asked = false; this.drawn = true; this.soon(); } else setTimeout(() => this.foresee(n + 1), 50); }

  /** Somebody has moved or changed. Everything that happens now is drawn together, and still in this frame. */
  soon() { if (!this.due) { this.due = true; queueMicrotask(() => { this.due = false; if (all.has(this)) this.look(); }); } }

  /** Where is everything? Draws it, if it is not where it was. Returns whether something has moved. */
  look() {
    const { source, panes, going } = this, now = performance.now();
    if (!panes.size && !going.size) { this.close(); return false; }
    if (!source.isConnected) { if (this.sheet) this.give(); going.clear(); return false; }      // another one is about to take its place
    if (this.home !== source.parentNode) { this.nest.disconnect(); this.nest.observe((this.home = source.parentNode), { childList: true }); }
    const s = source.getBoundingClientRect(), fast = this.flies(s.top, now), high = innerHeight, far = s.width ? Math.max(s.top - high, -s.bottom) : Infinity;
    this.near = far < high * (this.area ? 1.5 : 1);
    if (far === Infinity || (!this.wanted && !going.size)) { this.sleep(); return false; }
    if (!this.sheet && far > high * 0.35 && !this.ahead) { warm(); return false; }
    if (!this.near && !this.ahead) { this.sleep(); return false; }
    // The page flies past it: then nobody sees whether the glass bends anything, and whoever gets ready for that now holds up the flight
    if (fast > high / 400 && !this.area && !this.ahead) return true;

    const cs = getComputedStyle(source), shown = cs.visibility === 'visible' ? +cs.opacity : 0, fades = this.dim != null && this.dim !== shown;
    for (const [p, it] of going) {                            // as long as one of the two pictures fades, and a moment longer
      const now2 = shown + '/' + (p.bed ? getComputedStyle(p.bed.source).opacity : ''); if (now2 !== it.seen) { it.seen = now2; it.until = now + LINGER; }
      if (now > it.until || shown < 0.01) { going.delete(p); this.order = null; }
    }
    const list = this.places(s), q = Math.min(3, window.devicePixelRatio || 1);
    this.small = list.some((g) => g.blur * q > 1.2) || (this.texels || 0) / (s.width * q) > 1.5;
    if (!this.prepare()) return false;
    this.ahead = false; if (!this.near) { this.sleep(); return false; }

    const { sheet } = this, { el } = sheet;
    if (el.parentNode !== source.parentNode) this.attach();
    if (this.dim !== shown) el.style.opacity = this.dim = shown;
    if (this.level !== cs.zIndex) el.style.zIndex = this.level = cs.zIndex;
    const laid = this.lay(s, list, q), seen = list.filter((g) => g.seen > 0.01 && (g.k > 0.003 || g.blur || g.sway?.some((v) => v) || g.contrast !== 1 || g.saturate !== 1 || g.bright !== 1));
    const ink = seen.find((g) => g.sight)?.sight.ink || [...panes].find((p) => p.drop?.stamp)?.drop.stamp; if (ink && sheet.eye) stamped(sheet, ink);      // handed over ahead of time
    const key = seen.map((g) => [round(g.x, 50), round(g.y, 50), round(g.sx, 4e3), round(g.sy, 4e3), g.w, g.h, round(g.r, 20), round(g.k, 1e3), round(g.hue, 100), round(g.blur, 50), round(g.contrast, 500), round(g.saturate, 500), round(g.bright, 500), round(g.seen, 250), g.mate && [g.mate.x, g.mate.y, g.mate.w, g.mate.r, g.mate.soft].map((v) => round(v, 50)), g.pull, g.sway && g.sway.map((v) => round(v, 20)), g.o.bezel, g.o.depth, g.o.gap, g.o.ior, g.o.profile, g.sight?.key].join()).join(';') + cs.filter + cs.objectPosition + cs.objectFit;
    for (const it of afloat) if (it.source === source) it.under(seen, s.left, s.top);
    const moved = key !== this.was, first = this.was == null; if (!moved && !laid && !this.again && !this.drawn) return fades;
    if (far > 60 && !first) return false;                     // it is drawn when it comes into sight, and once ahead of that
    if (first) { warm(); if (far > 0) this.in = 1; else if (this.in < 1) animate(this); }
    this.was = key; this.drawn = false; this.paint(s, seen, cs);
    if (!sheet.eye && !this.asked && [...panes].some((p) => p.drop?.piece)) { this.asked = true; atRest(() => this.foresee()); }
    // Safari may show what was drawn last only when something is drawn after it. So once nothing happens any more the same is drawn twice again.
    if (this.again) { this.again--; this.later ||= requestAnimationFrame(() => { this.later = 0; this.look(); }); }
    else { clearTimeout(this.echo); this.echo = setTimeout(() => { if (this.was) { this.again = 2; this.look(); } }, 120); }
    return fades || (moved && !first);
  }

  /** How fast it goes up or down the window, px in a millisecond. */
  flies(top, now) { const a = (this.seen ||= { top, now, v: 0 }), t = now - a.now; if (t > 6) Object.assign(a, { top, now, v: t < 100 ? Math.abs(top - a.top) / t : 0 }); return a.v; }

  /** The bend comes in quickly, but not in a flash, when somebody is already looking. */
  tick(dt) { this.in = Math.min(1, this.in + dt / 0.28); this.was = ''; this.soon(); return this.in < 1; }

  /** All the glass on this picture, from below, in px of the window counted from the corner of the picture. */
  places(s) {
    const out = [];
    this.order ||= [...this.panes, ...this.going.keys()].sort((a, b) => (a.el.compareDocumentPosition(b.el) & 4 ? -1 : 1));
    for (const p of this.order) {
      const { now, b, o, drop, melt } = p, r = p.pane.getBoundingClientRect(); if (!now || !b || r.width < 1 || r.height < 1) continue;
      let seen = getComputedStyle(p.el).visibility === 'visible' ? 1 : 0; for (const e of p.path) seen *= +getComputedStyle(e).opacity;
      if (melt) {                                             // a button that turns into a menu: its canvas has room for that from the beginning
        const k = r.width / p.pane.offsetWidth, { a, b: m, soft } = melt, x = r.left - s.left - p.area.x * k, y = r.top - s.top - p.area.y * k;
        out.push({ x: x + a.x * k, y: y + a.y * k, sx: k, sy: k, w: a.w, h: a.h, r: Math.min(a.r, a.w / 2, a.h / 2), mate: m && { ...m, x: m.x - a.x, y: m.y - a.y, soft: Math.max(0.01, soft) }, sway: now.sway, k: now.k, pull: 0, hue: 0, band: 1, blur: now.blur * k, contrast: now.contrast, saturate: now.saturate, bright: now.bright, seen, o, room: p.room.map((v, i) => (i % 2 ? y : x) + v * k), el: p.el }); continue;
      }
      const w = p.pane.offsetWidth, h = p.pane.offsetHeight, sx = r.width / w, sy = r.height / h, x = r.left - s.left, y = r.top - s.top, half = Math.min(w, h) / 2;
      const bezel = Math.min(o.bezel, half), gain = drop?.gain, more = { x: Math.max(12, w * 0.09) + (gain ? gain.x * 1.6 : 0), y: Math.max(12, h * 0.09) + (gain ? gain.y * 1.6 : 0) };
      out.push({ x: x + r.width / 2, y: y + r.height / 2, sx, sy, w, h, r: b.r > Math.min(b.w, b.h) / 2 - 0.5 ? half : Math.min(b.r, half), sway: now.sway, k: now.k, pull: 1 - 1 / o.zoom, hue: now.hue, band: bezel / 2, blur: now.blur * sx, contrast: now.contrast, saturate: now.saturate, bright: now.bright, seen, o: { ...o, bezel }, more, el: p.el });
      const d = drop?.spot; if (!d) continue;
      const { box, shape: f } = d, sight = d.sight && moved(d.sight, x, y, sx, sy);
      out.push({ sight, x: x + (box.x + box.w / 2) * sx, y: y + (box.y + box.h / 2) * sy, sx: (box.w / f.W) * sx, sy: (box.h / f.H) * sy, w: f.W, h: f.H, r: f.R, sway: d.sway, k: d.k, pull: 0, hue: d.hue, band: f.band, blur: d.blur * sx, contrast: d.contrast ?? 1, saturate: d.saturate, bright: d.bright, seen: seen * d.there, o: f.o });
    }
    return out;
  }

  /** The program is compiled and the picture is here. */
  prepare(small) {
    if (small) this.small = true;
    if (!this.sheet) {
      try { this.sheet = lend(this); } catch { able = false; }
      if (!this.sheet) { this.fail(); return false; }
      this.have = null;
    }
    let ok; try { ok = this.sheet.ready; } catch { able = false; this.fail(); return false; }
    if (!ok) { if (all.has(this)) this.later ||= requestAnimationFrame(() => { this.later = 0; this.look(); }); return false; }
    return this.take();
  }

  /** Takes the picture in, if it is another one. Returns whether there is any. */
  take() {
    const { source, sheet, small } = this, pic = source.tagName === 'VIDEO' ? shownOf(source) : source, [w, h] = pic ? PICTURES[pic.tagName](pic) : [];
    if (!w || !h || pic.complete === false) return !!this.have;
    const film = pic.tagName === 'VIDEO', alive = film || pic.tagName === 'CANVAS', key = alive ? pic.tagName : pic.currentSrc || pic.src, { A } = sheet.tex;
    if (key === this.have && !(alive && (this.fresh || (small && !this.mips)))) return true;
    const it = !alive && this.bring(key, Math.max(w, h)); if (it && it.ok === undefined) return !!this.have;
    if (!it?.ok && !alive && pic.decode && !this.unpacked(pic, key)) return !!this.have;
    let ok = !!it?.ok; if (ok) { sheet.turn(); this.coming = null; } else
    try {
      ok = Math.max(w, h) <= sheet.most && sheet.picture(pic, film, A, !film || small);
      // Safari says no while it is still unpacking a picture, and for a moment after that: ask again a little later
      if (!ok && pic.decode && this.tries++ < 7) { pic.decode().catch(() => {}).then(() => setTimeout(() => this.soon(), 40 * this.tries)); return !!this.have; }
      ok ||= sheet.picture(smaller(pic, w, h), film, A);
    } catch { /* it comes from another site */ }
    if (!ok) { this.fail(); return false; }
    this.have = key; this.pic = pic; this.texels = w; this.mips = !film || small; this.fresh = false; this.tries = 0;
    this.drawn = true;
    return true;
  }

  /** A telephone with Chromium: see unpack in shader.js. { ok }: undefined until the photo is there, false if it has to go another way. */
  bring(key, most) {
    if (!pocket || !window.createImageBitmap || most > this.sheet.most) return null; if (this.coming?.key === key) return this.coming;
    this.coming?.off(); const { sheet } = this, it = this.coming = { key, off() { it.gone = true; it.halt?.(); } }, done = (ok) => { it.ok = ok; this.soon(); };
    unpack(key).then((map) => { if (it.gone) return map?.close(); if (!map) return done(false); it.halt = inPortions((function* () { yield* sheet.strips(map, 'N'); map.close(); done(true); })(), 3); });
    return it;
  }

  /**
   * Unpacking a large photo makes the page stand still for a tenth of a second, unless the browser is told to do that beside
   * it. And then the picture has to be handed over soon, because nobody keeps it like that for long.
   */
  unpacked(pic, key) {
    const was = this.loose, same = was?.key === key; if (same) { if (!was.at) return false; if (was.n > 2 || performance.now() - was.at < 300) return true; }
    const it = this.loose = { key, at: 0, n: same ? was.n + 1 : 1 };
    pic.decode().catch(() => {}).then(() => { it.at = performance.now(); if (this.loose === it) this.soon(); });
    return false;
  }

  /**
   * Right on the picture, and on all the other pictures that follow it: one that fades in there must not cover the glass.
   * The canvases lie in the order of their pictures.
   */
  attach() {
    const { source, sheet: { el } } = this; let at = source;
    for (let n = at.nextElementSibling; n && (PICTURES[n.tagName] || n.bed); n = n.nextElementSibling) { if (n.bed && source.compareDocumentPosition(n.bed.source) & 4) break; at = n; }
    at.after(el); this.dim = this.level = null;
  }

  /** The canvas is as large as the glass needs, with some room to move, and no larger than the picture. Returns whether it has become another. */
  lay(s, list, dpr) {
    const { sheet: { el, canvas: c } } = this, out = (g, m) => { const [l, t, r, b] = m ? g.room || extent(g) : extent(g), { x, y } = (!g.room && m) || none; return [Math.max(0, l - x), Math.max(0, t - y), Math.min(s.width, r + x), Math.min(s.height, b + y)]; }, none = { x: 0, y: 0 };
    let a = this.area, fits = a && Math.abs(a.W - s.width) < 0.02 && Math.abs(a.H - s.height) < 0.02 && a.dpr === dpr;
    if (fits && !a.whole && !list.every((g) => { const [l, t, r, d] = out(g); return l >= r || t >= d || (l > a.x - 0.5 && t > a.y - 0.5 && r < a.x + a.w + 0.5 && d < a.y + a.h + 0.5); })) { fits = false; this.roams = true; }
    if (!fits) {
      const whole = this.roams || !list.length, box = whole ? [0, 0, s.width, s.height] : list.filter((g) => g.more || g.room).map((g) => out(g, g.more || none)).filter(([l, t, r, d]) => l < r && t < d).reduce((p, n) => [Math.min(p[0], n[0]), Math.min(p[1], n[1]), Math.max(p[2], n[2]), Math.max(p[3], n[3])], [1e9, 1e9, 0, 0]);
      if (box[0] >= box[2]) return false;
      const { fine: n, left, top } = grid(this.source.parentElement), X = s.left - left, Y = s.top - top, low = (v, from) => Math.floor((v + from) * n + 0.02) / n - from, up = (v, from) => Math.ceil((v + from) * n - 0.02) / n - from, x = low(box[0], X), y = low(box[1], Y), w = up(box[2], X) - x, h = up(box[3], Y) - y;
      const q = Math.min(dpr, Math.sqrt(FINE / (w * h)));
      a = this.area = { x, y, w, h, W: s.width, H: s.height, dpr, whole }; const cw = Math.round(w * q), ch = Math.round(h * q); if (c.width !== cw || c.height !== ch) { c.width = cw; c.height = ch; }
      Object.assign(el.style, { display: '', left: '0px', top: '0px', width: px(w), height: px(h) });
      const k = el.getBoundingClientRect().width / w || 1; this.k = k; this.at = { x: 0, y: 0 };      // the page around it may be scaled
      if (Math.abs(k - 1) > 1e-4) Object.assign(el.style, { width: px(w / k), height: px(h / k) });
    }
    const r = el.getBoundingClientRect(), dx = s.left + a.x - r.left, dy = s.top + a.y - r.top;
    if (Math.abs(dx) > 0.02 || Math.abs(dy) > 0.02) { this.at.x += dx / this.k; this.at.y += dy / this.k; el.style.left = px(this.at.x); el.style.top = px(this.at.y); }
    return !fits;
  }

  paint(s, list, cs) {
    const { source, sheet, area: a } = this, w = source.offsetWidth || s.width, h = source.offsetHeight || s.height, kx = s.width / w, ky = s.height / h, f = fitted(source, w, h, this.pic); if (!f) return;
    const { matrix, blur } = dyeOf(cs.filter), i = ease(this.in), part = (v) => 1 + (v - 1) * i;
    sheet.draw(list.map((g) => ({ ...g, sight: g.sight && moved(g.sight, -a.x, -a.y), x: g.x - a.x, y: g.y - a.y, k: g.k * i, hue: g.hue * i, blur: Math.hypot(g.blur * i, blur), contrast: part(g.contrast), saturate: part(g.saturate), bright: part(g.bright) })), {
      view: [a.w, a.h, sheet.canvas.width / a.w, 1], at: [f.x * kx - a.x, f.y * ky - a.y, f.w * kx, f.h * ky], area: [s.width / 2 - a.x, s.height / 2 - a.y, s.width / 2, s.height / 2],
      edge: [radiusOf(source, w, h) * kx, /cover|fill/.test(cs.objectFit) ? 0 : 1], dye: matrix,
    });
  }

  /** Far away it needs no canvas, only what is in it. */
  sleep() { if (!this.area) return; this.sheet.hide(); this.area = this.was = null; this.roams = false; }
  /** Somebody else needs it more. */
  give() {
    const { sheet } = this; this.sleep(); this.coming?.off(); this.sheet = this.have = this.was = this.coming = null; awake.delete(this); if (!sheet) return;
    sheet.el.remove(); sheet.el.bed = null;
    if (idle.length < 2) { sheet.empty(); idle.push(sheet); } else sheet.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
}
