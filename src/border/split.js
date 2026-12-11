// Split in two (11 Dec): where the node's equal-area cut runs (border/actions.py _halves), drawn on the map before
// Accept. The same halving in lon/lat: 'v' an up-down (north-south) line, 'h' an across (east-west) line.
const polys = (g) => (g?.type === 'Polygon' ? [g.coordinates] : g?.type === 'MultiPolygon' ? g.coordinates : []);

const ringArea = (r) => Math.abs(r.reduce((t, [x1, y1], i) => { const [x2, y2] = r[(i + 1) % r.length]; return t + x1 * y2 - x2 * y1; }, 0)) / 2;

// The part of a ring with coordinate k (0 = lng, 1 = lat) below `at` (Sutherland–Hodgman against one line).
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

/** The cut line [[lng, lat], [lng, lat]] across the shape's box, or null. */
export function cutLine(geometry, how) {
  const ps = polys(geometry);
  if (!ps.length || (how !== 'v' && how !== 'h')) return null;
  const pts = ps.flatMap((p) => p[0]);
  const k = how === 'v' ? 0 : 1;
  const lo0 = Math.min(...pts.map((p) => p[k])); const hi0 = Math.max(...pts.map((p) => p[k]));
  const half = ps.reduce((t, p) => t + p.reduce((u, ring, j) => u + (j ? -1 : 1) * ringArea(ring), 0), 0) / 2;
  let lo = lo0; let hi = hi0;
  for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; if (areaBelow(ps, k, mid) < half) lo = mid; else hi = mid; }
  const at = (lo + hi) / 2;
  const o = 1 - k;
  const a = Math.min(...pts.map((p) => p[o])); const b = Math.max(...pts.map((p) => p[o]));
  return k === 0 ? [[at, a], [at, b]] : [[a, at], [b, at]];
}
