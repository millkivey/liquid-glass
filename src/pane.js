// A pane of glass behind an element's content.
import { boxBend, boxTurn, boxTwins, boxLight } from './paint.js';
import { Lens } from './lens.js';
import { Mirror } from './mirror.js';
import { bedFor } from './bed.js';
import { addStyle } from './style.js';
import { Appear } from './appear.js';
import { config, cssOptions, make, nudge, radiusOf, rgba, isDark, filterCss, setBackdrop, setLight, sourceOf, onTheme, clean, keepStyle, panes, visible } from './base.js';

export const defaults = {
  bezel: 21,        // width of the curved edge, px
  depth: 24,        // how thick the glass is, px
  gap: 10,          // how far it floats above the page, px: more = stronger bend at the rim
  ior: 1.5,         // refractive index: 1 air, 1.33 water, 1.5 glass, 2.4 diamond
  profile: 'soft',  // round | soft | drop | lip
  blur: 1,          // frost, px. This little takes the crumbs out of a busy picture; 0 is perfectly clear
  saturate: 1.5,
  bright: 1,        // above 1 the page looks brighter through the glass
  rainbow: 0,       // how far the colours part along the rim, px
  zoom: 1,          // above 1 the glass also magnifies
  scale: 1,         // everything above that is in px, times this: for things that are drawn large
  light: 0,         // where the lamp is, degrees clockwise from the top
  shine: 0.2,       // the thin bright line on the edge
  glow: 0,          // the soft light behind it
  rim: 1,           // thickness of the line, px
  shade: 0.08,      // the dark hairline around the glass
  back: 1, side: 0, // how much light comes out at the far side, how much goes all round
  radius: null,     // px; by default the element's own border-radius
  tint: null,       // any CSS colour; by default the element's own background, thinned
  tone: null,       // light | dark; by default the glass is light where the text is dark
  source: null,     // element or selector to bend in Safari and Firefox
  amount: 1,        // 0..1, fades the whole effect in and out
};

const THIN = 0.5;   // what is left of an opaque background when it becomes glass
const needsMap = ['bezel', 'depth', 'gap', 'ior', 'profile', 'radius', 'zoom', 'source'];
// In the frost nobody sees whether green is read in one place or half of it on either side of that, see boxTwins.
const twins = (o) => o.rainbow > 0 && o.rainbow <= o.blur && o.zoom === 1;
// and behind a px of frost there is nothing so fine that a finer map would show it
const frosted = (o) => o.blur >= 1;
const kind = (o) => [twins(o) && o.rainbow, !o.rainbow, frosted(o)].join();
const needsLight = ['light', 'shine', 'glow', 'rim', 'scale', 'shade', 'back', 'side', 'radius'];

export class Pane {
  constructor(el, options = {}) {
    addStyle();
    this.el = el; this.own = clean(options); this.restore = keepStyle(el, this.touches());
    el.classList.add('lg-host'); panes.set(el, this);
    this.build();
    this.size = new ResizeObserver(() => this.resized()); this.size.observe(el);
    // frameworks that rewrite an element's content throw our layer away: put it back
    this.keep = new MutationObserver(() => { if (!this.dead && this.pane.parentNode !== el) el.appendChild(this.pane); });
    this.keep.observe(el, { childList: true });
    this.offTheme = onTheme(() => this.refresh());
    this.paint(); this.o = this.resolve(); this.refresh();
  }
  /** Inline styles this kind of glass will write to the element. */
  touches() { return ['scale', 'translate']; }

  resolve() {
    const o = { ...defaults, ...this.look, ...cssOptions(this.el), ...this.own };
    for (const n of this.grows) o[n] *= o.scale;
    return o;
  }
  /** What `scale` makes larger. The light looks after itself. */
  get grows() { return ['bezel', 'depth', 'gap', 'blur', 'rainbow']; }

  build() {
    this.pane = make('lg-pane', this.el); this.pane.setAttribute('aria-hidden', 'true');
    this.view = make('lg-view', this.pane); this.tint = make('lg-tint', this.pane); this.light = make('lg-light', this.pane);
    this.lens = config.engine === 'live' ? new Lens() : null;
  }

