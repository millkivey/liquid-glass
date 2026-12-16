// Mercury. A word is cut into beads, and every bead remembers its place in the letters.
// Struck, beads come loose, turn into drops, roll about and stick together; after a while
// each one finds its way home and flows back into the shape it was cut from.
// Pure maths, no DOM.

const TICK = 1 / 120;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/**
 * Cuts the letters into beads. `depth(x, y)` is how deep inside a letter a point is (px, below zero
 * outside), `deep` is the greatest depth there is. Every bead is the part of the letters that lies
 * nearest to its seed. The borders are soft: at any point the shares of all beads add up to one.
 * That is why they give exactly the letters again when they lie side by side.
 * Towards the rim the borders get softer still, and so a bead that is pulled out has round ends.
 * In portions, see portions.js.
 */
export function* cutUp(depth, w, h, deep) {
  const gap = deep * 1.95, soft = 10 / (gap * gap), step = Math.max(1, deep / 7), edge = gap * 2, across = Math.ceil(w / edge) + 2, cells = new Map(), seeds = [];
  const near = (x, y, fn) => { const c = Math.floor(x / edge), r = Math.floor(y / edge); for (let j = r - 1; j <= r + 1; j++) for (let i = c - 1; i <= c + 1; i++) cells.get(j * across + i)?.forEach(fn); };
  // seeds lie along the middle of the strokes, the deepest places first; uneven distances make uneven beads
  const spots = [], noise = random(7);
  for (let y = step / 2; y < h; y += step) for (let x = step / 2; x < w; x += step) { const d = depth(x, y); if (d > deep * 0.22) spots.push([x, y, Math.round((d / deep) * 5) + noise()]); }
  yield;
  spots.sort((a, b) => b[2] - a[2]);
  yield;
  for (const [x, y] of spots) {
    const own = gap * (0.5 + 0.95 * noise()); let free = true;
    near(x, y, (s) => { if ((s.x - x) ** 2 + (s.y - y) ** 2 < own * own) free = false; });
    if (!free) continue;
    const s = { x, y, r: 0, reach: 0 }, key = Math.floor(y / edge) * across + Math.floor(x / edge);
    seeds.push(s); if (cells.has(key)) cells.get(key).push(s); else cells.set(key, [s]);
  }
  // the logarithm of the sum of all shares, on a coarse grid; on the way every bead learns how much glass it has
  const every = Math.max(1, deep / 9), W = Math.max(2, Math.ceil(w / every)), H = Math.max(2, Math.ceil(h / every)), sx = w / W, sy = h / H, sum = new Float32Array(W * H), far = new Float64Array(seeds.length);
  const hoods = new Map(), hood = (x, y) => { const key = Math.floor(y / edge) * across + Math.floor(x / edge); let l = hoods.get(key); if (!l) { l = []; near(x, y, (s) => l.push(s)); hoods.set(key, l); } return l; };
  for (let j = 0, n = 0; j < H; j++) {
    if (!(j & 7)) yield;
    const y = (j + 0.5) * sy; let list = null, until = -1;
    for (let i = 0; i < W; i++, n++) {
      const x = (i + 0.5) * sx, d = depth(x, y); if (d < -deep * 2.6) continue;
      if (x >= until) { list = hood(x, y); until = (Math.floor(x / edge) + 1) * edge; }
      const m = list.length; if (!m) continue;
      const c = Math.min(1, Math.max(0, d / deep)), own = soft * Math.max(0.3, Math.sqrt(c / (2 - c)));
      let best = Infinity, all = 0;
      for (let k = 0; k < m; k++) { const s = list[k], q = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y); far[k] = q; if (q < best) best = q; }
      for (let k = 0; k < m; k++) { const a = own * (far[k] - best); all += far[k] = a > 40 ? 0 : Math.exp(-a); }
      sum[n] = Math.log(all) - own * best;
      if (d > 0) for (let k = 0; k < m; k++) { const share = far[k] / all; if (share < 1e-6) continue; const s = list[k]; s.r += share * sx * sy; if (share > 0.03) s.reach = Math.max(s.reach, Math.hypot(s.x - x, s.y - y)); }
    }
  }
  for (const [n, s] of seeds.entries()) {
    if (!(n & 31)) yield;
    s.r = Math.sqrt(s.r / Math.PI);
    // what it hangs together with: the beads next to it with glass all the way in between
    s.next = seeds.flatMap((o, i) => (o !== s && Math.hypot(o.x - s.x, o.y - s.y) < gap * 1.7 && [0.3, 0.5, 0.7].every((t) => depth(s.x + (o.x - s.x) * t, s.y + (o.y - s.y) * t) > deep * 0.3) ? [i] : []));
  }
  return { seeds, soft, sum, W, H };
}

