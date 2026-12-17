// Things every part needs: which engine to use, options from CSS, small DOM helpers.

/** live: bends the real page (Chromium). copy: bends a copy of it (Safari, Firefox). */
export function engineOf() {
  if (typeof navigator === 'undefined' || typeof CSS === 'undefined') return 'none';
  return /Chrom(e|ium)\//.test(navigator.userAgent) && CSS.supports('backdrop-filter', 'url(#a)') ? 'live' : 'copy';
}
/** A telephone or a tablet with Chromium. It can do the same as a computer, only not as often, see wayOf in bed.js. */
export const pocket = engineOf() === 'live' && /Android/.test(navigator.userAgent);
export const config = { engine: engineOf(), source: null, speed: 1 };      // and `sound`, see sound.js

const numeric = ['bezel', 'depth', 'gap', 'ior', 'blur', 'contrast', 'saturate', 'rainbow', 'light', 'shine', 'glow', 'rim', 'scale', 'shade', 'back', 'side', 'radius', 'amount', 'zoom', 'bright', 'round', 'grow', 'wide', 'rush', 'glint', 'speed', 'stretch', 'bar', 'smear', 'veil', 'frost', 'sway'];

/** Options can also be written in CSS: --glass-blur: 6; --glass-depth: 40; ... `--glass-drop-*` are the drop's own. */
export function cssOptions(el, prefix = '--glass-') {
  const cs = getComputedStyle(el), out = {};
  for (const k of numeric) {
    const v = parseFloat(cs.getPropertyValue(prefix + k));
    if (!Number.isNaN(v)) out[k] = v;
  }
  for (const k of ['profile', 'kind']) { const v = cs.getPropertyValue(prefix + k).trim(); if (v) out[k] = v; }
  return out;
}

// Our layers are not spans or divs, so a page's own rules for those pass them by.
export const make = (cls, parent, tag = 'lg-layer') => {
  const el = document.createElement(tag);
  el.className = cls;
  return parent ? parent.appendChild(el) : el;
};

export function radiusOf(el, w, h) {
  const v = getComputedStyle(el).borderTopLeftRadius, n = parseFloat(v) || 0;
  return Math.min(v.includes('%') ? (n / 100) * Math.min(w, h) : n, w / 2, h / 2);
}

