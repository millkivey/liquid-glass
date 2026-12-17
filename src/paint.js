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

/**
 * The same piece of glass is wanted again and again. Two buttons of one kind differ in their width, and that is not even
 * in these pictures. So what has been drawn once is kept; what was asked for longest ago makes room.
 */
const shelf = new Map();
function once(key, make) {
  key = key.join(); const kept = shelf.get(key) || make();
  shelf.delete(key); shelf.set(key, kept); if (shelf.size > 80) shelf.delete(shelf.keys().next().value);
  return kept;
}

/** The smallest box with the same corners and edges as a w x h one. */
function tileOf(w, h, r, edge) {
  const c = Math.ceil(Math.max(r, edge)) + 1;
  const cx = Math.min(c, Math.floor(w / 2)), cy = Math.min(c, Math.floor(h / 2));
  return { cx, cy, w: w > 2 * cx ? 2 * cx + 1 : w, h: h > 2 * cy ? 2 * cy + 1 : h };
}

/**
 * Calls fn(index, depth, q) for the pixels of a picture of a rounded box that lie within `edge` of its rim. q.x and q.y
 * say which way is "in" there, q.round how far away the middle of the corner is. Outside the box the depth is below
 * zero. x and y are where the pixel lies in the box. `across` and `down` are the part of the box in the picture: where it begins, how long it is, and how many pixels.
 */
function walkBox(w, h, r, edge, [x0, X, W], [y0, Y, H], fn) {
  // Where the curved edge is wider than the corner, the direction comes from a rounder
  // box: otherwise the edge would meet itself in a hard diagonal crease.
  const r2 = Math.min(Math.max(r, edge), w / 2, h / 2), c = Math.max(r, edge), n = { x: 0, y: 0 }, q = { x: 0, y: 0, round: 0 };
  for (let j = 0; j < H; j++) {
    const y = y0 + ((j + 0.5) * Y) / H, flat = y > edge && y < h - edge;
    for (let i = 0; i < W; i++) {
      const x = x0 + ((i + 0.5) * X) / W;
      if (flat && x > c && x < w - c) { i = Math.max(i, Math.floor(((w - c - x0) * W) / X) - 1); continue; }   // flat top
      const e = boxField(x, y, w, h, r2, q), d = r2 > r ? boxField(x, y, w, h, r, n) : e; if (d >= edge) continue;
      q.round = q.x && q.y ? r2 - e : 1e9;                     // a straight edge is part of a very large circle
      fn(j * W + i, d, q, x, y);
    }
  }
}

// A map has 256 levels, and one level can be half a pixel of bend. Rounding alone would
// show as a comb on slanted lines, so the rounding error is scattered instead (ordered
// dithering with interleaved gradient noise: even, no clumps, no random()). The filter
// ends with a blur of under half a pixel, which melts the scatter away. A map that is made larger (`plain`) does
// without: there the browser puts the levels in between itself, and a scattered one would only look dirty.
const grain = (x, y) => { const v = 52.9829189 * ((0.06711056 * x + 0.00583715 * y) % 1); return v - Math.floor(v); };

function bendImage(W, H, max, walk, plain) {
  const c = canvas(W, H), x = pen(c);
  x.fillStyle = 'rgb(128,128,0)'; x.fillRect(0, 0, W, H);
  const img = x.getImageData(0, 0, W, H), p = img.data;
  walk((i, bx, by, cover = 1, near = 0) => {
    const g = plain ? 0.5 : grain(i % W, (i / W) | 0), q = plain ? 0.5 : grain((i % W) + 47, ((i / W) | 0) + 17);
    p[i * 4] = Math.floor(127.5 + (127.5 * bx) / max + g);
    p[i * 4 + 1] = Math.floor(127.5 + (127.5 * by) / max + q);
    if (near) p[i * 4 + 2] = Math.round(255 * near);
    if (cover < 1) p[i * 4 + 3] = Math.round(255 * cover);
  });
  x.putImageData(img, 0, 0);
  // 128 is not quite the middle of 0..255; `scale` is chosen so the flat top stays put
  return { parts: [{ x: ALL, y: ALL, url: c.toDataURL() }], scale: 2 * max };
}

