// Glass letters. The text stays real text: it can be selected, translated and read
// aloud. Its picture is turned into a height map, and that map bends and lights the page.
import { Pane } from './pane.js';
import { canvas, fieldBend, fieldTurn, fieldLight } from './paint.js';
import { maskField, smooth } from './field.js';
import { config, make } from './base.js';

// Letters are beads of water, not panes: one long curve from rim to rim, lit from the side.
const bead = { blur: 0.8, bezel: 0, depth: 26, gap: 8, profile: 'drop', saturate: 1.3, rainbow: 1.6, light: 340, shade: 0.3, shine: 1.15, rim: 1.4 };

// scripts whose letters join up have to be drawn word by word
const JOINED = /[֐-ࣿऀ-෿฀-໿က-႟יִ-﻿]/;

/** Draws an element's text exactly where the browser has put it. */
function drawText(el, x, left, top, k) {
  const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), range = document.createRange();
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
      if (parts.source === '\\S+' && cs.direction === 'rtl') { x.direction = 'rtl'; x.textAlign = 'right'; x.fillText(p[0], (r.right - left) * k, mid + (up - down) / 2); } else x.fillText(p[0], (r.left - left) * k, mid + (up - down) / 2);
    }
  }
}

export class Letters extends Pane {
  constructor(el, options = {}) {
    super(el, options);
    document.fonts?.ready.then(() => this.refresh(true));
    this.words = new MutationObserver((l) => { if (l.some((m) => !this.pane.contains(m.target))) { clearTimeout(this.soon); this.soon = setTimeout(() => this.refresh(true), 60); } });
    this.words.observe(el, { subtree: true, characterData: true, childList: true });
  }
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

  /** The text as a picture, and for every pixel of it the distance to the nearest edge. */
  outline(b, o, k) {
    const W = Math.round(b.w * k), H = Math.round(b.h * k);
    const c = canvas(W, H), x = c.getContext('2d', { willReadFrequently: true }), r = this.pane.getBoundingClientRect(), s = r.width / b.w || 1;
    x.fillStyle = '#000';
    if (s === 1) drawText(this.el, x, r.left, r.top, k); else { x.save(); x.scale(1 / s, 1 / s); drawText(this.el, x, r.left, r.top, k); x.restore(); }
    const img = x.getImageData(0, 0, W, H), px = img.data, alpha = new Uint8ClampedArray(W * H);
    for (let i = 0; i < alpha.length; i++) alpha[i] = px[i * 4 + 3];
    // Water has no corners. Blurring the outline and cutting it again at one half is
    // surface tension for free: tips get round, inner corners fill up.
    const round = (o.round ?? b.size * 0.022) * k;
    if (round >= 1) {
      const a = smooth(alpha, W, H, round), hard = Math.max(1, round * 0.9);
      for (let i = 0; i < a.length; i++) { alpha[i] = (a[i] - 127.5) * hard + 127.5; px[i * 4 + 3] = alpha[i]; }
      x.putImageData(img, 0, 0);
    }
    const d = maskField(alpha, W, H); let deep = 0;
    for (let i = 0; i < d.length; i++) { d[i] /= k; if (d[i] > deep) deep = d[i]; }
    const opt = this.opt = { ...o, bezel: o.bezel > 0 ? Math.min(o.bezel, deep) : Math.max(2, deep) };
    // the raw distance has a crease along the spine of every stroke; a blur rounds it off
    const soft = smooth(d, W, H, Math.max(1, opt.bezel * 0.16 * k));
    return (this.shapeOf = { c, d, soft, alpha, W, H, k });
  }

  bend(b, o, dpr) {
    const { c, d, soft, W, H, k } = this.outline(b, o, Math.min(2, dpr, Math.sqrt(2.4e6 / (b.w * b.h)))), opt = this.opt;
    this.throwShadow(c, b, k);
    const mask = `url(${c.toDataURL()}) 0 0/100% 100% no-repeat`;
    for (const e of [this.view, this.tint]) { e.style.webkitMask = mask; e.style.mask = mask; }
    if (!this.lens) return;
    this.pad = 0;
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
  destroy() { this.words.disconnect(); clearTimeout(this.soon); this.el.classList.remove('lg-letters'); super.destroy(); }
}