  // An opaque background would hide the page from the glass, so the element's own
  // background is taken off and laid over the glass as a thin tint of the same colour.
  paint() {
    const el = this.el, was = el.style.transition;
    el.style.transition = 'none';                             // or the page's own transition would answer with a colour half way there
    delete el.dataset.lgBare;
    const cs = getComputedStyle(el), bg = rgba(cs.backgroundColor), tint = (c) => c.getPropertyValue('--glass-tint').trim();
    // custom properties are inherited: a tint meant for the panel must not repaint the buttons on it
    const own = this.own.tint || (bg[3] > 0 && el.parentElement && tint(cs) === tint(getComputedStyle(el.parentElement)) ? '' : tint(cs));
    this.tone = this.own.tone || cs.getPropertyValue('--glass-tone').trim() || (isDark(cs.color) ? 'light' : 'dark');
    this.tint.style.background = own || (bg[3] > 0 ? this.thin(bg) : '');
    if (bg[3] > 0) el.dataset.lgBare = '';
    this.full = rgba(getComputedStyle(this.tint).backgroundColor)[3]; this.look = this.looks(this.tone, this.full);
    void cs.backgroundColor; el.style.transition = was;
  }
  thin([r, g, b, a]) { return `rgba(${r},${g},${b},${Math.min(a, THIN)})`; }

  /** White glass collects light in its edge and glows there. Clear and dark glass only catches a thin line. */
  looks(tone, tint) {
    const milk = tone === 'light' ? Math.min(1, tint / THIN) : 0;
    this.tint.style.setProperty('--lg-more', tone === 'light' ? 0.12 + 0.28 * milk : 0.045);      // how much brighter it gets in the hand
    return { glow: 0.95 * milk, shine: 0.2 * (1 - milk), shade: tone === 'light' ? 0.11 : 0.06 };
  }

  box() {
    const w = this.pane.offsetWidth, h = this.pane.offsetHeight;
    return { w, h, r: Math.min(Math.max(0, this.o.radius ?? radiusOf(this.el, w, h)), w / 2, h / 2) };
  }

  // While a box is being resized the old pictures are stretched; new ones are drawn
  // when it stops. Drawing on every step would be the only slow thing in here.
  resized() {
    const b = this.box();
    if (!this.b) return this.refresh();
    if (b.w === this.b.w && b.h === this.b.h) return;
    this.lens?.stretch(b.w, b.h); this.bed?.soon();
    clearTimeout(this.later); this.later = setTimeout(() => this.refresh(), 90);
  }

  /** Re-reads colours, size and options. Only what has changed is drawn again. */
  refresh(force) {
    if (this.dead) return this;
    this.paint();
    const was = this.o, o = this.o = this.resolve(), b = this.box();
    if (b.w < 4 || b.h < 4) return this;
    const opt = { ...o, bezel: Math.min(o.bezel, b.w / 2, b.h / 2) }, dpr = Math.min(3, Math.max(1, window.devicePixelRatio || 1));
    const back = this.lie();
    const fresh = force || back || !this.b || this.b.w !== b.w || this.b.h !== b.h || this.b.r !== b.r || dpr !== this.dpr;
    const changed = (list) => fresh || list.some((k) => was[k] !== o[k]);
    if (changed(needsMap) || kind(was) !== kind(o)) this.bend(b, opt, dpr);
    if (changed(needsLight)) this.shine(b, opt, dpr);
    this.b = b; this.dpr = dpr;
    this.apply(o);
    return this;
  }

  /** Is it a box? For a box a shader has a formula, for anything else it has none. */
  get simple() { return true; }
  /** Does its colour hide everything behind it? */
  get covers() { return false; }
  /**
   * Safari and Firefox. Where there is a picture under it, the glass is drawn on that, see bed.js: then no maps are
   * needed, no filter and no copy. Returns true if it has to go back to those. `canvas: false` keeps it there.
   */
  lie() {
    const was = this.bed, bed = this.bed = config.engine === 'copy' && this.simple && !this.covers && this.o.canvas !== false ? bedFor(this, sourceOf(this.el, this.o.source)) : null;
    if (was === bed || (!was && !bed)) return false;
    was?.leave(this, !!bed);
    if (bed) { this.mirror?.destroy(); this.bent?.remove(); this.mirror = this.bent = null; setBackdrop(this.view, ''); bed.join(this, !!was); } else this.now = null;
    this.drop?.arrange(); return !bed;
  }

