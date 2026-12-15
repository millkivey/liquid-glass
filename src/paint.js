// Small pictures make a pane of glass:
//   the bend map  - where each pixel should fetch the page from (red = x, green = y)
//   the turn map  - which way the rim runs at each pixel: the rainbow is spread along it
//   the light map - the line and the glow on the edge, and the hairline that holds it
import { bendTable, slopeAt } from './optics.js';
import { boxField } from './field.js';

export function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, w); c.height = Math.max(1, h);
  return c;
}
// These pictures are read as soon as they are drawn. In the memory of the graphics card that would mean waiting for it every time.
const pen = (c) => c.getContext('2d', { willReadFrequently: true });

/** The smallest box with the same corners and edges as a w x h one. */
function tileOf(w, h, r, edge) {
  const c = Math.ceil(Math.max(r, edge)) + 1;
  const cx = Math.min(c, Math.floor(w / 2)), cy = Math.min(c, Math.floor(h / 2));
  return { cx, cy, w: w > 2 * cx ? 2 * cx + 1 : w, h: h > 2 * cy ? 2 * cy + 1 : h };
}

/**
 * Calls fn(index, depth, nx, ny) for the pixels of a rounded box that lie within `bezel` of
 * its rim. `m` px around the box are walked as well, there the depth is below zero.
 */
function walkBox(w, h, r, bezel, k, fn, m = 0) {
  const n = { x: 0, y: 0 }, q = { x: 0, y: 0 }, W = Math.round((w + m * 2) * k), H = Math.round((h + m * 2) * k);
  // Where the curved edge is wider than the corner, the direction comes from a rounder
  // box: otherwise the edge would meet itself in a hard diagonal crease.
  const r2 = Math.min(Math.max(r, bezel), w / 2, h / 2);
  const c = Math.max(r, bezel);
  for (let j = 0; j < H; j++) {
    const py = (j + 0.5) / k - m, flat = py > bezel && py < h - bezel;
    for (let x = 0; x < W; x++) {
      const px = (x + 0.5) / k - m;
      if (flat && px > c && px < w - c) { x = Math.max(x, Math.floor((w - c + m) * k) - 1); continue; }   // flat top
      const d = boxField(px, py, w, h, r, n);
      if (d >= bezel) continue;
      if (r2 > r) boxField(px, py, w, h, r2, q); else { q.x = n.x; q.y = n.y; }
      fn(j * W + x, d, q.x, q.y);
    }
  }
}

// A map has 256 levels, and one level can be half a pixel of bend. Rounding alone would
// show as a comb on slanted lines, so the rounding error is scattered instead (ordered
// dithering with interleaved gradient noise: even, no clumps, no random()). The filter
// ends with a blur of under half a pixel, which melts the scatter away.
const grain = (x, y) => { const v = 52.9829189 * ((0.06711056 * x + 0.00583715 * y) % 1); return v - Math.floor(v); };

function bendImage(W, H, max, walk) {
  const c = canvas(W, H), x = pen(c);
  x.fillStyle = 'rgb(128,128,128)'; x.fillRect(0, 0, W, H);
  const img = x.getImageData(0, 0, W, H), p = img.data;
  walk((i, bx, by, cover = 1) => {
    const g = grain(i % W, (i / W) | 0), q = grain((i % W) + 47, ((i / W) | 0) + 17);
    p[i * 4] = Math.floor(127.5 + (127.5 * bx) / max + g);
    p[i * 4 + 1] = Math.floor(127.5 + (127.5 * by) / max + q);
    if (cover < 1) p[i * 4 + 3] = Math.round(255 * cover);
  });
  x.putImageData(img, 0, 0);
  // 128 is not quite the middle of 0..255; `scale` is chosen so the flat top stays put
  return { c, parts: [{ x: ALL, y: ALL, url: c.toDataURL() }], scale: 2 * max, max };
}

