// Small things both pages need.
const { glass, config, play } = window.LiquidGlass;

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const ru = () => document.documentElement.lang === 'ru';
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const calm = matchMedia('(prefers-reduced-motion: reduce)');

/* ---- sound: on, unless the reader has switched it off ---- */
let loud = true; try { loud = localStorage.getItem('sound') !== 'off'; } catch { /* private mode */ }
const hear = () => {
  config.sound = loud ? 0.6 : 0; document.documentElement.classList.toggle('mute', !loud);
  for (const b of $$('[data-sound][aria-label]')) b.setAttribute('aria-pressed', loud);
};
hear();
addEventListener('click', (e) => {
  if (!e.target.closest?.('[data-sound]')) return;
  loud = !loud; try { localStorage.setItem('sound', loud ? 'on' : 'off'); } catch { /* private mode */ }
  hear(); if (loud) play('drop', { loud: 0.4 });
});

/** Lets an element be picked up, carried around its room and thrown. */
export function loose(el, room, moved) {
  let x = 0, y = 0, vx = 0, vy = 0, p = null, frame = 0, last = 0, limits;
  const put = () => {
    el.style.translate = `${x.toFixed(1)}px ${y.toFixed(1)}px`;
    glass.get(el)?.pose();                                              // where the glass is drawn on a picture, what is seen through it is drawn anew
    moved?.(x, y);
  };
  const measure = () => {
    const a = room.getBoundingClientRect(), b = el.getBoundingClientRect(), m = 10;
    limits = [a.left - b.left + x + m, a.right - b.right + x - m, a.top - b.top + y + m, a.bottom - b.bottom + y - m];
  };
  const bump = (v) => { if (Math.abs(v) > 150) play('drop', { loud: Math.min(0.3, Math.abs(v) / 4000), pitch: 0.8 }); };      // large drops sound lower
  const slide = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016), f = Math.exp(-3.2 * dt);
    last = now; vx *= f; vy *= f; x += vx * dt; y += vy * dt;
    if (x < limits[0] || x > limits[1]) { bump(vx); x = clamp(x, limits[0], limits[1]); vx *= -0.45; }
    if (y < limits[2] || y > limits[3]) { bump(vy); y = clamp(y, limits[2], limits[3]); vy *= -0.45; }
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
