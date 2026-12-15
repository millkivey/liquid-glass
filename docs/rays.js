// The drawing that explains everything: a slice through a pane of glass, the page under
// it, and what you see from above. The numbers come from the library's own optics.
import { profiles, slopeAt, bendAt } from './lib/optics.js';

const dpr = () => Math.min(2, window.devicePixelRatio || 1);

export class Rays {
  constructor(canvas, options = {}) {
    this.c = canvas; this.x = canvas.getContext('2d');
    this.o = { depth: 26, bezel: 30, gap: 16, ior: 1.5, profile: 'soft', ...options };
    this.at = null;                                           // where the pointer is, px from the left rim
    this.photo = new Image(); this.photo.src = options.photo; this.photo.onload = () => this.draw();
    new ResizeObserver(() => this.draw()).observe(canvas);
    const move = (e) => { const r = canvas.getBoundingClientRect(); this.at = e.clientX - r.left; this.draw(); };
    canvas.addEventListener('pointermove', move); canvas.addEventListener('pointerdown', move);
    document.addEventListener('lang', () => this.draw());
  }
  set(o) { Object.assign(this.o, o); this.draw(); }

  draw() {
    const { c, x, o } = this, W = c.clientWidth, H = c.clientHeight, k = dpr();
    if (!W) return;
    if (c.width !== Math.round(W * k) || c.height !== Math.round(H * k)) { c.width = Math.round(W * k); c.height = Math.round(H * k); }
    x.setTransform(k, 0, 0, k, 0, 0); x.clearRect(0, 0, W, H);

    const narrow = W < 560, ru = document.documentElement.lang === 'ru';
    const gw = Math.min(W * (narrow ? 0.82 : 0.66), 720), x0 = (W - gw) / 2, x1 = x0 + gw;      // the glass
    const zoom = narrow ? 2 : 3, bez = Math.min(o.bezel * zoom, gw / 2);                          // drawn larger than life
    const strip = Math.round(H * (narrow ? 0.13 : 0.14)), top = Math.round(H * 0.09), page = H - top - strip;
    const thick = o.depth * zoom, gap = o.gap * zoom, floor = page, under = floor - gap, at = (d) => under - profiles[o.profile](Math.min(1, Math.max(0, d) / bez)) * thick;
    const big = { ...o, depth: thick, gap, bezel: bez };
    const bend = (px) => { const l = px - x0, r = x1 - px; if (l <= 0 || r <= 0) return 0; return bendAt(l, big) - bendAt(r, big); };

    // the page below and the same page seen from above
    const pic = (y, map) => {
      x.save(); x.beginPath(); x.roundRect(x0 - (narrow ? 16 : 70), y, gw + (narrow ? 32 : 140), strip, 12); x.clip();
      const im = this.photo;
      if (im.naturalWidth) {
        const s = W / im.naturalWidth, sy = im.naturalHeight * 0.56, sh = strip / s;
        if (!map) x.drawImage(im, 0, sy, im.naturalWidth, sh, 0, y, W, strip);
        else for (let i = 0; i < W * k; i++) { const p = i / k, q = p + bend(p); x.drawImage(im, q / s, sy, Math.max(1, 1 / s / k), sh, p, y, 1 / k + 0.02, strip); }
      }
      x.restore();
    };
    pic(top, true); pic(page, false);

    // the glass
    x.beginPath(); x.moveTo(x0, under);
    for (let d = 0; d <= bez; d += 0.5) x.lineTo(x0 + d, at(d));
    x.lineTo(x1 - bez, under - thick);
    for (let d = bez; d >= 0; d -= 0.5) x.lineTo(x1 - d, at(d));
    x.lineTo(x1, under); x.closePath();
    const g = x.createLinearGradient(0, under - thick, 0, under); g.addColorStop(0, 'rgba(120,180,255,.30)'); g.addColorStop(1, 'rgba(120,180,255,.13)');
    x.fillStyle = g; x.fill(); x.strokeStyle = 'rgba(40,100,190,.55)'; x.lineWidth = 1.5; x.lineJoin = 'round'; x.stroke();

    // lines of sight: straight down, then bent towards the middle
    const ray = (px, hot) => {
      const inside = px > x0 && px < x1, d = Math.min(px - x0, x1 - px), y = inside ? at(d) : page, q = px + bend(px);
      x.beginPath(); x.moveTo(px, top + strip + 6); x.lineTo(px, y); if (inside) x.lineTo(q, page);
      x.strokeStyle = hot ? '#2f74e6' : 'rgba(29,29,31,.26)'; x.lineWidth = hot ? 2.5 : 1; x.stroke();
      if (!hot) return;
      if (inside && Math.abs(q - px) > 0.5) { x.setLineDash([3, 4]); x.beginPath(); x.moveTo(px, y); x.lineTo(px, page); x.strokeStyle = 'rgba(47,116,230,.6)'; x.lineWidth = 1.5; x.stroke(); x.setLineDash([]); }
      x.fillStyle = '#2f74e6'; for (const [a, b] of [[px, top + strip / 2], [q, page + strip / 2]]) { x.beginPath(); x.arc(a, b, 7, 0, 7); x.fill(); x.lineWidth = 2.5; x.strokeStyle = '#fff'; x.stroke(); }
    };
    const n = narrow ? 8 : 13;
    for (let i = 0; i <= n; i++) { const d = (bez * 1.08 * (i + 0.35)) / (n + 1); ray(x0 + d); ray(x1 - d); }
    const flat = gw - bez * 2, m = Math.max(0, Math.round(flat / (narrow ? 34 : 46)));
    for (let i = 1; i < m; i++) ray(x0 + bez + (flat * i) / m);

    const px = Math.min(x1 + 40, Math.max(x0 - 40, this.at ?? x0 + bez * 0.2)), go = bend(px) * Math.sign(W / 2 - px), s = Math.abs(go / zoom);
    ray(px, true);

    // words
    x.font = `500 ${narrow ? 13 : 15}px Inter, sans-serif`; x.textBaseline = 'middle'; x.fillStyle = '#6e6e73';
    if (!narrow) {
      x.textAlign = 'right'; const tx = x0 - 88;
      if (tx > 60) { x.fillText(ru ? 'что видно' : 'what you see', tx, top + strip / 2); x.fillText(ru ? 'стекло' : 'glass', tx, under - thick / 2); x.fillText(ru ? 'страница' : 'the page', tx, page + strip / 2); }
    }
    const say = s < 0.05 ? (ru ? 'прямо вниз' : 'straight down') : (ru ? `${s.toFixed(1)} px ${go > 0 ? 'внутрь' : 'наружу'}` : `${s.toFixed(1)} px ${go > 0 ? 'inwards' : 'outwards'}`);
    x.font = `600 ${narrow ? 13 : 15}px Inter, sans-serif`;
    const ty = (top + strip + under - thick) / 2 + 4, w = x.measureText(say).width, left = px < W / 2 && px - 14 - w > 6, bx = left ? px - 14 : px + 14;
    x.textAlign = left ? 'right' : 'left'; x.fillStyle = 'rgba(245,245,247,.92)'; x.fillRect(left ? bx - w - 4 : bx - 4, ty - 12, w + 8, 24); x.fillStyle = '#2f74e6'; x.fillText(say, bx, ty);
  }
}
