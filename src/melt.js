// Two pieces of glass that run into one, as two drops of water do: a button and the menu it turns into, see menu.js.
// Pure maths, no DOM. A piece is { x, y, w, h, r }: its middle, its size, how round its corners are.

const mix = (a, b, t) => a + (b - a) * t, upto = (v) => Math.max(0, Math.min(1, v));

/** How far (px, y) lies from the rim of a piece, below zero inside. Puts into n which way is out. */
export function away(px, py, g, n) {
  const hw = g.w / 2, hh = g.h / 2, r = Math.min(g.r, hw, hh), dx = px - g.x, dy = py - g.y, sx = dx < 0 ? -1 : 1, sy = dy < 0 ? -1 : 1, ex = Math.abs(dx) - hw + r, ey = Math.abs(dy) - hh + r;
  if (ex > 0 && ey > 0) { const l = Math.hypot(ex, ey) || 1; n.x = (sx * ex) / l; n.y = (sy * ey) / l; return l - r; }
  if (ex > ey) { n.x = sx; n.y = 0; return ex - r; }
  n.x = 0; n.y = sy; return ey - r;
}

const na = { x: 0, y: 0 }, nb = { x: 0, y: 0 };
/**
 * The same for both together. Where they come nearer to each other than `soft` px, a neck grows between them: that is the
 * smooth minimum with a square in it. The shader in bed.js does the same.
 */
export function joined(px, py, a, b, soft, n) {
  const da = away(px, py, a, na), db = away(px, py, b, nb), t = soft > 0 ? Math.max(0, soft - Math.abs(da - db)) / soft : 0, part = da < db ? 1 - t / 2 : t / 2;
  n.x = na.x * part + nb.x * (1 - part); n.y = na.y * part + nb.y * (1 - part);
  return Math.min(da, db) - (t * t * soft) / 4;
}

/**
 * Half way between the button `a` and the menu `b`. p: 0 is the button, 1 the menu. A drop comes out of the middle of the
 * button and grows into the menu; that is the first piece. What is left of the button gets smaller and goes after it.
 * sag: how far the drop hangs, as a part of the way down. lift: how far the button is thrown up, in halves of its height.
 * full: how much rounder the drop gets by hanging. Returns both pieces and how far they reach for each other.
 */
export function between(p, sag, lift, full, a, b) {
  const t = Math.max(0, p), q = Math.min(1, t), R = Math.min(a.w, a.h) / 2, down = b.y < a.y ? -1 : 1, left = 1 - 0.34 * q, small = 0.85 * R;
  const w = mix(small, b.w, t), h = mix(small, b.h, t), y = mix(a.y, b.y, t), from = mix(a.y, b.y, 0.37 * q);
  const hang = Math.min(sag * Math.abs(b.y - a.y), Math.max(0, h / 2 - (y - from) * down));      // its upper end never gets out of the button
  return [
    { x: mix(a.x, b.x, t), y: y + hang * down, w, h, r: b.r + full * Math.abs(hang) },
    { x: mix(a.x, b.x, 0.37 * q), y: from + lift * R * down, w: a.w * left, h: a.h * left, r: a.r * left },
    upto(t / 0.05) * R * mix(1.2, 0.89, upto(t / 0.6)),
  ];
}

const RAYS = 72, n = { x: 0, y: 0 };
/**
 * The outline of both: points, each with the way the rim runs there. They are looked for from outside, along rays towards
 * the middle of the first piece.
 */
export function outline(a, b, soft) {
  const far = Math.hypot(a.w, a.h) / 2 + Math.hypot(a.x - b.x, a.y - b.y) + Math.hypot(b.w, b.h) / 2 + soft, list = [];
  for (let i = 0; i < RAYS; i++) {
    const t = (i / RAYS) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t); let d = far, x = a.x, y = a.y;
    for (let j = 0; j < 40; j++) { x = a.x + c * d; y = a.y + s * d; const e = joined(x, y, a, b, soft, n); d -= Math.max(e, 0); if (e < 0.02 || d <= 0) break; }
    const l = Math.hypot(n.x, n.y) || 1; list.push([x, y, -n.y / l, n.x / l]);      // the rim runs to the right of the way out
  }
  return list;
}

const f = (v) => v.toFixed(2);
/** Such an outline as an SVG path, moved by (ox, oy), and `wide` px wider to the left and to the right. Between two points it is an arc, as nearly as a curve can be one. */
export function trace(list, ox = 0, oy = 0, wide = 0) {
  if (wide) list = list.map(([x, y, tx, ty]) => [x + wide * ty, y, tx, ty]);
  let path = `M${f(list[0][0] + ox)} ${f(list[0][1] + oy)}`;
  for (let i = 0; i < list.length; i++) {
    const [x, y, tx, ty] = list[i], [X, Y, TX, TY] = list[(i + 1) % list.length], l = Math.hypot(X - x, Y - y), turn = Math.max(-0.95, Math.min(1, tx * TX + ty * TY)), k = (l * 2) / (3 * (1 + Math.sqrt((1 + turn) / 2)));
    path += `C${f(x + tx * k + ox)} ${f(y + ty * k + oy)} ${f(X - TX * k + ox)} ${f(Y - TY * k + oy)} ${f(X + ox)} ${f(Y + oy)}`;
  }
  return path + 'Z';
}

/** The outline of one piece alone. */
export function round(g, ox = 0, oy = 0) {
  const r = Math.min(g.r, g.w / 2, g.h / 2), x = g.x - g.w / 2 + ox, y = g.y - g.h / 2 + oy, w = f(g.w - 2 * r), h = f(g.h - 2 * r), R = f(r), arc = (dx, dy) => `a${R} ${R} 0 0 1 ${f(dx * r)} ${f(dy * r)}`;
  return `M${f(x + r)} ${f(y)}h${w}${arc(1, 1)}v${h}${arc(-1, 1)}h-${w}${arc(-1, -1)}v-${h}${arc(1, -1)}Z`;
}
