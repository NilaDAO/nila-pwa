// Split in two (11 Dec): where the node's equal-area cut runs (border/actions.py _halves), drawn on the map before
// Accept. The cut follows the field's own axis (11 Dec, executive decision): the long side of the smallest box around
// it, in metres (longitude scaled by cos(latitude)). 'h' Across: a line square to the long side, halving its length;
// 'v' Lengthwise: a line along the long side. The same steps as the node, so the line shown is the cut made.
const polys = (g) => (g?.type === 'Polygon' ? [g.coordinates] : g?.type === 'MultiPolygon' ? g.coordinates : []);

const ringArea = (r) => Math.abs(r.reduce((t, [x1, y1], i) => { const [x2, y2] = r[(i + 1) % r.length]; return t + x1 * y2 - x2 * y1; }, 0)) / 2;

// The part of a ring with coordinate k (0 = x, 1 = y) below `at` (Sutherland–Hodgman against one line).
function clipBelow(ring, k, at) {
  const out = [];
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i]; const b = ring[(i + 1) % ring.length];
    const ina = a[k] <= at; const inb = b[k] <= at;
    if (ina) out.push(a);
    if (ina !== inb) {
      const t = (at - a[k]) / (b[k] - a[k]);
      out.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]);
    }
  }
  return out;
}

const areaBelow = (ps, k, at) => ps.reduce((t, p) => t + p.reduce((u, ring, j) => u + (j ? -1 : 1) * ringArea(clipBelow(ring, k, at)), 0), 0);
const rot = ([x, y], a) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];

/** The long side's angle (radians, in the scaled plane): of every outer edge's direction, the one whose box is the
 *  smallest; then the box's longer side. */
export function axisAngle(pts) {
  let best = null;
  for (let i = 0; i + 1 < pts.length; i++) {
    const [x1, y1] = pts[i]; const [x2, y2] = pts[i + 1];
    if (x1 === x2 && y1 === y2) continue;
    const a = Math.atan2(y2 - y1, x2 - x1);
    const r = pts.map((p) => rot(p, -a));
    const w = Math.max(...r.map((p) => p[0])) - Math.min(...r.map((p) => p[0]));
    const h = Math.max(...r.map((p) => p[1])) - Math.min(...r.map((p) => p[1]));
    if (!best || w * h < best.area - 1e-12) best = { area: w * h, a: w >= h ? a : a + Math.PI / 2 };
  }
  return best ? best.a : 0;
}

/** The cut line [[lng, lat], [lng, lat]] across the shape, or null. */
export function cutLine(geometry, how) {
  const ps0 = polys(geometry);
  if (!ps0.length || (how !== 'v' && how !== 'h')) return null;
  const all = ps0.flatMap((p) => p[0]);
  const lat0 = all.reduce((t, p) => t + p[1], 0) / all.length;
  const kx = Math.cos((lat0 * Math.PI) / 180);
  const outer = ps0.reduce((b, p) => (ringArea(p[0]) > ringArea(b[0]) ? p : b))[0].map(([x, y]) => [x * kx, y]);
  const a = axisAngle(outer);
  // Into the field's frame: x along the long side.
  const ps = ps0.map((p) => p.map((ring) => ring.map(([x, y]) => rot([x * kx, y], -a))));
  const pts = ps.flatMap((p) => p[0]);
  const k = how === 'h' ? 0 : 1;
  const lo0 = Math.min(...pts.map((p) => p[k])); const hi0 = Math.max(...pts.map((p) => p[k]));
  const half = ps.reduce((t, p) => t + p.reduce((u, ring, j) => u + (j ? -1 : 1) * ringArea(ring), 0), 0) / 2;
  let lo = lo0; let hi = hi0;
  for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; if (areaBelow(ps, k, mid) < half) lo = mid; else hi = mid; }
  const at = (lo + hi) / 2;
  const o = 1 - k;
  const s = Math.min(...pts.map((p) => p[o])); const e = Math.max(...pts.map((p) => p[o]));
  const ends = k === 0 ? [[at, s], [at, e]] : [[s, at], [e, at]];
  return ends.map((p) => { const [x, y] = rot(p, a); return [x / kx, y]; });
}
