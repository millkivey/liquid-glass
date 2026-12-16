// The edge of the bar, seen through the drop. A drop that has lifted off reaches over the edge of its bar, and through a
// lens nothing is seen quite where it is: near the rim the edge is drawn into the drop. Where it comes in under the rim,
// at a slant, its colours part. It is a line and not a picture, so it needs no lens: it is worked out point by point and
// drawn as a path, and is sharp on every screen.
import { bendTable } from './optics.js';
import { boxField } from './field.js';
import { node, nextId } from './lens.js';
import { make } from './base.js';

const STEP = 3;                                    // px between the points, where the line is not straight
const NEAR = 6, DEEP = 16;                         // px from the rim: so far its colours part fully, and from there on not at all
const smooth = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
const ROUND = [5.8, 4.9, 4.2, 3.7, 3.3, 2.9, 2.4, 1.9, 1.1];      // px: the soft light in the edge of white glass, one stroke inside the other

/**
 * A lens says where it looks at every place. Here it is needed the other way round: what lies d px from the rim, how many
 * px further in is it seen? Four answers for every px; in between lies what is in between.
 */
export function pullOf(o) {
  const { at } = bendTable(o), list = []; let D = 0;
  for (let d = 0; D < o.bezel; d += 0.25) { while (D < o.bezel && D + at(D) < d) D += 0.05; list.push(D - d); }
  return (d) => { const i = Math.floor(d * 4), a = list[i]; return d < 0 || i >= list.length - 1 ? 0 : a + (list[i + 1] - a) * (d * 4 - i); };
}