const ALL = 0, START = 1, MID = 2, END = 3;
export const MIDDLE = { x: MID, y: MID };
/** Where a part of a map lies along a side that is `size` px long: its start and its length. c: the corner, m: the room around the box. */
export const spanOf = (part, size, c, m) => (part === START ? [-m, c + m] : part === MID ? [c - 1, Math.max(0, size - 2 * c + 2)] : part === END ? [size - c, c + m] : [-m, size + m * 2]);

/**
 * Chromium sends the maps of everything in sight to the graphics process again with every frame. A whole map of a
 * large pane is a megabyte, and that is what makes a page stutter. But the middle of a pane is flat and its
 * edges are the same all along. So only the corners are drawn, and one line across every edge, which the filter
 * draws out again. The lines reach 1 px under the corners, so no seam can open.
 */
function cutBend(w, h, r, edge, k, m, max, at, cover = () => 1) {
  const c = Math.ceil(Math.max(r, edge)) + 1, long = [w, h].map((v) => v > 2 * c + 8); if (!long[0] && !long[1]) return null;
  const r2 = Math.min(Math.max(r, edge), w / 2, h / 2), n = { x: 0, y: 0 }, q = { x: 0, y: 0 }, v = { x: 0, y: 0 };
  const draw = (x, y) => {
    const [x0, X] = spanOf(x, w, c, m), [y0, Y] = spanOf(y, h, c, m), W = x === MID ? 1 : Math.ceil(X * k), H = y === MID ? 1 : Math.ceil(Y * k);
    return bendImage(W, H, max, (put) => {
      for (let i = 0; i < W * H; i++) {
        const px = x0 + (((i % W) + 0.5) * X) / W, py = y0 + ((((i / W) | 0) + 0.5) * Y) / H, d = boxField(px, py, w, h, r, n); if (d >= edge) continue;
        if (r2 > r) boxField(px, py, w, h, r2, q); else { q.x = n.x; q.y = n.y; }
        at(d, q.x, q.y, v); put(i, v.x, v.y, cover(d));
      }
    }).parts[0].url;
  };
  const cols = long[0] ? [MID, START, END] : [ALL], rows = long[1] ? [MID, START, END] : [ALL], parts = [];
  for (const y of rows) for (const x of cols) if (x !== MID || y !== MID) parts.push({ x, y, url: draw(x, y) });
  // what lies underneath comes first
  parts.sort((a, b) => (b.x === MID || b.y === MID) - (a.x === MID || a.y === MID));
  return { parts, c, flat: long[0] && long[1], scale: 2 * max, max };
}

const fine = (w, h, dpr) => (w * h * dpr * dpr < 4e5 ? dpr : 1);
const ZOOMED = 0.5;   // a magnifying glass bends evenly everywhere, so two px of glass can share one px of map

/**
 * Bend map of a rounded box. `scale` is what feDisplacementMap needs to undo the encoding.
 * With `zoom` the whole pane also works as a magnifying glass: every pixel looks a
 * little closer to the middle than it stands. The map is drawn `m` px larger all round.
 * `light`: as few pixels as will do. Then what is drawn around the box is also left see-through, and the lens ends
 * where the box does: Chromium forgets the round corners of a clip if there is another one around it.
 */
export function boxBend(w, h, r, o, dpr = 1, m = 0, light = false) {
  const bend = bendTable(o), pull = 1 - 1 / (o.zoom || 1), k = light && pull ? ZOOMED : fine(w, h, dpr);
  const max = bend.max + Math.abs(pull) * (Math.max(w, h) / 2 + m) || 1, W = Math.round((w + m * 2) * k), H = Math.round((h + m * 2) * k);
  const shaped = !!(light && m), cover = shaped ? (d) => Math.max(0, Math.min(1, d * k + 0.5)) : undefined;
  const cut = light && !pull && cutBend(w, h, r, o.bezel, k, m, max, (d, nx, ny, v) => { const s = bend.at(d); v.x = nx * s; v.y = ny * s; }, cover);
  if (cut) return { m, shaped, out: bend.out, ...cut };
  const px = (i) => w / 2 + m - ((i % W) + 0.5) / k, py = (i) => h / 2 + m - (((i / W) | 0) + 0.5) / k;
  return { m, shaped, out: bend.out, ...bendImage(W, H, max, (put) => {
    if (pull) for (let i = 0; i < W * H; i++) put(i, px(i) * pull, py(i) * pull);
    walkBox(w, h, r, o.bezel, k, (i, d, nx, ny) => { const v = bend.at(d); put(i, nx * v + px(i) * pull, ny * v + py(i) * pull, cover?.(d)); }, m);
  }) };
}

