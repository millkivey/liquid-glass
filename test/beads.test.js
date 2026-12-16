import test from 'node:test';
import assert from 'node:assert/strict';
import { cutUp, Beads } from '../src/beads.js';
import { run } from '../src/portions.js';

// two strokes 40 px thick that meet: an L with round ends, 220 x 180
const arm = (x, y, x0, y0, x1, y1) => { const dx = x1 - x0, dy = y1 - y0, t = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy))); return 20 - Math.hypot(x - x0 - dx * t, y - y0 - dy * t); };
const depth = (x, y) => Math.max(arm(x, y, 40, 30, 40, 150), arm(x, y, 40, 150, 180, 150)), W = 220, H = 180, DEEP = 20;
const cut = run(cutUp(depth, W, H, DEEP));

test('the shares of all beads add up to one everywhere inside the letters', () => {
  for (let x = 25; x < 195; x += 7) for (let y = 15; y < 168; y += 7) {
    const d = depth(x, y); if (d < 2) continue;
    const c = Math.min(1, d / DEEP), own = cut.soft * Math.max(0.3, Math.sqrt(c / (2 - c)));
    const s = cut.sum[Math.min(cut.H - 1, Math.floor((y / H) * cut.H)) * cut.W + Math.min(cut.W - 1, Math.floor((x / W) * cut.W))];
    const all = cut.seeds.reduce((a, b) => a + Math.exp(-own * ((b.x - x) ** 2 + (b.y - y) ** 2) - s), 0);
    assert.ok(Math.abs(all - 1) < 0.2, `${all.toFixed(3)} at ${x},${y}`);      // the grid is coarse
  }
});

test('together the beads have as much glass as the letters', () => {
  let area = 0; for (let x = 0.5; x < W; x++) for (let y = 0.5; y < H; y++) if (depth(x, y) > 0) area++;
  const beads = cut.seeds.reduce((a, b) => a + Math.PI * b.r * b.r, 0);
  assert.ok(Math.abs(beads / area - 1) < 0.03, `${beads} of ${area}`);
});

test('the same word is always cut in the same way', () => {
  assert.deepEqual(run(cutUp(depth, W, H, DEEP)).seeds, cut.seeds);
});

const room = { x: -100, y: -100, w: W + 200, h: H + 200 };
for (const [how, go] of [['struck', (b) => b.burst(60, 120, 160, 700)], ['swept aside', (b) => b.sweep(0, 100, 200, 140, 1500, 300, 20)], ['scattered', (b) => b.scatter()]]) {
  test(`${how}, every bead leaves, stays in the room and comes home`, () => {
    const b = new Beads(cut.seeds, 130, room); go(b);
    assert.ok(b.list.some((p) => p.out)); let t = 0;
    while (b.step(1 / 60)) {
      t += 1 / 60; assert.ok(t < 6, 'still on the way after 6 s');
      for (const p of b.list) assert.ok(p.x > room.x - 20 && p.x < room.x + room.w + 20 && p.y > room.y - 20 && p.y < room.y + room.h + 20 && Number.isFinite(p.m + p.a + p.b));
    }
    for (const p of b.list) assert.deepEqual([p.x, p.y, p.m], [p.hx, p.hy, 0]);
  });
}

test('drops move the same at 30 and at 120 frames a second', () => {
  const end = (fps) => { const b = new Beads(cut.seeds, 130, room); b.burst(60, 120, 160, 700); for (let i = 0; i < fps / 2; i++) b.step(1 / fps); return b.list; };
  const a = end(30), c = end(120);
  a.forEach((p, i) => assert.ok(Math.hypot(p.x - c[i].x, p.y - c[i].y) < 1.5));
});