const ALL = 0, START = 1, MID = 2, END = 3;
export const MIDDLE = { x: MID, y: MID };
/** Where a part of a map lies along a side that is `size` px long: its start and its length. c: the corner, m: the room around the box. */
export const spanOf = (part, size, c, m) => (part === START ? [-m, c + m] : part === MID ? [c - 1, Math.max(0, size - 2 * c + 2)] : part === END ? [size - c, c + m] : [-m, size + m * 2]);

/**
 * Chromium sends the maps of everything in sight to the graphics process again with every frame. A whole map of a
 * large pane is a megabyte, and that is what makes a page stutter. But the middle of a pane is flat and its
 * edges are the same all along. So only the corners are drawn, and one line across every edge, which the filter
 * draws out again. The lines reach 1 px under the corners, so no seam can open. A small map stays in one piece:
 * every piece has its price, however small it is.
 */
const SMALL = 16e3;
function cutOf(w, h, r, edge, k) {
  const c = Math.ceil(Math.max(r, edge)) + 1, long = [w, h].map((v) => v > 2 * c + 8);
  return w * h * k * k > SMALL && (long[0] || long[1]) ? { c, long } : null;
}
/** The size of a box as far as its map shows it. */
const sizeOf = (w, h, cut) => [cut?.long[0] ? 'long' : w, cut?.long[1] ? 'long' : h];

/** Draws a map, whole or cut. at(d, q, v) puts into v where a pixel looks, cover(d) is how much of the pixel is glass, near(d) how near the rim it is. */
function drawMap(cut, w, h, r, edge, k, m, max, at, cover = () => 1, near = () => 0) {
  const { c = 0, long = [] } = cut || {}, v = { x: 0, y: 0 }, parts = [];
  const span = (part, size) => { const [from, size2] = spanOf(part, size, c, m); return [from, size2, part === MID ? 1 : Math.max(1, Math.round(size2 * k))]; };
  for (const y of long[1] ? [MID, START, END] : [ALL]) for (const x of long[0] ? [MID, START, END] : [ALL]) {
    if (x === MID && y === MID) continue;
    const across = span(x, w), down = span(y, h);
    parts.push({ x, y, url: bendImage(across[2], down[2], max, (put) => walkBox(w, h, r, edge, across, down, (i, d, q) => { at(d, q, v); put(i, v.x, v.y, cover(d), near(d)); })).parts[0].url });
  }
  // what lies underneath comes first
  parts.sort((a, b) => (b.x === MID || b.y === MID) - (a.x === MID || a.y === MID));
  return { m, parts, c, flat: long[0] && long[1], scale: 2 * max };
}

const fine = (w, h, dpr) => (w * h * dpr * dpr < 4e5 ? dpr : 1);
const ZOOMED = 0.5;   // a magnifying glass bends evenly everywhere, so two px of glass can share one px of map

/**
 * Bend map of a rounded box. `scale` is what feDisplacementMap needs to undo the encoding.
 * With `zoom` the whole pane also works as a magnifying glass: every pixel looks a
 * little closer to the middle than it stands. The map is drawn `m` px larger all round.
 * `light`: as few pixels as will do. Then what is drawn around the box is also left see-through, and the lens ends
 * where the box does: Chromium forgets the round corners of a clip if there is another one around it.
 * `aside`: how many px along the rim every pixel looks as well, see boxTwins.
 * With `o.near` the blue of the map says where the rim is: all of it there, none of it where the flat top begins.
 * `o.least`: so many px at least the map can say, because something is going to be added to it.
 */
