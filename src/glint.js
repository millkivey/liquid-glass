// The glint on a drop. Light that leaves glass at its edge comes out as a small piece of a rainbow. Two such pieces
// lie on the rim, opposite each other. They run along it while the drop travels and die away when it stands still.
import { boxField } from './field.js';
import { make } from './base.js';

/** How far along the rim of a box the point nearest to (x, y) lies: 0 at the left end of the top edge, then clockwise, 1 is once round. */
export function rimAt(x, y, w, h, r) {
  const a = w - 2 * r, b = h - 2 * r, q = (Math.PI / 2) * r, all = 2 * (a + b + 2 * q);
  const left = x < r, right = x > w - r, top = y < r, low = y > h - r, dx = left ? r - x : x - w + r, dy = top ? r - y : y - h + r;
  if (right && top) return (a + r * Math.atan2(dx, dy)) / all;
  if (right && low) return (a + q + b + r * Math.atan2(dy, dx)) / all;
  if (left && low) return (2 * a + 2 * q + b + r * Math.atan2(dx, dy)) / all;
  if (left && top) return (2 * a + 3 * q + 2 * b + r * Math.atan2(dy, dx)) / all;
  const near = Math.min(x, y, w - x, h - y);
  return (near === y ? x - r : near === w - x ? a + q + y - r : near === h - y ? a + 2 * q + b + w - r - x : 2 * a + 3 * q + b + h - r - y) / all;
}
/** The length of that rim, px. */
export const rimOf = (w, h, r) => 2 * (w + h) - (8 - 2 * Math.PI) * r;

const bow = [[255, 72, 132], [255, 138, 76], [255, 208, 70], [96, 222, 148], [58, 186, 255], [112, 118, 255], [196, 104, 255]];
const LONG = 0.62, N = 256;                                    // how much of its half of the rim a piece takes
const ink = new Uint8ClampedArray(N * 3), glow = new Float32Array(N);
for (let i = 0; i < N; i++) {
  const u = i / (N - 1), p = u * (bow.length - 1), j = Math.min(bow.length - 2, Math.floor(p));
  for (let c = 0; c < 3; c++) ink[i * 3 + c] = bow[j][c] + (bow[j + 1][c] - bow[j][c]) * (p - j);
  glow[i] = Math.sin(Math.PI * u) ** 1.3;
}

export class Glint {
  constructor(parent) { this.el = make('lg-glint', parent, 'canvas'); this.el.style.display = 'none'; }

  /** Gets ready for a drop of this size: which pixels lie on the rim, how far along it, and how much light each one gets. */
  fit(w, h, r, scale, dpr) {
    const W = Math.round(w * dpr), H = Math.round(h * dpr), key = [W, H, r, scale].join(); if (key === this.key) return;
    this.key = key; this.rim = rimOf(w, h, r); this.seen = 0;
    const c = this.el; c.width = W; c.height = H;
    this.pen = c.getContext('2d', { willReadFrequently: true }); this.img = this.pen.createImageData(W, H);
    const n = { x: 0, y: 0 }, list = [], deep = 8 * scale;
    for (let i = 0; i < W * H; i++) {
      const x = ((i % W) + 0.5) / dpr, y = (((i / W) | 0) + 0.5) / dpr, d = boxField(x, y, w, h, r, n); if (d < -0.5 || d > deep) continue;
      const e = d / scale, light = (0.92 * Math.exp(-(((e - 1) / 0.95) ** 2)) + 0.3 * Math.exp(-Math.max(0, e - 0.6) / 2.2)) * Math.min(1, d + 0.5);
      if (light > 0.01) list.push(i * 4, (rimAt(x, y, w, h, r) * 2) % 1, light * 255);
    }
    this.list = new Float32Array(list);
  }

  /** `at`: how far round the rim they have come, 1 is once round. `light`: 0..1. */
  draw(at, light) {
    const on = light > 0.01; if (!on && !this.seen) return;
    if (on !== !!this.seen) this.el.style.display = on ? '' : 'none';
    this.seen = on; if (!on) return;
    const { list, img } = this, p = img.data, from = (((at * 2) % 1) + 1) % 1;
    for (let k = 0; k < list.length; k += 3) {
      const i = list[k], u = (list[k + 1] - from + 1) % 1 / LONG;
      if (u >= 1) { p[i + 3] = 0; continue; }
      const j = (u * N) | 0; p[i] = ink[j * 3]; p[i + 1] = ink[j * 3 + 1]; p[i + 2] = ink[j * 3 + 2]; p[i + 3] = glow[j] * list[k + 2] * light;
    }
    this.pen.putImageData(img, 0, 0);
  }
}