// How much the colours part at `d` px from the rim: fully near it, not at all `band` px further in.
const fade = (d, band) => { const t = Math.max(0, Math.min(1, (d / band - 0.68) / 0.32)); return 1 - t * t * (3 - 2 * t); };

/** Clockwise along the rim, gone `band` px further in. */
export function boxTurn(w, h, r, band, dpr = 1, m = 0, light = false) {
  const k = light ? 1 : fine(w, h, dpr), W = Math.round((w + m * 2) * k), H = Math.round((h + m * 2) * k), b = Math.min(band, w / 2, h / 2);
  const cut = light && cutBend(w, h, r, b, k, m, 1, (d, nx, ny, v) => { const s = fade(d, b); v.x = ny * s; v.y = -nx * s; });
  if (cut) return { m, ...cut };
  return { m, ...bendImage(W, H, 1, (put) => walkBox(w, h, r, b, k, (i, d, nx, ny) => { const v = fade(d, b); put(i, ny * v, -nx * v); }, m)) };
}

/** Direction "into the glass" at pixel i of a distance field. */
function slopeOf(f, W, H, i, n) {
  const x = i % W, y = (i / W) | 0;
  const gx = f[x < W - 1 ? i + 1 : i] - f[x ? i - 1 : i], gy = f[y < H - 1 ? i + W : i] - f[y ? i - W : i], len = Math.hypot(gx, gy);
  n.x = len > 1e-4 ? gx / len : 0; n.y = len > 1e-4 ? gy / len : 0;
  return len;
}

/** Bend map of any shape. d: distance to the rim in CSS px, soft: the same, blurred, for the directions. */
export function fieldBend(d, soft, W, H, k, o) {
  const bend = bendTable(o), n = { x: 0, y: 0 }, full = 2 / k;
  return { m: 0, ...bendImage(W, H, bend.max || 1, (put) => {
    for (let i = 0; i < d.length; i++) {
      if (d[i] <= 0) continue;
      const flat = Math.min(1, slopeOf(soft, W, H, i, n) / full), v = bend.at(d[i]) * flat;   // on a ridge the slopes cancel out
      put(i, n.x * v, n.y * v);
    }
  }) };
}

/** The same, along the rim. */
export function fieldTurn(d, soft, W, H, k, band) {
  const n = { x: 0, y: 0 };
  return { m: 0, ...bendImage(W, H, 1, (put) => {
    for (let i = 0; i < d.length; i++) {
      if (d[i] <= 0 || d[i] >= band) continue;
      slopeOf(soft, W, H, i, n); const v = fade(d[i], band);
      put(i, n.y * v, -n.x * v);
    }
  }) };
}

/** The light for any shape. Letters have no flat top to speak of, so here the whole curve is lit. */
export function fieldLight(x, d, soft, alpha, W, H, k, o) {
  const img = x.createImageData(W, H), p = img.data, n = { x: 0, y: 0 }, full = 2 / k;
  for (let i = 0; i < d.length; i++) {
    if (!alpha[i]) continue;
    const flat = Math.min(1, slopeOf(soft, W, H, i, n) / full), at = Math.max(0.4, d[i]);
    putLight(p, i, beadAt(d[i], n.x, n.y, slopeAt(at, o) * flat, o), 0.5 * o.shade * Math.exp(-((d[i] / 0.8) ** 2)) + 0.32 * o.shade * Math.exp(-d[i] / (o.bezel * 0.3)));
    p[i * 4 + 3] = (p[i * 4 + 3] * alpha[i]) / 255;
  }
  x.putImageData(img, 0, 0);
}

