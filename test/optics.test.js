import test from 'node:test';
import assert from 'node:assert/strict';
import { profiles, slopeAt, bendAt, bendTable } from '../src/optics.js';
import { boxField, maskField, smooth } from '../src/field.js';
import { Spring } from '../src/spring.js';

const o = { bezel: 20, depth: 26, gap: 14, ior: 1.5, profile: 'soft' };

test('every profile climbs from the rim to the flat top', () => {
  for (const [name, h] of Object.entries(profiles)) {
    if (name === 'lip') continue;                                                 // the one that is turned up, see below
    assert.ok(Math.abs(h(0)) < 1e-9, name); assert.ok(Math.abs(h(1) - 1) < 1e-9, name);
    for (let t = 0; t < 1; t += 0.05) assert.ok(h(t + 0.05) >= h(t), `${name} at ${t}`);
  }
});

test('the bend obeys Snell: none through air, none on the flat top, more through denser glass', () => {
  assert.ok(Math.abs(bendAt(3, { ...o, ior: 1 })) < 1e-9);
  assert.equal(bendAt(20, o), 0); assert.equal(bendAt(200, o), 0);
  assert.ok(bendAt(4, { ...o, ior: 1.33 }) < bendAt(4, o)); assert.ok(bendAt(4, o) < bendAt(4, { ...o, ior: 2.4 }));
});

test('a saucer looks outwards, but never past its own rim, and straight down in the middle', () => {
  const lip = { bezel: 22, depth: 23, gap: 8, ior: 1.5, profile: 'lip' }, t = bendTable(lip);
  for (let d = 0; d < 22; d += 0.5) { const b = bendAt(d, lip); assert.ok(b <= 1e-9 && d + b > -0.05, String(d)); }
  assert.ok(Math.abs(bendAt(0, lip)) < 0.01 && bendAt(7, lip) < -3); assert.equal(bendAt(22, lip), 0); assert.equal(t.out < 0.05, true);
  for (const p of [0.05, 0.25, 0.42]) assert.ok(Math.abs(profiles.lip(p - 1e-6) - profiles.lip(p + 1e-6)) < 1e-4, 'its parts meet at ' + p);
});

test('a 45 degree slope bends exactly as the textbook says', () => {
  // find the depth at which the round profile is 45 degrees steep, then check sin(a) = n sin(b)
  const r = { ...o, profile: 'round', depth: 20 };
  let d = 0.01; while (slopeAt(d, r) > 1) d += 0.001;
  const a = Math.PI / 4, b = Math.asin(Math.sin(a) / 1.5), height = profiles.round(d / 20) * 20 + 14;
  assert.ok(Math.abs(bendAt(d, r) - height * Math.tan(a - b)) < 0.02);
});

test('the table agrees with the formula', () => {
  const t = bendTable(o);
  for (const d of [1, 2.5, 7, 12.5, 19]) assert.ok(Math.abs(t.at(d) - bendAt(d, o)) < 0.6, String(d));
  assert.equal(t.at(25), 0);
});

test('distance to a rounded box', () => {
  const n = { x: 0, y: 0 };
  assert.equal(boxField(50, 20, 100, 40, 10, n), 20);
  assert.equal(boxField(50, 3, 100, 40, 10, n), 3); assert.deepEqual([n.x, n.y], [0, 1]);
  assert.equal(boxField(2, 20, 100, 40, 10, n), 2); assert.deepEqual([n.x, n.y], [1, 0]);
  assert.ok(boxField(0.5, 0.5, 100, 40, 10, n) < 0);                              // outside the corner
  assert.ok(n.x > 0 && n.y > 0 && Math.abs(Math.hypot(n.x, n.y) - 1) < 1e-9);
});

test('distance inside any mask matches the box formula', () => {
  const w = 60, h = 40, m = new Uint8ClampedArray(w * h);
  for (let y = 5; y < 35; y++) for (let x = 5; x < 55; x++) m[y * w + x] = 255;
  const d = maskField(m, w, h);
  assert.equal(d[20 * w + 5], 1); assert.equal(d[20 * w + 9], 5); assert.equal(d[20 * w + 30], 15); assert.equal(d[0], 0);
  const s = smooth(d, w, h, 3); let a = 0, b = 0; for (let i = 0; i < d.length; i++) { a += d[i]; b += s[i]; }
  assert.ok(Math.abs(a - b) / a < 0.01);                                          // a blur moves height, it does not lose it
});

test('a spring does not care about the frame rate', () => {
  const run = (dt) => { const s = new Spring(0); s.to = 100; for (let t = 0; t < 0.3 - 1e-9; t += dt) s.step(dt, 20, 0.7); return s; };
  const a = run(1 / 240), b = run(1 / 30), c = run(0.1);
  assert.ok(Math.abs(a.x - b.x) < 1e-6 && Math.abs(a.x - c.x) < 1e-6 && Math.abs(a.v - b.v) < 1e-4);
});

test('a spring can be turned round in flight and still settles', () => {
  const s = new Spring(0); s.to = 100; s.step(0.1, 20, 0.7); const v = s.v; s.to = -50; s.step(1e-6, 20, 0.7);
  assert.ok(Math.abs(s.v - v) < 1); for (let i = 0; i < 200; i++) s.step(1 / 60, 20, 0.7);
  assert.ok(s.still() && Math.abs(s.x + 50) < 0.05);
});
