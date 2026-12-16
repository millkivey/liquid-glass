// Glass letters. The text stays real text: it can be selected, translated and read
// aloud. Its picture is turned into a height map, and that map bends and lights the page.
import { Pane } from './pane.js';
import { Lens } from './lens.js';
import { canvas, fieldBend, fieldTurn, fieldLight } from './paint.js';
import { outlineField, smooth } from './field.js';
import { run } from './portions.js';
import { config, make } from './base.js';

// Letters are beads of water, not panes: one long curve from rim to rim, lit from the side.
const bead = { blur: 0.8, bezel: 0, depth: 26, gap: 8, profile: 'drop', saturate: 1.3, rainbow: 1.6, light: 340, shade: 0.3, shine: 1.15, rim: 1.4 };

// scripts whose letters join up have to be drawn word by word
const JOINED = /[֐-ࣿऀ-෿฀-໿က-႟יִ-﻿]/;

/** Draws an element's text exactly where the browser has put it. */
function drawText(el, x, left, top, k) {
  const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), range = document.createRange();
  // a hair off the level: otherwise a browser moves the line to the nearest row of pixels
  const put = (s, px, py) => { x.save(); x.translate(px, py); x.transform(1, 5e-4, 0, 1, 0, 0); x.fillText(s, 0, 0); x.restore(); };
  for (let n; (n = walk.nextNode());) {
    const host = n.parentElement; if (!n.data.trim() || host.closest('.lg-pane')) continue;
    const cs = getComputedStyle(host); if (cs.visibility === 'hidden') continue;
    x.font = `${cs.fontStyle} ${cs.fontWeight} ${parseFloat(cs.fontSize) * k}px ${cs.fontFamily}`;
    x.textBaseline = 'alphabetic'; x.textAlign = 'left'; x.direction = 'ltr';
    const text = cs.textTransform === 'uppercase' ? n.data.toUpperCase() : cs.textTransform === 'lowercase' ? n.data.toLowerCase() : n.data;
    const m = x.measureText('Hg'), up = m.fontBoundingBoxAscent ?? m.actualBoundingBoxAscent * 1.2, down = m.fontBoundingBoxDescent ?? m.actualBoundingBoxDescent * 1.2;
    const parts = JOINED.test(text) ? /\S+/g : /\S/gu;
    for (let p; (p = parts.exec(text));) {
      range.setStart(n, p.index); range.setEnd(n, p.index + p[0].length);
      const r = range.getBoundingClientRect(); if (!r.width) continue;
      const mid = (r.top + r.height / 2 - top) * k;
      if (parts.source === '\\S+' && cs.direction === 'rtl') { x.direction = 'rtl'; x.textAlign = 'right'; put(p[0], (r.right - left) * k, mid + (up - down) / 2); } else put(p[0], (r.left - left) * k, mid + (up - down) / 2);
    }
  }
}

