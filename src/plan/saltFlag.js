// Our own salt readings (22 Dec, executive decision; plan 063): the record's soil_signals, per field and year, from
// Sentinel-1 radar (Mar–May) and Sentinel-2 bare soil. Each field is compared only with the union's fields of the same
// soil type (22 Dec: a gravelly field drains and stays dry, which reads like salt against wetter soils); a soil type
// with fewer than MIN_FIELDS read fields flags nothing. A flag asks for a soil test, it is not a measurement.
//  - Salty: the field's radar (VV, mean over the years) at least 1 dB below its soil type's median field, and its SWIR
//    (B11, where seen bare) not below that median: the pattern of NRSC's saline-sodic patches here.
//  - Turning salty: against its soil type's median of the same year (the union's radar rose ~3 dB 2019–2026 with
//    wetter years), the radar falls at least 0.15 dB a year and the SWIR rises (at least 3 bare years); a field
//    already salty is shown as salty.
const mean = (xs) => xs.reduce((a, x) => a + x, 0) / xs.length;
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); const h = s.length >> 1; return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2; };
export const SALT_DROP_DB = 1;
export const TURNING_DB_YEAR = 0.15;
export const MIN_FIELDS = 5;
const slope = (pts) => {
  if (pts.length < 3) return null;
  const mx = mean(pts.map((p) => p[0])); const my = mean(pts.map((p) => p[1]));
  const d = pts.reduce((a, [x]) => a + (x - mx) ** 2, 0);
  return d ? pts.reduce((a, [x, y]) => a + (x - mx) * (y - my), 0) / d : null;
};
const nums = (ys, k) => Object.entries(ys).filter(([, v]) => typeof v?.[k] === 'number');

/** The soil type (1–5) of each field of a member: the record's areas, else her title's fields; null when not set. */
function soilOf(m) {
  const out = {};
  (m.fields || []).forEach((f) => { if (f.name && f.soil) out[f.name] = f.soil; });
  (m.record?.zones || []).forEach((z) => { if (z.field && z.soil) out[z.field] = z.soil; });
  return out;
}

function flagGroup(rows, salty, turning) {
  if (rows.length < MIN_FIELDS) return;
  const level = rows.map((r) => ({ ...r, vv: mean(nums(r.ys, 'vv').map(([, v]) => v.vv)), b11: nums(r.ys, 'b11').length ? mean(nums(r.ys, 'b11').map(([, v]) => v.b11)) : null }));
  const mv = median(level.map((r) => r.vv));
  const bs = level.map((r) => r.b11).filter((x) => x != null);
  const mb = bs.length ? median(bs) : null;
  level.filter((r) => r.vv <= mv - SALT_DROP_DB && (r.b11 == null || mb == null || r.b11 >= mb)).forEach((r) => salty.add(r.id));
  const per = { vv: {}, b11: {} };
  rows.forEach((r) => ['vv', 'b11'].forEach((k) => nums(r.ys, k).forEach(([y, v]) => { (per[k][y] = per[k][y] || []).push(v[k]); })));
  const med = Object.fromEntries(Object.entries(per).map(([k, d]) => [k, Object.fromEntries(Object.entries(d).map(([y, xs]) => [y, median(xs)]))]));
  const rel = (ys, k) => nums(ys, k).map(([y, v]) => [Number(y), v[k] - med[k][y]]);
  rows.forEach((r) => {
    if (salty.has(r.id)) return;
    const sv = slope(rel(r.ys, 'vv')); const sb = slope(rel(r.ys, 'b11'));
    if (sv != null && sv <= -TURNING_DB_YEAR && sb != null && sb > 0) turning.add(r.id);
  });
}

/** { salty, turning }: Sets of `${key}|${field}`; members: [{ key, record, fields }]. */
export function saltFlags(members) {
  const groups = {};
  members.forEach((m) => {
    const soil = soilOf(m);
    Object.entries(m.record?.soil_signals?.fields || {}).forEach(([f, ys]) => {
      if (!nums(ys || {}, 'vv').length) return;
      const g = soil[f] || 'none';
      (groups[g] = groups[g] || []).push({ id: `${m.key}|${f}`, ys: ys || {} });
    });
  });
  const salty = new Set(); const turning = new Set();
  Object.values(groups).forEach((rows) => flagGroup(rows, salty, turning));
  return { salty, turning };
}