/** 'rgb(1 2 3 / .5)' -> [1, 2, 3, 0.5] */
export function rgba(colour) {
  const m = /rgba?\(([\d.]+)[, ]+([\d.]+)[, ]+([\d.]+)(?:[,/ ]+([\d.]+))?/.exec(colour || '');
  return m ? [+m[1], +m[2], +m[3], m[4] === undefined ? 1 : +m[4]] : [0, 0, 0, 0];
}
export const isDark = (colour) => { const [r, g, b] = rgba(colour); return (0.3 * r + 0.59 * g + 0.11 * b) / 255 < 0.55; };

/**
 * Under two thirds of a pixel nobody sees a blur. But Chromium has a shader of its own for such a small one, and
 * building it holds up everything for a tenth of a second. So what grows out of nothing starts behind that.
 */
export const visible = (blur) => (blur * (window.devicePixelRatio || 1) < 0.7 ? 0 : blur);

export function filterCss(o, url) {
  return `${o.blur > 0 ? `blur(${o.blur}px) ` : ''}${url ? url + ' ' : ''}${(o.contrast ?? 1) !== 1 ? `contrast(${o.contrast}) ` : ''}saturate(${o.saturate})${(o.bright ?? 1) !== 1 ? ` brightness(${o.bright})` : ''}`;
}

export function setBackdrop(el, value) {
  el.style.webkitBackdropFilter = value; el.style.backdropFilter = value;
}

export function setLight(el, t) {
  el.style.inset = -t.out + 'px';
  if (t.whole) { el.style.borderWidth = 0; el.style.background = `url(${t.url}) 0 0/100% 100% no-repeat`; return; }
  el.style.borderWidth = `${t.cy}px ${t.cx}px`;
  el.style.borderImage = `url(${t.url}) ${t.cy * t.dpr} ${t.cx * t.dpr} fill / ${t.cy}px ${t.cx}px / 0 stretch`;
}

/** The element named in options, in data-glass-source, or in config. Of several matches the nearest one wins. */
export function sourceOf(el, own) {
  const s = own || (el.closest('[data-glass-source]')?.dataset.glassSource ?? config.source);
  if (typeof s !== 'string') return s || null;
  for (let p = s && el.parentElement; p; p = p.parentElement) {
    const found = [...p.querySelectorAll(s)].find((e) => !isOurs(e));
    if (found) return found;
  }
  return (s && [...document.querySelectorAll(s)].find((e) => !isOurs(e))) || null;
}

/** Every pane of glass by its element, and the one that an element lies on. */
export const panes = new WeakMap();
export function paneUnder(el) { for (let p = el.parentElement; p; p = p.parentElement) if (panes.has(p)) return panes.get(p); return null; }

/** Where `item` lies inside `host`, in the host's own px even when the host is scaled. */
export function rectIn(host, item) {
  const a = host.getBoundingClientRect(), b = item.getBoundingClientRect(), k = a.width / host.offsetWidth || 1;
  return { x: (b.left - a.left) / k - host.clientLeft, y: (b.top - a.top) / k - host.clientTop, w: b.width / k, h: b.height / k };
}

export const isOurs = (el) => !!el.closest?.('lg-layer');

/** Runs fn when the page's theme changes: its look is then read again. */
const themed = new Set();
let watching = false;
export function onTheme(fn) {
  themed.add(fn);
  if (!watching) {
    watching = true;
    const all = () => requestAnimationFrame(() => themed.forEach((f) => f()));
    matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', all);
    new MutationObserver(all).observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style', 'data-theme', 'data-mode', 'data-color-scheme'] });
  }
  return () => themed.delete(fn);
}

export const clean = (o) => Object.fromEntries(Object.entries(o || {}).filter(([, v]) => v !== undefined));

/**
 * Moves and scales an element on top of whatever the page itself does with `translate`
 * and `scale`. While it is busy, the page's own transitions leave those two alone.
 */
export function nudge(el) {
  const cs = getComputedStyle(el), t = (cs.translate || 'none') === 'none' ? ['0px'] : cs.translate.split(' '), k = (cs.scale || 'none') === 'none' ? [1] : cs.scale.split(' ');
  el.dataset.lgBusy = '';
  return {
    put(x, y, sx, sy) {
      el.style.translate = `calc(${t[0]} + ${x.toFixed(2)}px) calc(${t[1] || '0px'} + ${y.toFixed(2)}px)`;
      el.style.scale = `${(k[0] * sx).toFixed(4)} ${((k[1] || k[0]) * sy).toFixed(4)}`;
    },
    end() { el.style.translate = el.style.scale = ''; delete el.dataset.lgBusy; },
  };
}

/** addEventListener that remembers how to take itself off again. */
export const listener = (off) => (t, n, f, o) => { t.addEventListener(n, f, o); off.push(() => t.removeEventListener(n, f, o)); };

/**
 * Calls fn when a script writes to `prop`. No event tells of that, so the element gets a property of its own that
 * passes everything on. React does the same; whoever came first is kept and put back afterwards.
 */
export function onSet(el, prop, fn) {
  const own = Object.getOwnPropertyDescriptor(el, prop), d = own || Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), prop);
  if (!d?.set) return () => {};
  Object.defineProperty(el, prop, { configurable: true, enumerable: d.enumerable, get() { return d.get.call(this); }, set(v) { d.set.call(this, v); fn(); } });
  return () => { if (own) Object.defineProperty(el, prop, own); else delete el[prop]; };
}

/** Writes to an input the way a person would, so that React and the like notice. */
export const setValue = (input, v) => Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, v);

/** Remembers what is about to be changed on an element and can put it all back. */
export function keepStyle(el, names) {
  const was = names.map((n) => [n, el.style.getPropertyValue(n)]);
  return () => {
    for (const [n, v] of was) if (v) el.style.setProperty(n, v); else el.style.removeProperty(n);
    for (const a of ['style', 'class']) if (el.getAttribute(a) === '') el.removeAttribute(a);
  };
}
