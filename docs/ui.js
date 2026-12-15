// Small things both pages need.
const { glass, config } = window.LiquidGlass;

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const ru = () => document.documentElement.lang === 'ru';
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const calm = matchMedia('(prefers-reduced-motion: reduce)');

/** Lets an element be picked up, carried around its room and thrown. */
export function loose(el, room, moved) {
  let x = 0, y = 0, vx = 0, vy = 0, p = null, frame = 0, last = 0, limits;
  const put = () => {
    el.style.translate = `${x.toFixed(1)}px ${y.toFixed(1)}px`;
    if (config.engine === 'copy') glass.get(el)?.refresh();              // Safari, Firefox: the copy under the glass moves along
    moved?.(x, y);
  };
  const measure = () => {
    const a = room.getBoundingClientRect(), b = el.getBoundingClientRect(), m = 10;
    limits = [a.left - b.left + x + m, a.right - b.right + x - m, a.top - b.top + y + m, a.bottom - b.bottom + y - m];
  };
  const slide = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016), f = Math.exp(-3.2 * dt);
    last = now; vx *= f; vy *= f; x += vx * dt; y += vy * dt;
    if (x < limits[0] || x > limits[1]) { x = clamp(x, limits[0], limits[1]); vx *= -0.45; }
    if (y < limits[2] || y > limits[3]) { y = clamp(y, limits[2], limits[3]); vy *= -0.45; }
    put();
    if (Math.hypot(vx, vy) > 6 && !p) frame = requestAnimationFrame(slide);
  };
  el.addEventListener('pointerdown', (e) => {
    cancelAnimationFrame(frame); measure(); vx = vy = 0;
    p = { id: e.pointerId, dx: e.clientX - x, dy: e.clientY - y, t: e.timeStamp };
    el.setPointerCapture(e.pointerId);
  });
  el.addEventListener('pointermove', (e) => {
    if (!p || e.pointerId !== p.id) return;
    const nx = clamp(e.clientX - p.dx, limits[0], limits[1]), ny = clamp(e.clientY - p.dy, limits[2], limits[3]), dt = Math.max(1, e.timeStamp - p.t) / 1000;
    vx = vx * 0.6 + ((nx - x) / dt) * 0.4; vy = vy * 0.6 + ((ny - y) / dt) * 0.4;
    x = nx; y = ny; p.t = e.timeStamp; put();
  });
  const up = (e) => {
    if (!p || e.pointerId !== p.id) return;
    if (e.timeStamp - p.t > 80) vx = vy = 0;
    const v = Math.hypot(vx, vy), most = 2600; if (v > most) { vx *= most / v; vy *= most / v; }
    p = null; last = performance.now();
    if (!calm.matches) frame = requestAnimationFrame(slide);
  };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  addEventListener('resize', () => { x = y = 0; put(); });
}

/** Copy buttons next to blocks of code. */
export function copyButtons() {
  for (const b of $$('.copy')) b.addEventListener('click', async () => {
    const label = $$('span', b), was = label.map((l) => l.textContent);
    try { await navigator.clipboard.writeText(b.parentElement.querySelector('code').textContent); } catch { return; }
    label.forEach((l) => { l.textContent = l.lang === 'ru' ? 'Готово' : 'Copied'; });
    setTimeout(() => label.forEach((l, i) => { l.textContent = was[i]; }), 1400);
  });
}
