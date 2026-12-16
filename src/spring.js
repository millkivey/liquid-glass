// Springs. Everything that moves here is a spring, because a spring can be
// interrupted at any moment and still carry on smoothly from where it is.
import { config } from './base.js';

export class Spring {
  constructor(x = 0) { this.x = x; this.to = x; this.v = 0; }

  /**
   * The exact answer for a damped spring after `dt` seconds, so the result does not
   * depend on the frame rate. `speed` is in radians per second (12 slow, 30 snappy),
   * `damp` is 1 for a spring that never overshoots and less for a bouncy one.
   */
  step(dt, speed, damp) {
    const z = Math.min(damp, 0.9999), k = z * speed, w = speed * Math.sqrt(1 - z * z);
    const a = this.x - this.to, b = (this.v + k * a) / w;
    const e = Math.exp(-k * dt), c = Math.cos(w * dt), s = Math.sin(w * dt);
    this.x = this.to + e * (a * c + b * s);
    this.v = e * ((b * w - a * k) * c - (a * w + b * k) * s);
    return this.x;
  }

  jump(x) { this.x = this.to = x; this.v = 0; }
  still(near = 0.05) { return Math.abs(this.x - this.to) < near && Math.abs(this.v) < near * 20; }
}

const running = new Set(), asked = new Set();
let frame = 0, last = 0;

function tick(now) {
  const dt = (last ? Math.max(0.001, Math.min(0.05, (now - last) / 1000)) : 1 / 60) * config.speed;      // never zero: speeds are divided by it
  last = now; frame = 0;
  // it has come to rest, unless somebody asked for more while it was being drawn
  running.forEach((task) => { asked.delete(task); if (!task.tick(dt) && !asked.has(task)) running.delete(task); });
  if (!running.size) last = 0; else if (!frame) frame = requestAnimationFrame(tick);      // a task may have asked for the next frame already
}

/** Calls task.tick(dt) every frame until it returns false. One loop for the whole page. */
export function animate(task) {
  running.add(task); asked.add(task);
  if (!frame) frame = requestAnimationFrame(tick);
}
export const stop = (task) => { running.delete(task); asked.delete(task); };
export const moving = () => running.size > 0;

export const calm = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
