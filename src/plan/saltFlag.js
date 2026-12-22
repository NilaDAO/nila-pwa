// Our own salt readings (22 Dec, executive decision; plan 063): the record's soil_signals, per field and year, from
// Sentinel-1 radar (Mar–May) and Sentinel-2 bare soil. A field is flagged when its radar (VV, the mean over the years)
// sits at least 1 dB below the union's median field, and its SWIR (B11, where the soil was seen bare) is not below
// the union's median: the pattern of NRSC's saline-sodic patches here. Relative to the union, not a fixed threshold;
// a flag asks for a soil test, it is not a measurement.
const mean = (xs) => xs.reduce((a, x) => a + x, 0) / xs.length;
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); const h = s.length >> 1; return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2; };
export const SALT_DROP_DB = 1;

// Turning salty (22 Dec, executive decision): against the union's median of the same year (the whole union's radar rose
// ~3 dB 2019–2026 with wetter years), the field's radar falls at least 0.15 dB a year and its SWIR rises (at least 3
// bare years), both signals; a field already salty is shown as salty.
export const TURNING_DB_YEAR = 0.15;
const slope = (pts) => {
  if (pts.length < 3) return null;
  const mx = mean(pts.map((p) => p[0])); const my = mean(pts.map((p) => p[1]));
  const d = pts.reduce((a, [x]) => a + (x - mx) ** 2, 0);
  return d ? pts.reduce((a, [x, y]) => a + (x - mx) * (y - my), 0) / d : null;
};
function turning(members, salty) {
  const per = { vv: {}, b11: {} };
  const fields = [];
  members.forEach((m) => Object.entries(m.record?.soil_signals?.fields || {}).forEach(([f, ys]) => {
    fields.push([`${m.key}|${f}`, ys || {}]);
    Object.entries(ys || {}).forEach(([y, v]) => ['vv', 'b11'].forEach((k) => { if (typeof v?.[k] === 'number') (per[k][y] = per[k][y] || []).push(v[k]); }));
  }));
  const med = Object.fromEntries(Object.entries(per).map(([k, d]) => [k, Object.fromEntries(Object.entries(d).map(([y, xs]) => [y, median(xs)]))]));
  const rel = (ys, k) => Object.entries(ys).filter(([, v]) => typeof v?.[k] === 'number').map(([y, v]) => [Number(y), v[k] - med[k][y]]);
  return new Set(fields.filter(([id, ys]) => {
    if (salty.has(id)) return false;
    const sv = slope(rel(ys, 'vv')); const sb = slope(rel(ys, 'b11'));
    return sv != null && sv <= -TURNING_DB_YEAR && sb != null && sb > 0;
  }).map(([id]) => id));
}

/** { salty, turning }: Sets of `${key}|${field}`; members: [{ key, record }]. */
export function saltFlags(members) {
  const salty = saltyFields(members);
  return { salty, turning: salty.size || members.length ? turning(members, salty) : new Set() };
}

function saltyFields(members) {
  const rows = [];
  members.forEach((m) => Object.entries(m.record?.soil_signals?.fields || {}).forEach(([f, ys]) => {
    const vals = Object.values(ys || {});
    const vv = vals.map((v) => v?.vv).filter((x) => typeof x === 'number');
    const b11 = vals.map((v) => v?.b11).filter((x) => typeof x === 'number');
    if (vv.length) rows.push({ id: `${m.key}|${f}`, vv: mean(vv), b11: b11.length ? mean(b11) : null });
  }));
  if (rows.length < 5) return new Set();   // too few fields to compare against
  const mv = median(rows.map((r) => r.vv));
  const bs = rows.map((r) => r.b11).filter((x) => x != null);
  const mb = bs.length ? median(bs) : null;
  return new Set(rows.filter((r) => r.vv <= mv - SALT_DROP_DB && (r.b11 == null || mb == null || r.b11 >= mb)).map((r) => r.id));
}
