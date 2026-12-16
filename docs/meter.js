// …/glass/?fps: how many pictures a second this device manages, section by section. Something may be slow on a telephone
// that nobody else has at hand, and a screenshot of this plate tells where.
import { $$ } from './ui.js';

const { config } = window.LiquidGlass;

export function meter() {
  const box = document.createElement('pre'), parts = $$('section[id]'), by = new Map(parts.map((p) => [p.id, { n: 0, ms: 0, worst: 0 }]));
  box.className = 'meter'; document.body.append(box);
  let here = parts[0].id, last = 0, told = 0;
  const middle = new IntersectionObserver((list) => { for (const e of list) if (e.isIntersecting) { here = e.target.id; last = 0; } }, { rootMargin: '-50% 0px' });
  parts.forEach((p) => middle.observe(p));
  document.addEventListener('visibilitychange', () => { last = 0; });
  requestAnimationFrame(function next(now) {
    requestAnimationFrame(next);
    const it = by.get(here), gap = now - last, first = !last; last = now; if (first) return;
    it.n++; it.ms += gap; it.worst = Math.max(it.worst, gap);
    if (now - told < 500) return; told = now;
    const browser = /(Version|CriOS|FxiOS|Firefox|Chrome)\/\d+/.exec(navigator.userAgent)?.[0] || '';
    box.textContent = [`${config.engine}, ${$$('.lg-bed').length} canvases, ${innerWidth}×${innerHeight} ×${devicePixelRatio} ${browser}`, 'section     fps  longest']
      .concat([...by].filter(([, v]) => v.n > 9).map(([id, v]) => id.padEnd(10) + String(Math.round((1000 * v.n) / v.ms)).padStart(5) + String(Math.round(v.worst)).padStart(6) + ' ms')).join('\n');
  });
}
