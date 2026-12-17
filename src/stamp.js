// The labels of a bar as a picture, for a shader that is going to bend them. No browser hands over what it has drawn itself,
// so it is drawn once more, piece by piece: words, icons, badges, pictures. Only what can be drawn exactly as it stands on the
// page counts. If there is anything else on a label, stampOf gives null, and the labels themselves are shown.
import { make, rectIn, rgba } from './base.js';
import { PICTURES, fitted } from './film.js';

const LOOK = ['fill', 'stroke', 'fill-opacity', 'stroke-opacity', 'fill-rule', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'stroke-dasharray', 'stroke-dashoffset', 'opacity', 'visibility', 'display'];
const NS = 'http://www.w3.org/2000/svg';
class Odd extends Error {}
const odd = () => { throw new Odd(); };

/** Files with icons in them, as `<use href="icons.svg#home">` names them. */
const files = new Map();
const fileOf = (url) => { if (!files.has(url)) files.set(url, fetch(url).then((r) => r.text()).then((t) => new DOMParser().parseFromString(t, 'image/svg+xml'))); return files.get(url); };
const load = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });

/** An icon with everything it needs, as a picture of w x h pixels. dye() says which colour stands for another. */
async function iconOf(svg, w, h, dye) {
  const copy = svg.cloneNode(true), from = [svg, ...svg.querySelectorAll('*')], to = [copy, ...copy.querySelectorAll('*')], need = [], box = svg.getAttribute('viewBox') || `0 0 ${svg.clientWidth || w} ${svg.clientHeight || h}`;
  from.forEach((e, i) => {
    const cs = getComputedStyle(e), t = to[i]; t.removeAttribute('class'); t.removeAttribute('style');
    for (const p of LOOK) if (i || p !== 'opacity') t.style.setProperty(p, p === 'fill' || p === 'stroke' ? dye(cs.getPropertyValue(p)) : cs.getPropertyValue(p));
    t.style.color = dye(cs.color);
    if (e.localName === 'use') {
      const [file, id] = (e.getAttribute('href') || e.getAttributeNS('http://www.w3.org/1999/xlink', 'href') || '').split('#'); if (!id) odd();
      t.setAttribute('href', '#' + id); need.push([file ? fileOf(new URL(file, document.baseURI).href) : document, id]);
    }
    for (const m of (t.getAttribute('style') || '').matchAll(/url\("?#([^")]+)/g)) need.push([document, m[1]]);
  });
  // what an icon refers to may refer to something else in turn
  const defs = copy.insertBefore(document.createElementNS(NS, 'defs'), copy.firstChild), have = new Set();
  for (let i = 0; i < need.length; i++) {
    const [doc, id] = need[i]; if (have.has(id)) continue; have.add(id);
    const d = await doc, e = d.getElementById(id); if (!e) odd();
    const text = new XMLSerializer().serializeToString(defs.appendChild(document.importNode(e, true)));
    for (const m of text.matchAll(/(?:href="|url\(["']?(?:&quot;)?)#([\w.-]+)/g)) need.push([d, m[1]]);
  }
  for (const [k, v] of [['xmlns', NS], ['viewBox', box], ['width', Math.max(1, Math.ceil(w))], ['height', Math.max(1, Math.ceil(h))]]) copy.setAttribute(k, v);
  for (const k of ['data-lg-item', 'aria-hidden', 'role']) copy.removeAttribute(k);
  return load('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(copy)));
}

const round = (pen, x, y, w, h, r) => { const q = Math.max(0, Math.min(r, w / 2, h / 2)); pen.beginPath(); pen.moveTo(x + q, y); pen.arcTo(x + w, y, x + w, y + h, q); pen.arcTo(x + w, y + h, x, y + h, q); pen.arcTo(x, y + h, x, y, q); pen.arcTo(x, y, x + w, y, q); pen.closePath(); };
const cased = (text, how) => (how === 'uppercase' ? text.toUpperCase() : how === 'lowercase' ? text.toLowerCase() : how === 'capitalize' ? text.replace(/(^|\s)\S/g, (c) => c.toUpperCase()) : text);

/**
 * items: [{ el, x, y, w, h }], all in `colour`, except what stands on a colour of its own: a badge, a round picture.
 * k: pixels per px. room: px around the host. Returns { canvas, x, y, w, h }, and that in px of the host, or null.
 */
export async function stampOf(host, items, colour, k, room) {
  const W = host.clientWidth + room * 2, H = host.clientHeight + room * 2, canvas = make('', null, 'canvas'), pen = canvas.getContext('2d'), jobs = [];      // jobs: what is to be drawn, from below. An icon may still be on its way
  canvas.width = Math.ceil(W * k); canvas.height = Math.ceil(H * k);
  const boxOf = (r) => ({ x: r.x + room, y: r.y + room, w: r.w, h: r.h }), part = document.createRange();
  // The page is read at once, while it stands still, and drawn when all the icons have arrived
  const walk = (el, ink, own, alpha, top) => {
    const cs = getComputedStyle(el), solo = cs.visibility === 'visible'; if (cs.display === 'none' || +cs.opacity === 0) return;
    const a = alpha * +cs.opacity, r = boxOf(rectIn(host, el)), dye = (c) => (!own && c === ink ? colour : c), radius = cs.borderTopLeftRadius.includes('%') ? (parseFloat(cs.borderTopLeftRadius) / 100) * Math.min(r.w, r.h) : parseFloat(cs.borderTopLeftRadius) || 0;
    const put = (f) => jobs.push(() => { pen.globalAlpha = a; f(); });
    if (!top && solo) {
      if (cs.backgroundImage !== 'none' || (cs.maskImage || cs.webkitMaskImage || 'none') !== 'none' || (cs.clipPath || 'none') !== 'none') odd();
      const bg = rgba(cs.backgroundColor)[3] > 0, line = cs.borderTopStyle !== 'none' ? parseFloat(cs.borderTopWidth) || 0 : 0; if (bg) own = true;
      const back = cs.backgroundColor, edge = dye(cs.borderTopColor);
      if (bg) put(() => { pen.fillStyle = back; round(pen, r.x, r.y, r.w, r.h, radius); pen.fill(); });
      if (line) put(() => { pen.strokeStyle = edge; pen.lineWidth = line; round(pen, r.x + line / 2, r.y + line / 2, r.w - line, r.h - line, radius - line / 2); pen.stroke(); });
    }
    for (const side of ['::before', '::after']) { const { content: c, display: d, backgroundColor: b, backgroundImage: i } = getComputedStyle(el, side); if (c && c !== 'none' && c !== 'normal' && d !== 'none' && (!/^(""|'')$/.test(c) || rgba(b)[3] > 0 || i !== 'none')) odd(); }
    if (el.localName === 'svg') {
      if (solo) { jobs.push(iconOf(el, r.w * k, r.h * k, dye).then((i) => () => { pen.globalAlpha = a; pen.drawImage(i, r.x, r.y, r.w, r.h); })); } return;
    }
    if (PICTURES[el.tagName]) {
      const f = solo && fitted(el, r.w, r.h); if (f) put(() => { pen.save(); round(pen, r.x, r.y, r.w, r.h, radius); pen.clip(); pen.drawImage(el, r.x + f.x, r.y + f.y, f.w, f.h); pen.restore(); }); return;
    }
    for (const n of el.childNodes) {
      if (n.nodeType === 1) { if (!/^(SCRIPT|STYLE|TEMPLATE|LG-LAYER)$/.test(n.tagName)) walk(n, ink, own, a); continue; }
      if (n.nodeType !== 3 || !n.data.trim() || !solo) continue;
      const font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`, fill = !own && cs.color === ink ? colour : cs.color, space = parseFloat(cs.letterSpacing) || 0;
      const say = (text, at) => { const q = boxOf(at); put(() => {
        pen.font = font; pen.fillStyle = fill; pen.textBaseline = 'alphabetic'; pen.textAlign = 'left'; pen.direction = cs.direction; if ('fontKerning' in pen) pen.fontKerning = 'normal';
        const m = pen.measureText(text), up = m.fontBoundingBoxAscent ?? q.h * 0.8, down = m.fontBoundingBoxDescent ?? q.h * 0.2; pen.fillText(text, q.x, q.y + (q.h * up) / (up + down));
      }); };
      const seen = (from, to) => { part.setStart(n, from); part.setEnd(n, to); return rectIn(host, part); };
      part.selectNodeContents(n); const lines = new Set([...part.getClientRects()].filter((q) => q.width).map((q) => Math.round(q.top))).size;
      if (lines < 2 && !space) { say(cased(/pre/.test(cs.whiteSpace) ? n.data : n.data.replace(/\s+/g, ' ').trim(), cs.textTransform), seen(0, n.length)); continue; }
      // more than one line, or letters that stand apart: letter by letter, as far as they lie beside each other
      let run = '', at = null, i = 0; const end = () => { if (run.trim()) say(run, at); run = ''; at = null; };
      for (const c of n.data) { const q = seen(i, i + c.length); i += c.length; if (!q.w || /\s/.test(c)) { end(); continue; } if (at && (space || Math.abs(q.y - at.y) > 1)) end(); at ||= q; run += cased(c, cs.textTransform); }
      end();
    }
  };
  try {
    for (const t of items) walk(t.el, getComputedStyle(t.el).color, false, 1, true);
    const list = await Promise.all(jobs); pen.setTransform(k, 0, 0, k, 0, 0); list.forEach((draw) => draw());
    pen.getImageData(0, 0, 1, 1);                             // a picture from another site would be found out here
  } catch (e) { if (!(e instanceof Odd) && e?.name !== 'SecurityError') console.warn('liquid-glass: the labels could not be drawn', e); return null; }
  return { canvas, x: -room, y: -room, w: canvas.width / k, h: canvas.height / k };
}