export function boxBend(w, h, r, o, dpr = 1, m = 0, light = false, aside = 0) {
  const pull = 1 - 1 / (o.zoom || 1), k = light && pull ? ZOOMED : fine(w, h, dpr), cut = light && !pull ? cutOf(w, h, r, o.bezel, k) : null;
  return once(['bend', ...sizeOf(w, h, cut), r, k, m, light, aside, o.bezel, o.depth, o.gap, o.ior, o.profile, o.most, o.near, o.least, pull], () => {
    const bend = bendTable(o), max = Math.max(o.least || 0, Math.hypot(bend.max, 2 * aside) + Math.abs(pull) * (Math.max(w, h) / 2 + m)) || 1, band = bandOf(w, h, o);
    const shaped = !!(light && m), cover = shaped ? (d) => Math.max(0, Math.min(1, d * k + 0.5)) : undefined, made = { m, shaped, out: bend.out };
    const near = o.near && ((d) => { const t = Math.max(0, Math.min(1, (1 - d / o.bezel) / 0.35)); return t * t * (3 - 2 * t); });
    if (!pull) return { ...made, ...drawMap(cut, w, h, r, o.bezel, k, m, max, (d, q, v) => {
      const s = bend.at(d), t = aside && aside * fade(d, band) * Math.max(-2, Math.min(2, 1 - s / q.round));
      v.x = q.x * s + q.y * t; v.y = q.y * s - q.x * t;
    }, cover, near || undefined) };
    const W = Math.round((w + m * 2) * k), H = Math.round((h + m * 2) * k), px = (i) => w / 2 + m - ((i % W) + 0.5) / k, py = (i) => h / 2 + m - (((i / W) | 0) + 0.5) / k;
    return { ...made, ...bendImage(W, H, max, (put) => {
      for (let i = 0; i < W * H; i++) put(i, px(i) * pull, py(i) * pull);
      walkBox(w, h, r, o.bezel, [-m, w + m * 2, W], [-m, h + m * 2, H], (i, d, q) => { const s = bend.at(d); put(i, q.x * s + px(i) * pull, q.y * s + py(i) * pull, cover?.(d)); });
    }) };
  });
}

// How much the colours part at `d` px from the rim: fully near it, not at all `band` px further in.
const fade = (d, band) => { const t = Math.max(0, Math.min(1, (d / band - 0.68) / 0.32)); return 1 - t * t * (3 - 2 * t); };
export const bandOf = (w, h, o) => Math.min(o.bezel * 0.5, w / 2, h / 2);

/** Clockwise along the rim, gone half a bezel further in. */
export function boxTurn(w, h, r, o, dpr = 1, m = 0, light = false) {
  const b = bandOf(w, h, o), k = light ? 1 : fine(w, h, dpr), cut = light ? cutOf(w, h, r, b, k) : null;
  return once(['turn', ...sizeOf(w, h, cut), r, k, m, b], () => drawMap(cut, w, h, r, b, k, m, 1, (d, q, v) => { const s = fade(d, b); v.x = q.y * s; v.y = -q.x * s; }));
}

/**
 * The bend and the rainbow in one: a map for red and a map for blue, each with its own step to the side in it. So the
 * page is read twice, not three times, and green is half of either. On a phone that is a third of all the work. Where
 * the glass is frosted at least as much as the colours part, it looks the same.
 * (A step along a round rim also turns the bend a little, that is what `round` is for.)
 */
export function boxTwins(w, h, r, o, dpr, m, light) {
  return { ...boxBend(w, h, r, o, dpr, m, light, -o.rainbow), blue: boxBend(w, h, r, o, dpr, m, light, o.rainbow) };
}

/**
 * The maps of one lens that bends everything alike, see loupe.js: one for every reading. `hues` says how much further each of
 * them looks than green does: fully so in the corners of the box, not at all on its two axes, and the other way round in the
 * other two corners. The blue of a map tells where the rim is, and it is see-through where there is no glass.
 */
