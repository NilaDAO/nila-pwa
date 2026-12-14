// The land as a line drawing for print (14 Dec, executive decision): the property's shape, the farm name and the field
// names; no map picture (no tiles, no paid call, works offline). An SVG string for printPaper's `drawing`.
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rings = (g) => (!g ? [] : g.type === 'Polygon' ? [g.coordinates[0]] : g.type === 'MultiPolygon' ? g.coordinates.map((p) => p[0]) : []);
// The middle of a ring by its points' average: enough to place a name inside a field.
const middle = (r) => r.slice(0, -1).reduce(([x, y], p, _, a) => [x + p[0] / a.length, y + p[1] / a.length], [0, 0]);

/** outlines: property geometries; fields: [{ name, geometry }]; farm: the farm name. */
export function landDrawing({ outlines = [], fields = [], farm = '' }, W = 600, H = 400) {
  const props = outlines.flatMap(rings);
  const parts = fields.map((f, i) => ({ name: f.name || f.properties?.name || `Field ${i + 1}`, rings: rings(f.geometry) })).filter((f) => f.rings.length);
  const all = [...props, ...parts.flatMap((f) => f.rings)].flat();
  if (!all.length) return '';
  const lat0 = all.reduce((t, p) => t + p[1], 0) / all.length;
  const k = Math.cos((lat0 * Math.PI) / 180);
  const xs = all.map((p) => p[0] * k); const ys = all.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const pad = 30; const top = 34;
  const s = Math.min((W - 2 * pad) / (x1 - x0 || 1e-9), (H - top - pad) / (y1 - y0 || 1e-9));
  const ox = (W - (x1 - x0) * s) / 2; const oy = top + (H - top - pad - (y1 - y0) * s) / 2;
  const pt = ([lng, lat]) => [ox + (lng * k - x0) * s, oy + (y1 - lat) * s];
  const path = (r) => `M${r.map((p) => pt(p).map((v) => v.toFixed(1)).join(',')).join('L')}Z`;
  // A scale bar: 10, 20, 50, 100 … m, about a fifth of the width.
  const mPerPx = 111_320 / s;
  const want = (W / 5) * mPerPx;
  const step = [10, 20, 50, 100, 200, 500, 1000, 2000].find((v) => v >= want / 2) || 1000;
  const bar = step / mPerPx;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="100%" style="border:1px solid #ccc">
    <text x="${pad}" y="22" font-size="15" font-weight="700" fill="#111">${esc(farm)}</text>
    <text x="${W - pad}" y="22" font-size="13" text-anchor="end" fill="#555">N ↑</text>
    ${parts.map((f) => f.rings.map((r) => `<path d="${path(r)}" fill="none" stroke="#888" stroke-width="1" stroke-dasharray="4 3"/>`).join('')).join('')}
    ${props.map((r) => `<path d="${path(r)}" fill="none" stroke="#111" stroke-width="2.2" stroke-linejoin="round"/>`).join('')}
    ${parts.map((f) => { const [x, y] = pt(middle(f.rings[0])); return `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" font-size="11" text-anchor="middle" dominant-baseline="middle" fill="#333">${esc(f.name)}</text>`; }).join('')}
    <line x1="${pad}" y1="${H - 12}" x2="${(pad + bar).toFixed(1)}" y2="${H - 12}" stroke="#111" stroke-width="2"/>
    <text x="${(pad + bar + 6).toFixed(1)}" y="${H - 8}" font-size="11" fill="#333">${step >= 1000 ? `${step / 1000} km` : `${step} m`}</text>
  </svg>`;
}
