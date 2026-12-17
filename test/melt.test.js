// The button that turns into a menu, as geometry: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { away, between, joined, outline, round, trace } from '../src/melt.js';

const A = { x: 140, y: 30, w: 42, h: 42, r: 21 }, B = { x: 80, y: 84, w: 166, h: 148, r: 24 };
const close = (a, b, eps, what) => assert.ok(Math.abs(a - b) <= eps, `${what || 'value'}: ${a} is not ${b} ± ${eps}`);
const area = (p) => Math.abs(p.reduce((s, [x, y], i) => { const [X, Y] = p[(i + 1) % p.length]; return s + x * Y - X * y; }, 0)) / 2;

test('how far a point lies from a piece, and which way is out', () => {
  const n = { x: 0, y: 0 };
  close(away(140, 30, A, n), -21, 1e-9, 'the middle'); close(away(170, 30, A, n), 9, 1e-9, 'beside it'); assert.deepEqual([n.x, n.y], [1, 0]);
  close(away(B.x + 83 - 24 + 24 * Math.SQRT1_2, B.y + 74 - 24 + 24 * Math.SQRT1_2, B, n), 0, 1e-9, 'on a round corner'); close(n.x, Math.SQRT1_2, 1e-9); close(n.y, Math.SQRT1_2, 1e-9);
});

test('two pieces reach for each other only where they are near', () => {
  const n = { x: 0, y: 0 }, a = { x: 0, y: 0, w: 40, h: 40, r: 20 }, b = { x: 50, y: 0, w: 40, h: 40, r: 20 };
  close(joined(25, 0, a, b, 16, n), 5 - 4, 1e-9, 'in the gap there is a neck'); close(joined(-20, 0, a, b, 16, n), 0, 1e-9, 'on the far side nothing changes');
});

test('it begins as the button and ends as the menu', () => {
  const [a, b] = between(0, 0, 0, 0, A, B); assert.ok(a.w <= A.w && a.h <= A.h, 'the drop starts inside the button'); close(a.x, A.x, 1e-9); close(b.w, A.w, 1e-9); close(b.x, A.x, 1e-9);
  const [m] = between(1, 0, 0, 0, A, B); for (const k of ['x', 'y', 'w', 'h', 'r']) close(m[k], B[k], 1e-9, k);
});

test('all the way it is one piece: the outline goes round once and has no jumps', () => {
  for (const p of [0.02, 0.1, 0.25, 0.4, 0.6, 0.85, 0.99, 1.06]) for (const sag of [0, 0.12, 0.3]) {
    const [a, b, soft] = between(p, sag, 0.1, 1, A, B), list = outline(a, b, soft);
    assert.equal(list.length, 72);
    for (const [x, y, tx, ty] of list) { assert.ok([x, y, tx, ty].every(Number.isFinite), `p ${p}`); close(Math.hypot(tx, ty), 1, 1e-6, 'the way the rim runs'); close(joined(x, y, a, b, soft, { x: 0, y: 0 }), 0, 0.5, `p ${p} sag ${sag}: on the rim`); }
    const side = Math.max(a.w, a.h) + Math.max(b.w, b.h); list.forEach(([x, y], i) => { const [X, Y] = list[(i + 1) % 72]; assert.ok(Math.hypot(X - x, Y - y) < side * 0.35, `p ${p} sag ${sag}: a jump of ${Math.hypot(X - x, Y - y)}`); });
  }
});

test('it grows steadily', () => {
  let was = 0; for (let i = 1; i <= 20; i++) { const now = area(outline(...between(i / 20, 0, 0, 0, A, B))); assert.ok(now > was, `at ${i / 20}: ${now} after ${was}`); was = now; }
  close(was, B.w * B.h, B.w * B.h * 0.04, 'the size of the menu');
});

test('a menu that opens upwards is the same one upside down', () => {
  const up = { ...B, y: 2 * A.y - B.y }, [a, b] = between(0.4, 0.1, 0.1, 0.5, A, B), [c, d] = between(0.4, 0.1, 0.1, 0.5, A, up);
  close(a.y - A.y, A.y - c.y, 1e-9); close(b.y - A.y, A.y - d.y, 1e-9); close(a.w, c.w, 1e-9);
});

test('the outline is written as a path', () => {
  const list = outline(...between(0.5, 0, 0, 0, A, B)), p = trace(list, -10, -5);
  assert.match(p, /^M-?[\d.]+ -?[\d.]+(C(-?[\d.]+ ){5}-?[\d.]+){72}Z$/); const [x, y] = p.slice(1).split(/[ C]/).map(Number); close(x, list[0][0] - 10, 0.01); close(y, list[0][1] - 5, 0.01);
  assert.match(round(B), /^M[-\d. hva]+Z$/);
});