export class Letters extends Pane {
  constructor(el, options = {}) {
    super(el, options);
    const again = (ms) => { clearTimeout(this.soon); this.soon = setTimeout(() => !this.dead && this.refresh(true), ms); }, fonts = document.fonts;
    // A font that arrives later, or the part of it that another language needs. The news of those that are here
    // already may still be on its way.
    const here = new Set(fonts && [...fonts].filter((f) => f.status === 'loaded'));
    this.font = (e) => { const own = getComputedStyle(el).fontFamily; if ((e.fontfaces || []).some((f) => !here.has(f) && own.includes(f.family.replace(/["']/g, '')))) again(0); };
    fonts?.addEventListener?.('loadingdone', this.font);
    if (fonts && fonts.status !== 'loaded') fonts.ready.then(() => again(0));
    this.words = new MutationObserver((l) => { if (l.some((m) => !this.pane.contains(m.target))) again(60); });
    this.words.observe(el, { subtree: true, characterData: true, childList: true });
  }
  get simple() { return false; }
  build() {
    super.build(); this.el.classList.add('lg-letters');
    this.light.remove(); this.light = this.pic = make('lg-pic', this.pane, 'canvas');
    this.cast = make('lg-pic', null, 'canvas'); this.pane.prepend(this.cast);
  }
  paint() { this.look = bead; this.tint.style.background = this.own.tint || getComputedStyle(this.el).getPropertyValue('--glass-tint').trim() || ''; }

  box() {
    const size = parseFloat(getComputedStyle(this.el).fontSize), out = Math.ceil(size * 0.3);
    this.pane.style.inset = -out + 'px';
    return { w: this.pane.offsetWidth, h: this.pane.offsetHeight, r: 0, size };
  }
  resized() { clearTimeout(this.later); this.later = setTimeout(() => this.refresh(), 60); }

  /** The text as a picture, and for every pixel of it the distance to the nearest edge. In portions, see portions.js. */
  *outline(b, o, k) {
    const W = Math.round(b.w * k), H = Math.round(b.h * k);
    const c = canvas(W, H), x = c.getContext('2d', { willReadFrequently: true }), r = this.pane.getBoundingClientRect(), s = r.width / b.w || 1;
    x.fillStyle = '#000';
    if (s === 1) drawText(this.el, x, r.left, r.top, k); else { x.save(); x.scale(1 / s, 1 / s); drawText(this.el, x, r.left, r.top, k); x.restore(); }
    yield;
    const img = x.getImageData(0, 0, W, H), px = img.data, alpha = new Uint8ClampedArray(W * H);
    for (let i = 0; i < alpha.length; i++) alpha[i] = px[i * 4 + 3];
    // Water has no corners. Blurring the outline and cutting it again at one half is
    // surface tension for free: tips get round, inner corners fill up.
    // (Three box blurs of radius `round` reach as far as one gaussian of that width.)
    const wide = (o.round ?? b.size * 0.0235) * k, round = Math.sqrt(wide * wide + 0.25) - 0.5; let a = alpha;
    if (round >= 0.4) {
      a = yield* smooth(alpha, W, H, round); const hard = Math.max(1, round * 0.9);
      for (let i = 0; i < a.length; i++) { alpha[i] = (a[i] - 127.5) * hard + 127.5; px[i * 4 + 3] = alpha[i]; }
      x.putImageData(img, 0, 0);
    }
    yield;
    const far = yield* outlineField(a, W, H), d = new Float32Array(far.length); let deep = 0;
    for (let i = 0; i < d.length; i++) { const v = (far[i] /= k); if (v > 0) { d[i] = v; if (v > deep) deep = v; } }
    const opt = { ...o, bezel: o.bezel > 0 ? Math.min(o.bezel, deep) : Math.max(2, deep) };
    // the raw distance has a crease along the spine of every stroke; a blur rounds it off
    const soft = yield* smooth(d, W, H, Math.max(1, opt.bezel * 0.16 * k));
    return { c, far, d, soft, alpha, W, H, k, opt };
  }

  bend(b, o, dpr) {
    const { c, d, soft, W, H, k, opt } = this.shapeOf = run(this.outline(b, o, Math.min(2, dpr, Math.sqrt(2.4e6 / (b.w * b.h))))); this.opt = opt;
    this.throwShadow(c, b, k);
    const mask = `url(${c.toDataURL()}) 0 0/100% 100% no-repeat`;
    for (const e of [this.view, this.tint]) { e.style.webkitMask = mask; e.style.mask = mask; }
    if (config.engine === 'none') return;
    this.lens ||= new Lens(); this.pad = 0;
    this.lens.set(fieldBend(d, soft, W, H, k, opt), b.w, b.h, { turn: o.rainbow ? fieldTurn(d, soft, W, H, k, opt.bezel * 0.5) : null, blur: config.engine === 'copy' ? o.blur : null });
  }
  /** A soft shadow around the letters only: under them it would dirty the glass. */
  throwShadow(letters, b, k) {
    const s = this.cast, x = s.getContext('2d'), W = s.width = letters.width, H = s.height = letters.height;
    x.shadowColor = 'rgba(0,0,0,.42)'; x.shadowBlur = b.size * 0.085 * k; x.shadowOffsetX = W + 99; x.shadowOffsetY = b.size * 0.028 * k;
    x.drawImage(letters, -W - 99, 0);
    x.shadowColor = 'transparent'; x.globalCompositeOperation = 'destination-out'; x.drawImage(letters, 0, 0);
  }
  shine() {
    const { d, soft, alpha, W, H, k } = this.shapeOf; this.pic.width = W; this.pic.height = H;
    fieldLight(this.pic.getContext('2d'), d, soft, alpha, W, H, k, this.opt);
  }
  refresh(force) { const b = this.box(); if (!force && this.b && this.b.w === b.w && this.b.h === b.h && this.b.size === b.size && !this.touched) { this.o = this.resolve(); this.apply(this.o); return this; } this.touched = false; return super.refresh(true); }
  set(o) { this.touched = Object.keys(o || {}).some((k) => k !== 'amount'); return super.set(o); }
  frost(f) { return config.engine === 'live' ? f : { ...f, blur: 5 }; }
  destroy() { this.words.disconnect(); document.fonts?.removeEventListener?.('loadingdone', this.font); clearTimeout(this.soon); this.el.classList.remove('lg-letters'); super.destroy(); }
}