export function boxLoupe(w, h, r, o, hues, k, m) {
  return once(['loupe', w, h, r, k, m, o.bezel, o.depth, o.gap, o.ior, o.profile, hues], () => {
    const bend = bendTable(o), max = bend.max * (1 + Math.max(...hues.map(Math.abs))), W = Math.round((w + m * 2) * k), H = Math.round((h + m * 2) * k);
    const near = (d) => { const t = Math.max(0, Math.min(1, (1 - d / o.bezel) / 0.16)); return t * t * (3 - 2 * t); };
    return hues.map((hue) => ({ m, c: 0, shaped: true, out: 0, ...bendImage(W, H, max, (put) => walkBox(w, h, r, o.bezel, [-m, w + m * 2, W], [-m, h + m * 2, H], (i, d, q, x, y) => {
      const s = bend.at(d) * (1 + hue * ((x * 2) / w - 1) * ((y * 2) / h - 1)); put(i, q.x * s, q.y * s, Math.max(0, Math.min(1, d * k + 0.5)), near(d));
    }), true) }));
  });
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

const FREE = 40;
/**
 * How freely the page sways in every place of a piece of glass, see sway.js: red, and green for what only the middle does. It
 * is so smooth that one small picture does for glass of any size. The same formula stands in shader.js.
 */
export const freeMap = () => once(['free'], () => {
  const c = canvas(FREE, FREE), x = pen(c), img = x.createImageData(FREE, FREE);
  for (let i = 0; i < FREE * FREE; i++) { const u = (((i % FREE) + 0.5) / FREE) * 2 - 1, v = ((((i / FREE) | 0) + 0.5) / FREE) * 2 - 1, f = ((1 - u * u) * (1 - v * v)) ** 2; img.data.set([255 * f, 255 * f * f, 0, 255], i * 4); }
  x.putImageData(img, 0, 0); return c.toDataURL();
});

/** A plain ramp: red from left to right, green from top to bottom. Added to a map it makes everything larger, or smaller. The steps in between come from the browser, which makes it as large as it is needed. */
export const rampMap = () => once(['ramp'], () => {
  const c = canvas(52, 52), x = pen(c), img = x.createImageData(52, 52);
  for (let i = 0; i < 2704; i++) img.data.set([(i % 52) * 5, ((i / 52) | 0) * 5, 0, 255], i * 4);
  x.putImageData(img, 0, 0); return c.toDataURL();
});

const HAIR = 1, EDGE = 9;     // px drawn outside the box, and how far in there is any light at all (at scale 1)

/**
 * Light tile of a rounded box, for CSS border-image. It is one px larger than the box all round. `whole`: all of it in one
 * picture. A drop is stretched and lies between the pixels, and there a browser draws the joints of a tile as dark dots.
 */
export function boxLight(w, h, r, o, dpr, whole = false) {
  const edge = EDGE * Math.max(1, o.scale || 1), t = whole ? { w, h, cx: 0, cy: 0 } : tileOf(w, h, r, edge);
  return once(['light', t.w, t.h, r, dpr, whole, o.light, o.shine, o.glow, o.rim, o.shade, o.back, o.side, o.scale], () => {
    const c = canvas(Math.round((t.w + HAIR * 2) * dpr), Math.round((t.h + HAIR * 2) * dpr)), x = pen(c), img = x.createImageData(c.width, c.height);
    walkBox(t.w, t.h, r, edge, [-HAIR, t.w + HAIR * 2, c.width], [-HAIR, t.h + HAIR * 2, c.height], (i, d, q) => putLight(img.data, i, lightAt(d, q.x, q.y, o), shadeAt(d, o)));
    x.putImageData(img, 0, 0);
    return { url: c.toDataURL(), cx: t.cx + HAIR, cy: t.cy + HAIR, out: HAIR, dpr, whole };
  });
}
