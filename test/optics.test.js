import test from 'node:test';
import assert from 'node:assert/strict';
import { profiles, slopeAt, bendAt, bendTable } from '../src/optics.js';
import { pullOf } from '../src/edge.js';
import { boxField, outlineField, smooth } from '../src/field.js';
import { run } from '../src/portions.js';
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
  assert.ok(Math.abs(bendAt(0, lip)) < 0.05 && bendAt(7, lip) < -2); assert.equal(bendAt(22, lip), 0); assert.equal(t.out < 0.05, true);
  for (let d = 0.5; d < 22; d += 0.5) assert.ok(Math.abs(bendAt(d, lip) - bendAt(d - 0.5, lip)) < 0.45, 'no step anywhere, so no seam: ' + d);
});

test('what lies near the rim is seen further in, and the other way round it is the same lens', () => {
  for (const o of [{ bezel: 14, depth: 9, gap: 22, ior: 1.5, profile: 'lip' }, { bezel: 22, depth: 23, gap: 8, ior: 1.5, profile: 'lip' }]) {
    const pull = pullOf(o); assert.equal(pull(-3), 0); assert.equal(pull(o.bezel + 1), 0);
    for (let d = 0; d < o.bezel - 1; d += 0.3) { const seen = d + pull(d); assert.ok(pull(d) >= 0); if (seen < o.bezel - 0.5) assert.ok(Math.abs(seen + bendAt(seen, o) - d) < 0.25, `${d} is seen at ${seen}`); }
  }
});

test('a limit on the bend leaves the rest of the glass as it is', () => {
  const round = { bezel: 10, depth: 4, gap: 23, ior: 1.5, profile: 'round' }, all = bendTable(round), less = bendTable({ ...round, most: 9 });
  assert.ok(all.max > 12); assert.equal(less.max, 9); assert.equal(less.at(4), all.at(4));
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

test('distance to the outline of any picture: exact to a fraction of a pixel, inside and outside', () => {
  const w = 160, h = 120, f = (x, y) => { const r = Math.hypot(x - 80.3, y - 60.7); return Math.min(r - 30, 57 - r); }, shape = (hard) => Float32Array.from({ length: w * h }, (_, i) => 255 * Math.max(0, Math.min(1, f(i % w, (i / w) | 0) * hard + 0.5)));
  for (const [soft, mean, most] of [[1, 0.06, 0.4], [0.2, 0.06, 0.4], [1e3, 0.25, 0.8]]) {                // a crisp one, a blurred one, and one without any half tones
    const g = run(outlineField(shape(soft), w, h)); let sum = 0, n = 0;
    for (let i = 0; i < g.length; i++) { const d = f(i % w, (i / w) | 0); if (d > -14) { const e = Math.abs(g[i] - d); assert.ok(e < most, `${soft}: ${d} px from the rim, off by ${e}`); sum += e; n++; } }
    assert.ok(sum / n < mean, `${soft}: ${sum / n}`);
  }
  assert.ok([...run(outlineField(new Uint8ClampedArray(100), 10, 10))].every((v) => v < -10));                 // nothing there
});

test('distance inside a box matches the box formula, and a blur only moves height about', () => {
  const w = 60, h = 40, m = new Uint8ClampedArray(w * h);
  for (let y = 5; y < 35; y++) for (let x = 5; x < 55; x++) m[y * w + x] = 255;
  const d = run(outlineField(m, w, h)).map((v) => Math.max(0, v));
  assert.equal(d[20 * w + 5], 0.5); assert.equal(d[20 * w + 9], 4.5); assert.equal(d[20 * w + 30], 14.5); assert.equal(d[0], 0);
  const spread = (s) => { let a = 0, v = 0; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { a += s[y * w + x]; v += s[y * w + x] * (x - 29.5) ** 2; } return [a, v / a]; }, [was, wide] = spread(d); let last = wide;
  for (const r of [1, 1.5, 2, 2.4, 3]) {
    const [now, v] = spread(run(smooth(d, w, h, r))); assert.ok(Math.abs(now - was) / was < 0.01);             // a blur moves height, it does not lose it
    assert.ok(v > last + 0.3, `${r}`); last = v;                                                          // half a pixel more is half a pixel more
  }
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
