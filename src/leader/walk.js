// Route to the field (2 Dec, executive decision): the walk line's maths, on the phone (no service, works offline).
// Points are { lat, lng }; a field is a GeoJSON Polygon or MultiPolygon. Distances in metres on a local flat plane
// (fields and the last stretch are small: the error is far below a GPS fix).

const rings = (g) => (g?.type === 'Polygon' ? [g.coordinates] : g?.type === 'MultiPolygon' ? g.coordinates : []);

const plane = (lat0) => {
  const kx = 111_320 * Math.cos((lat0 * Math.PI) / 180); const ky = 110_540;
  return { xy: ({ lat, lng }) => [lng * kx, lat * ky], ll: ([x, y]) => ({ lat: y / ky, lng: x / kx }) };
};

function inRing([x, y], ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]; const [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Whether the point lies in the field (outer ring of a part, outside its holes). */
export function inField(pt, geometry) {
  const p = [pt.lng, pt.lat];
  return rings(geometry).some(([outer, ...holes]) => outer && inRing(p, outer) && !holes.some((h) => inRing(p, h)));
}

/** The nearest point of the field's border to `pt`: { lat, lng, m } (m: metres; 0 inside the field). */
export function nearestEdge(pt, geometry) {
  const { xy, ll } = plane(pt.lat);
  const [px, py] = xy(pt);
  let best = null;
  rings(geometry).forEach((poly) => poly.forEach((ring) => {
    for (let i = 1; i < ring.length; i += 1) {
      const [ax, ay] = xy({ lng: ring[i - 1][0], lat: ring[i - 1][1] }); const [bx, by] = xy({ lng: ring[i][0], lat: ring[i][1] });
      const dx = bx - ax; const dy = by - ay; const l = dx * dx + dy * dy;
      const t = l ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l)) : 0;
      const q = [ax + t * dx, ay + t * dy]; const d = Math.hypot(px - q[0], py - q[1]);
      if (!best || d < best.d) best = { d, q };
    }
  }));
  if (!best) return null;
  return { ...ll(best.q), m: inField(pt, geometry) ? 0 : best.d };
}

/** A point well inside the field (the route's destination): its centre when that lies in it, else the middle of the
 *  widest east-west line through the field at the centre's latitude. */
export function insidePoint(geometry) {
  const outer = rings(geometry).map((p) => p[0]).filter(Boolean).sort((a, b) => b.length - a.length)[0];
  if (!outer) return null;
  const pts = outer.slice(0, -1);
  const c = { lng: pts.reduce((s, p) => s + p[0], 0) / pts.length, lat: pts.reduce((s, p) => s + p[1], 0) / pts.length };
  if (inField(c, geometry)) return c;
  const xs = [];
  for (let i = 1; i < outer.length; i += 1) {
    const [x1, y1] = outer[i - 1]; const [x2, y2] = outer[i];
    if ((y1 > c.lat) !== (y2 > c.lat)) xs.push(x1 + ((c.lat - y1) * (x2 - x1)) / (y2 - y1));
  }
  xs.sort((a, b) => a - b);
  let w = null;
  for (let i = 0; i + 1 < xs.length; i += 2) if (!w || xs[i + 1] - xs[i] > w[1] - w[0]) w = [xs[i], xs[i + 1]];
  return w ? { lat: c.lat, lng: (w[0] + w[1]) / 2 } : { lat: outer[0][1], lng: outer[0][0] };
}

const DIRS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];

/** The compass direction from `a` to `b`, in words (8 directions). */
export function direction(a, b) {
  const { xy } = plane(a.lat);
  const [ax, ay] = xy(a); const [bx, by] = xy(b);
  const deg = (Math.atan2(bx - ax, by - ay) * 180) / Math.PI;   // 0 = north, clockwise
  return DIRS[Math.round(((deg + 360) % 360) / 45) % 8];
}

/** Metres between two points. */
export function metres(a, b) {
  const { xy } = plane(a.lat);
  const [ax, ay] = xy(a); const [bx, by] = xy(b);
  return Math.hypot(bx - ax, by - ay);
}

/** "120 m" below a kilometre, else "6.2 km". */
export const fmtDistance = (m) => (m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(1)} km`);

/** "14 min", "1 h 20 min". */
export function fmtDuration(s) {
  const min = Math.max(1, Math.round(s / 60));
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ''}`;
}

/** Google's encoded polyline (the Routes API's route line) as [{ lat, lng }]. */
export function decodePolyline(str) {
  const out = []; let i = 0; let lat = 0; let lng = 0;
  const next = () => {
    let shift = 0; let result = 0; let b;
    do { b = str.charCodeAt(i++) - 63; result |= (b & 0x1f) << shift; shift += 5; } while (b >= 0x20);
    return result & 1 ? ~(result >> 1) : result >> 1;
  };
  while (i < (str || '').length) { lat += next(); lng += next(); out.push({ lat: lat / 1e5, lng: lng / 1e5 }); }
  return out;
}

/** Metres between two fields (0 when they touch or overlap): the nearest corner of one to the other's border. */
export function gapBetween(a, b) {
  const corners = (g) => rings(g).flatMap((poly) => (poly[0] || []).map(([lng, lat]) => ({ lat, lng })));
  let d = Infinity;
  for (const p of corners(a)) { d = Math.min(d, nearestEdge(p, b)?.m ?? Infinity); if (!d) return 0; }
  for (const p of corners(b)) { d = Math.min(d, nearestEdge(p, a)?.m ?? Infinity); if (!d) return 0; }
  return d;
}

/** Her fields grouped into areas (2 Dec): fields less than `apartM` from another field of the area are one area.
 *  → [{ name: 'Area n', geometry: MultiPolygon }] in the fields' order. */
export function areas(fields, apartM = 100) {
  const n = fields.length; const group = fields.map((_, i) => i);
  const root = (i) => (group[i] === i ? i : (group[i] = root(group[i])));
  for (let i = 0; i < n; i += 1) {
    for (let j = i + 1; j < n; j += 1) {
      if (root(i) !== root(j) && gapBetween(fields[i].geometry, fields[j].geometry) < apartM) group[root(j)] = root(i);
    }
  }
  const out = new Map();
  fields.forEach((f, i) => {
    const r = root(i);
    if (!out.has(r)) out.set(r, []);
    out.get(r).push(...rings(f.geometry));
  });
  return [...out.values()].map((polys, k) => ({ name: `Area ${k + 1}`, geometry: { type: 'MultiPolygon', coordinates: polys } }));
}
