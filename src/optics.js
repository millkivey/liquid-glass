// The optics: what one vertical ray does when it meets the rounded edge of a piece of glass.
// Pure maths, no DOM, so it can be tested in Node and reused anywhere.

/**
 * Edge profiles. `t` runs from 0 (outer rim) to 1 (where the flat top begins),
 * the result is the height of the glass there, 1 being the height of the flat top.
 */
export const profiles = {
  /** A quarter of a circle. Crisp, reads as a solid bead of glass. */
  round: (t) => Math.sqrt(1 - (1 - t) ** 2),
  /** A quarter of a squircle. Melts into the flat top with no visible seam. */
  soft: (t) => (1 - (1 - t) ** 4) ** 0.25,
  /** A drop of water: steep at the rim, then a long gentle dome. */
  drop: (t) => 0.55 * Math.sqrt(1 - (1 - t) ** 2) + 0.45 * Math.sin((t * Math.PI) / 2),
  /**
   * A saucer: the rim stands a little higher than the middle. It slopes the other way, so it
   * bends light the other way. At the edge you see a strip of what lies around, stretched out.
   * The slope starts from nothing, is steepest between p and q, and dies away towards the middle.
   */
  lip: (t) => {
    const a = 0.05, p = 0.25, q = 0.42, tail = (1 - q) / 2.5, u = Math.max(0, (t - a) / (p - a));
    if (t > q) return 1 + 0.3 * tail * ((1 - t) / (1 - q)) ** 2.5;
    return 1 + 0.3 * (tail + (t > p ? q - t : q - p + (p - a) * (0.5 - u ** 3 + u ** 4 / 2)));
  },
};

/** Steepness of the surface (rise over run, both in px) at `d` px from the rim. */
export function slopeAt(d, { bezel, depth, profile }) {
  if (d >= bezel) return 0;
  const h = profiles[profile] || profiles.soft;
  const e = 1e-3;
  const t = Math.min(1 - e, Math.max(e, d / bezel));
  return ((h(t + e) - h(t - e)) / (2 * e)) * (depth / bezel);
}

/**
 * How far sideways (px, towards the inside; below zero means outside) the page is seen
 * through the glass at `d` px from the rim. Snell's law, nothing else:
 *
 *   sin(a) = ior * sin(b)
 *
 * `a` is the angle between the ray and the surface normal, `b` the angle after
 * the ray has entered the glass. It then travels down through the glass
 * (height at that point + `gap`) and lands `tan(a - b)` further in.
 */
export function bendAt(d, o) {
  if (d >= o.bezel) return 0;
  const h = profiles[o.profile] || profiles.soft;
  const a = Math.atan(slopeAt(d, o));
  const b = Math.asin(Math.sin(a) / o.ior);
  return (h(Math.max(0, d) / o.bezel) * o.depth + o.gap) * Math.tan(a - b);
}

/**
 * `bendAt` sampled every half pixel, plus the biggest value: the map needs both.
 * `out` is how far outside the rim the glass looks at most.
 */
export function bendTable(o) {
  const n = Math.max(2, Math.ceil(o.bezel * 2) + 1);
  const table = new Float32Array(n);
  let max = 0, out = 0;
  for (let i = 0; i < n; i++) {
    table[i] = bendAt(i / 2, o);
    max = Math.max(max, Math.abs(table[i])); out = Math.max(out, -table[i] - i / 2);
  }
  return { table, max, out, at: (d) => lerpTable(table, d * 2) };
}

function lerpTable(table, x) {
  if (x <= 0) return table[0];
  const i = Math.floor(x);
  if (i >= table.length - 1) return 0;
  return table[i] + (table[i + 1] - table[i]) * (x - i);
}