export class Edge {
  /** veil: a layer of the bar that is cut to the outline of the drop. */
  constructor(veil) {
    this.skin = make('lg-skin', veil); this.wash = make('lg-wash', this.skin); this.id = nextId();
    this.soft = this.sheet(this.skin); this.lines = this.sheet(veil);
    this.X = []; this.Y = []; this.N = []; this.M = [];
  }
  // A page has rules for its own pictures, and these must not get any of that: what is said here is said in `style`.
  sheet(parent) { const el = node('svg', { 'aria-hidden': 'true' }, parent); el.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;max-width:none;margin:0;padding:0;overflow:visible;display:block;transform:none;transition:none;animation:none'; return el; }
  line(parent, style) { const el = node('path', {}, parent); el.style.cssText = 'fill:none;stroke:none;stroke-linejoin:round;stroke-dasharray:none;transition:none;animation:none;' + style; return el; }

  /** Takes its look from the pane: the same colour, the same light. */
  fit({ o, b, tint }) {
    const S = o.scale || 1, { h, r } = b, key = [b.w, h, r, S, o.rim, o.shine, o.glow, o.shade, o.back, o.side].join();
    this.wash.style.background = tint.style.background; this.wash.style.setProperty('--lg-more', tint.style.getPropertyValue('--lg-more'));
    if (this.key === key) return; this.key = key; this.S = S;
    this.soft.replaceChildren(); this.lines.replaceChildren();
    // Light comes from above and leaves at the bottom. At the sides there is none.
    const g = node('linearGradient', { id: this.id, gradientUnits: 'userSpaceOnUse', x1: 0, x2: 0, y1: 0, y2: h }, node('defs', {}, this.lines));
    const stop = (y, v) => node('stop', { offset: y / h, 'stop-color': '#fff', 'stop-opacity': v.toFixed(3) }, g), steps = [0, 0.1, 0.22, 0.36, 0.52, 0.72, 1], lit = (t) => o.side + (1 - o.side) * (1 - t) ** 1.6;
    for (const t of steps) stop(t * r, lit(t)); for (const t of [...steps].reverse()) stop(h - t * r, lit(t) * o.back);
    const light = `stroke:url(#${this.id});`, glow = Math.min(1, o.glow), shine = Math.min(1, o.shine);
    let all = 0; this.strokes = [];
    if (glow) for (const e of ROUND) {
      const want = glow * Math.exp(-((Math.max(0, e - 1.1) / 2.8) ** 2)), a = 1 - (1 - want) / (1 - all); all = want;
      this.strokes.push(this.line(this.soft, `${light}stroke-opacity:${a.toFixed(3)};stroke-width:${(e * 2 * S).toFixed(2)}px`));
    }
    this.hair = this.line(this.lines, `stroke:#000;stroke-opacity:${o.shade};stroke-width:${(1.1 * S).toFixed(2)}px`);
    const a = glow ? 0.55 : 0.4;
    this.hues = ['255,84,70', '96,226,255', '84,120,255', '255,208,72'].map((c) => this.line(this.lines, `fill:rgb(${c});fill-opacity:${a}`));
    this.thin = shine ? this.line(this.lines, `${light}stroke-opacity:${Math.min(1, shine * 1.6).toFixed(3)};stroke-width:${(1.15 * o.rim * S).toFixed(2)}px`) : null; this.at = 0.75 * o.rim * S;
  }

  /** The outline of the bar as points, with the way in at each of them. Far from the drop only as many as will do. */
  walk({ w, h, r }, d, step) {
    const { X, Y, N, M } = this, m = step + 1, L = d.x - m, R = d.x + d.w + m, T = d.y - m, B = d.y + d.h + m; let n = 0;
    const put = (x, y, nx, ny) => { X[n] = x; Y[n] = y; N[n] = nx; M[n++] = ny; };
    const run = (from, to, lo, hi, round, near, at) => {       // along a straight side, from one corner to the next
      at(from); const s = Math.sign(to - from);
      if (near) for (const [a, b] of [[lo, lo + m + round], [hi - m - round, hi]].slice(0, 2).sort((p, q) => s * (p[0] - q[0]))) {
        const k = Math.max(1, Math.ceil((b - a) / step));
        for (let i = 0; i <= k; i++) { const v = s > 0 ? a + ((b - a) * i) / k : b - ((b - a) * i) / k; if ((v - from) * s > 0 && (to - v) * s > 0) at(v); }
      }
      at(to);
    };
    const bow = (cx, cy, a) => {                               // a corner
      const near = cx + r > L && cx - r < R && cy + r > T && cy - r < B, k = near ? Math.max(2, Math.ceil((r * 1.571) / step)) : 3;
      for (let i = 1; i < k; i++) { const q = a + (Math.PI / 2) * (i / k), c = Math.cos(q), s = Math.sin(q); put(cx + c * r, cy + s * r, -c, -s); }
    };
    run(r, w - r, L, R, d.rx, T < 0 && B > 0, (x) => put(x, 0, 0, 1)); bow(w - r, r, -Math.PI / 2);
    run(r, h - r, T, B, d.ry, L < w && R > w, (y) => put(w, y, -1, 0)); bow(w - r, h - r, 0);
    run(w - r, r, L, R, d.rx, T < h && B > h, (x) => put(x, h, 0, -1)); bow(r, h - r, Math.PI / 2);
    run(h - r, r, T, B, d.ry, L < 0 && R > 0, (y) => put(0, y, 1, 0)); bow(r, r, Math.PI);
    return n;
  }

  /** drop: where it is in the bar, s: its lens, k: how far it is up, hue: px its colours part. */
  draw(pane, drop, s, scale, k, hue) {
    this.fit(pane);
    const { X, Y, N, M, skin } = this, n = this.walk(pane.b, drop, STEP * Math.sqrt(scale)), z = scale * s.z, sx = drop.w / s.W, sy = drop.h / s.H, cx = drop.x, cy = drop.y, q = { x: 0, y: 0 };
    const f = (v) => v.toFixed(2), out = { x: 0, y: 0, d: 0 };
    // Where a point is seen that lies `e` px inside the edge. `aside`: and how far along the rim its colour goes, px.
    const seen = (i, e, aside) => {
      const x = X[i] + N[i] * e, y = Y[i] + M[i] * e, d = boxField((x - cx) / sx, (y - cy) / sy, s.W, s.H, s.R, q), c = s.pull(d) * k;
      out.x = x + (q.x * c + q.y * aside) * sx; out.y = y + (q.y * c - q.x * aside) * sy; out.d = d; return out;
    };
    let edge = '', thin = ''; const P = new Float64Array(n * 2), D = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const p = seen(i, 0, 0); P[i * 2] = p.x; P[i * 2 + 1] = p.y; D[i] = p.d; edge += (i ? 'L' : 'M') + f(p.x) + ' ' + f(p.y);
      if (this.thin) { seen(i, this.at, 0); thin += (i ? 'L' : 'M') + f(out.x) + ' ' + f(out.y); }
    }
    edge += 'z'; skin.style.clipPath = `path("${edge}")`;
    for (const e of this.strokes) e.setAttribute('d', edge);
    this.hair.setAttribute('d', edge); this.thin?.setAttribute('d', thin + 'z');
    // Between the edge as it is seen in green and where it is seen in red and in blue lies one colour each
    const paths = ['', '', '', ''], a = hue * z;
    if (a > 0.05) for (const [way, o] of [[1, 0], [-1, 2]]) {
      let there = [], back = [], kind = -1;
      const end = () => { if (there.length > 1) paths[o + kind] += `M${there.join('L')}L${back.reverse().join('L')}z`; there = []; back = []; };
      for (let i = 0; i < n; i++) {
        if (D[i] < -STEP * 2 || D[i] > DEEP * z) { end(); continue; }
        const p = seen(i, 0, way * a * (1 - smooth((D[i] / z - NEAR) / (DEEP - NEAR)))), x = P[i * 2], y = P[i * 2 + 1], now = (p.x - x) * N[i] + (p.y - y) * M[i] > 0 ? 1 : 0;
        const here = f(x) + ' ' + f(y), off = f(p.x) + ' ' + f(p.y);
        if (now !== kind && there.length) { there.push(here); back.push(off); end(); }
        kind = now; there.push(here); back.push(off);
      }
      end();
    }
    this.hues.forEach((e, i) => e.setAttribute('d', paths[i]));
  }
}