  bend(b, o, dpr) {
    if (this.bed || config.engine === 'none') return;
    this.lens ||= new Lens();
    const copy = config.engine === 'copy', k = !copy && frosted(o) ? 1 : Math.min(2, dpr), s = copy && o.zoom !== 1 && sourceOf(this.el, o.source);
    this.pad = copy ? Math.ceil(o.blur * 3) : 0;
    // The copy of a picture can simply be laid out larger. That is sharper than magnifying what is on the screen.
    this.near = s && /^(IMG|VIDEO|CANVAS)$/.test(s.tagName) && /cover|contain|fill/.test(getComputedStyle(s).objectFit) ? o.zoom : 1;
    const size = [b.w, b.h, b.r], rest = [k, 0, !copy], two = twins(o), map = two ? boxTwins(...size, o, ...rest) : boxBend(...size, this.near === 1 ? o : { ...o, zoom: 1 }, ...rest);
    this.lens.set(map, b.w, b.h, { turn: o.rainbow && !two ? boxTurn(...size, o, ...rest) : null, pad: this.pad, blur: copy ? o.blur : null, melt: this.near === 1 ? 0.4 + 0.6 * Math.min(1, Math.abs(o.zoom - 1)) : 0.4 });
  }

  shine(b, o, dpr) { const t = boxLight(b.w, b.h, b.r, o, dpr); this.halo = t.out; setLight(this.light, t); }

  apply(o) {
    if (!this.b) return;                                      // it has no size yet
    const k = Math.max(0, Math.min(1, o.amount)) * (this.seen ?? 1), z = this.zoom = 1 / (1 - (1 - 1 / (this.near || 1)) * k);
    this.lens?.strength(k * z); this.lens?.part(o.rainbow * k);
    for (const e of [this.light, this.tint, this.cast]) if (e) e.style.opacity = k < 1 ? k : '';
    const f = { ...o, blur: k < 1 ? visible(o.blur * k) : o.blur, saturate: 1 + (o.saturate - 1) * k, bright: 1 + (o.bright - 1) * k };
    if (this.bed) { this.now = { k, hue: o.rainbow * k, blur: f.blur, saturate: f.saturate, bright: f.bright }; return this.bed.soon(); }
    if (this.covers && (k === 1 || config.engine === 'copy')) { this.mirror?.destroy(); this.bent?.remove(); this.mirror = this.bent = null; return setBackdrop(this.view, 'none'); }
    const source = config.engine === 'copy' && sourceOf(this.el, o.source);
    if (source) return this.reflect(source, f);
    setBackdrop(this.view, k === 0 ? 'none' : filterCss(this.frost(f), config.engine === 'live' && this.lens ? this.lens.url : ''));
  }

  // With nothing to bend, clear glass would be an empty frame. Frost takes its place.
  frost(f) { return config.engine === 'live' ? f : { ...f, blur: Math.max(f.blur, 8 * f.amount) }; }

  reflect(source, f) {
    if (!this.bent) this.bent = make('lg-bent', this.view);
    this.bent.style.inset = -this.pad + 'px';
    if (this.mirror?.source !== source) { this.mirror?.destroy(); this.mirror = new Mirror(source, this.bent, '', () => sourceOf(this.el, this.o.source)); }
    this.mirror.zoom = this.zoom; this.mirror.sync();
    this.lens.frost(f.blur);
    this.bent.style.filter = filterCss({ ...f, blur: 0 }, this.lens.url);
  }

  set(options) {
    Object.assign(this.own, clean(options));
    return this.refresh();
  }

  /** Lets the glass form out of the light, or melt away. Nothing moves in the layout. `now` skips the show. */
  show(now) { (this.come ||= new Appear(this)).go(1, now); return this; }
  hide(now) { (this.come ||= new Appear(this)).go(0, now); return this; }
  get shown() { return this.come?.to !== 0; }

  /** Moves and stretches the element the way its springs want it, on top of what the page does with it. */
  pose() {
    const [x, y, sx, sy] = this.push || [0, 0, 1, 1], k = this.larger ?? 1;
    if (!this.push && k === 1) { this.hand?.end(); this.hand = null; } else (this.hand ||= nudge(this.el)).put(x, y, sx * k, sy * k);
    if (this.bed) this.bed.soon(); else if (config.engine === 'copy') this.mirror?.sync();
  }

  destroy() {
    this.dead = true; this.come?.destroy(); this.hand?.end(); this.size.disconnect(); this.keep.disconnect(); this.offTheme(); clearTimeout(this.later);
    this.bed?.leave(this); this.mirror?.destroy(); this.lens?.destroy(); this.pane.remove();
    this.el.classList.remove('lg-host'); delete this.el.dataset.lgBare; panes.delete(this.el);
    this.restore();
  }
}