/** Always the same row of "random" numbers: the same word breaks up in the same way. */
function random(a) { return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export class Beads {
  /** `size` is the height of the letters, every speed is measured in it. `room`: { x, y, w, h }, where they may roll. */
  constructor(seeds, size, room) {
    this.size = size; this.room = room; this.dice = random(99);
    this.loose = []; this.home = [];                           // who has left the letters and who has come back since somebody last looked, see voice.js
    // m: 0 is a piece of a letter, 1 is a drop. a, b: how it is drawn out, along the axes and along the diagonals
    this.list = seeds.map((s) => ({ ...s, hx: s.x, hy: s.y, vx: 0, vy: 0, m: 0, mv: 0, a: 0, av: 0, b: 0, bv: 0, out: false, still: true, age: 0, wait: 0, call: 1, turn: this.dice() * 1.4 - 0.7 }));
  }

  loosen(b, wait) { if (!b.out) this.loose.push(b); b.out = true; b.still = false; b.age = 0; b.call = 0; b.wait = wait ?? 0.65 + 0.8 * this.dice(); }

  /** Something sweeps from (x0, y0) to (x1, y1), at (vx, vy) px/s, and takes along what it meets. */
  sweep(x0, y0, x1, y1, vx, vy, reach) {
    const { size, dice } = this, dx = x1 - x0, dy = y1 - y0, long = dx * dx + dy * dy || 1e-6, speed = Math.hypot(vx, vy); if (speed < size * 0.3) return;
    for (const b of this.list) {
      const t = clamp(((b.x - x0) * dx + (b.y - y0) * dy) / long, 0, 1), nx = b.x - x0 - dx * t, ny = b.y - y0 - dy * t, d = Math.hypot(nx, ny) || 1e-6, lim = reach + b.r * 0.6;
      if (d > lim * 2) continue;
      if (d > lim) { if (!b.out) { b.mv += 0.5 * (2 - d / lim); b.still = false; } continue; }       // the rest of the letter only shivers
      const push = Math.min(size * 4.6, speed * 0.6 + size * 0.7) * (1.1 - (0.6 * d) / lim) * (0.7 + 0.6 * dice()), side = dice() - 0.5;
      const ux = (vx / speed) * 0.9 + (nx / d) * 0.75 - (vy / speed) * side, uy = (vy / speed) * 0.9 + (ny / d) * 0.75 + (vx / speed) * side, u = Math.hypot(ux, uy) || 1;
      b.vx += ((ux / u) * push - b.vx) * 0.65; b.vy += ((uy / u) * push - b.vy) * 0.65; this.loosen(b);
    }
  }

  /** A tap: everything within `reach` flies apart. */
  burst(x, y, reach, speed) {
    for (const b of this.list) {
      const dx = b.x - x, dy = b.y - y, d = Math.hypot(dx, dy) || 1e-6; if (d > reach) continue;
      const v = speed * (1 - d / reach) ** 0.6 * (0.45 + 0.9 * this.dice()), t = Math.atan2(dy, dx) + (this.dice() - 0.5) * 0.9;
      b.vx += Math.cos(t) * v; b.vy += Math.sin(t) * v; this.loosen(b);
    }
  }

  /** Starts with everything spread out, on its way home. */
  scatter() {
    const { room, size, dice } = this, w = Math.max(...this.list.map((b) => b.hx));
    for (const b of this.list) {
      const t = dice() * Math.PI * 2, far = size * (0.5 + 0.9 * dice());
      b.x = clamp(b.hx + Math.cos(t) * far, room.x + b.r, room.x + room.w - b.r); b.y = clamp(b.hy + Math.sin(t) * far, room.y + b.r, room.y + room.h - b.r);
      b.vx = b.vy = 0; b.m = 1; b.mv = 0; this.loosen(b, (b.hx / w) * 0.35 + 0.2 * dice());
    }
  }

  /** Moves everything on by dt seconds. Returns false once every bead is back in its place. */
  step(dt) {
    const n = Math.max(1, Math.ceil(dt / TICK - 1e-6)); let busy = false;
    for (let i = 0; i < n; i++) busy = this.tick(dt / n);
    return busy;
  }

  tick(dt) {
    const { size, room } = this, loose = this.list.filter((b) => b.out && b.call < 1); let busy = false;
    for (let i = 0; i < loose.length; i++) for (let j = i + 1; j < loose.length; j++) this.meet(loose[i], loose[j], dt);
    for (const b of this.list) {
      // a piece that has lost its neighbours draws itself together at the break
      let gone = 0; if (!b.out) { for (const i of b.next) if (this.list[i].out) gone++; if (gone) b.still = false; }
      if (b.still) continue;
      busy = true;
      const dx = b.hx - b.x, dy = b.hy - b.y, far = Math.hypot(dx, dy);
      if (b.out) {
        b.age += dt; const c = clamp((b.age - b.wait) / 0.6, 0, 1); b.call = c * c * (3 - 2 * c);
        const roll = Math.exp(-1.7 * (1 - b.call) * dt); b.vx *= roll; b.vy *= roll;
        // on the way home it does not fly straight, and it slows down before it arrives
        const v = Math.min(size * 4.2, far * 7.5), t = b.turn * Math.min(1, far / size), x = (dx * Math.cos(t) - dy * Math.sin(t)) / (far || 1), y = (dx * Math.sin(t) + dy * Math.cos(t)) / (far || 1), k = 1 - Math.exp(-11 * b.call * dt);
        b.vx += (x * v - b.vx) * k; b.vy += (y * v - b.vy) * k;
        if (b.call === 1 && far < b.r * 0.9) { b.out = false; this.home.push(b); }
        if ((b.x < room.x + b.r && b.vx < 0) || (b.x > room.x + room.w - b.r && b.vx > 0)) b.vx *= -0.5;
        if ((b.y < room.y + b.r && b.vy < 0) || (b.y > room.y + room.h - b.r && b.vy > 0)) b.vy *= -0.5;
      } else { b.vx += (dx * 190 - b.vx * 25) * dt; b.vy += (dy * 190 - b.vy * 25) * dt; }
      b.x += b.vx * dt; b.y += b.vy * dt;
      // surface tension pulls a loose piece round, and lets it fill its corner of the letter again
      const to = b.out ? 1 : gone ? (0.72 * gone) / b.next.length : 0, w = b.out ? 17 : 13;
      b.mv += ((to - b.m) * w * w - b.mv * w * (b.out ? 1 : 0.85)) * dt; b.m += b.mv * dt;
      // speed draws it out; when the speed changes it goes on quivering for a moment
      const s = Math.hypot(b.vx, b.vy), e = (Math.min(0.3, s / (size * 13)) * clamp(b.m, 0, 1)) / (s * s || 1);
      b.av += ((e * (b.vx * b.vx - b.vy * b.vy) - b.a) * 520 - b.av * 13) * dt; b.bv += ((e * 2 * b.vx * b.vy - b.b) * 520 - b.bv * 13) * dt;
      b.a = clamp(b.a + b.av * dt, -0.45, 0.45); b.b = clamp(b.b + b.bv * dt, -0.45, 0.45);
      if (!b.out && !gone && far < 0.04 && s < 1.5 && Math.abs(b.m) < 0.003 && Math.abs(b.mv) < 0.05 && Math.abs(b.a) + Math.abs(b.b) < 0.003) { b.still = true; b.x = b.hx; b.y = b.hy; b.vx = b.vy = b.m = b.mv = b.a = b.av = b.b = b.bv = 0; }
    }
    return busy;
  }

  /** Two drops side by side: they cling to each other, but there is no room for both in one place. */
  meet(p, q, dt) {
    const dx = q.x - p.x, dy = q.y - p.y, both = p.r + q.r, d = Math.hypot(dx, dy) || 1e-6, gap = d / both; if (gap > 1.3) return;
    const nx = dx / d, ny = dy / d, P = p.r * p.r, Q = q.r * q.r, free = (1 - p.call) * (1 - q.call), meet = (q.vx - p.vx) * nx + (q.vy - p.vy) * ny;
    const f = (this.size * (gap < 0.92 ? (0.92 - gap) * 90 : (0.92 - gap) * 15) - meet * (gap < 1.05 ? 7 : 2)) * free * dt, a = (f * Q) / (P + Q), b = (f * P) / (P + Q);
    p.vx -= nx * a; p.vy -= ny * a; q.vx += nx * b; q.vy += ny * b;
    if (meet < 0 && gap < 1) { const s = (meet / this.size) * 14 * free * dt * 10, c2 = nx * nx - ny * ny, s2 = 2 * nx * ny; for (const o of [p, q]) { o.av += c2 * s; o.bv += s2 * s; } }
  }
}