/**
 * A bead of glass under a lamp at `light` degrees (0 = from the top, clockwise). `slope`
 * is how steep the glass is at this point.
 */
export function beadAt(d, nx, ny, slope, o) {
  if (d < -0.5) return 0;
  const a = (o.light * Math.PI) / 180, facing = ny * Math.cos(a) - nx * Math.sin(a);      // 1 on the lit side, -1 on the far side
  const lit = Math.max(0, facing), far = Math.max(0, -facing), cover = Math.min(1, d + 0.5);
  const line = Math.exp(-(((d / o.rim - 0.6) / 0.62) ** 2)) * (0.1 + 0.9 * lit ** 2.4 + 0.66 * far ** 2.6);
  // Blinn's half vector between the lamp (35 degrees above the page) and the eye
  const hx = 0.8192, hz = 1.5736, hl = Math.hypot(hx, hz), len = Math.hypot(slope, 1);
  const shine = (f, p) => Math.max(0, (slope * f * hx + hz) / (len * hl)) ** p - (hz / hl) ** p;
  const soft = d < o.bezel ? 0.4 * Math.max(0, shine(facing, 26)) + 0.22 * Math.max(0, shine(-facing, 34)) : 0;
  return Math.min(1, (line + soft) * o.shine * cover);
}

/**
 * The light on the edge of a box. The lamp is far away at `light` degrees. The side that
 * faces it shines, so does the opposite one, where the light leaves the glass again, and
 * between them it dies away. `shine` is a thin line, `glow` a soft band behind it.
 * `back` is how much of the light makes it through, `side` how much of it goes all round.
 */
export function lightAt(d, nx, ny, o) {
  if (d < -0.5) return 0;
  const a = (o.light * Math.PI) / 180, f = ny * Math.cos(a) - nx * Math.sin(a), e = d / (o.scale || 1);
  const lit = (f > 0 ? 1 : o.back) * Math.abs(f) ** 1.6, cover = Math.min(1, d + 0.5);
  const line = Math.min(1, o.shine) * Math.exp(-(((e / o.rim - 0.75) / 0.62) ** 2)) * (o.side + (1 - o.side) * lit);
  const glow = Math.min(1, o.glow) * Math.exp(-((Math.max(0, e - 0.8) / 2.8) ** 2)) * lit;
  return (line + glow - line * glow) * cover;
}

/** The hairline around it: it holds the shape on a white page. */
export const shadeAt = (d, o) => o.shade * Math.exp(-(((d + 0.2) / 0.55) ** 2));

export function putLight(p, i, white, black) {
  const a = white + black * (1 - white), v = a > 1e-4 ? Math.round((255 * white) / a) : 255;
  p[i * 4] = p[i * 4 + 1] = p[i * 4 + 2] = v;
  p[i * 4 + 3] = Math.round(a * 255);
}

const HAIR = 1, EDGE = 9;     // px drawn outside the box, and how far in there is any light at all (at scale 1)

/**
 * Light tile of a rounded box, for CSS border-image. It is one px larger than the box all round. `whole`: all of it in one
 * picture. A drop is stretched and lies between the pixels, and there a browser draws the joints of a tile as dark dots.
 */
export function boxLight(w, h, r, o, dpr, whole = false) {
  const edge = EDGE * Math.max(1, o.scale || 1), t = whole ? { w, h, cx: 0, cy: 0 } : tileOf(w, h, r, edge), c = canvas(Math.round((t.w + HAIR * 2) * dpr), Math.round((t.h + HAIR * 2) * dpr));
  const x = pen(c), img = x.createImageData(c.width, c.height);
  walkBox(t.w, t.h, r, edge, dpr, (i, d, nx, ny) => putLight(img.data, i, lightAt(d, nx, ny, o), shadeAt(d, o)), HAIR);
  x.putImageData(img, 0, 0);
  return { url: c.toDataURL(), cx: t.cx + HAIR, cy: t.cy + HAIR, out: HAIR, dpr, whole };
}
