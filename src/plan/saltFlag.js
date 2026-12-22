// Our own salt readings (22 Dec, executive decision; plan 063): the record's soil_signals, per field and year, from
// Sentinel-1 radar (Mar–May) and Sentinel-2 bare soil. A field is flagged when its radar (VV, the mean over the years)
// sits at least 1 dB below the union's median field, and its SWIR (B11, where the soil was seen bare) is not below
// the union's median: the pattern of NRSC's saline-sodic patches here. Relative to the union, not a fixed threshold;
// a flag asks for a soil test, it is not a measurement.
const mean = (xs) => xs.reduce((a, x) => a + x, 0) / xs.length;
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); const h = s.length >> 1; return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2; };
export const SALT_DROP_DB = 1;

/** Set of `${key}|${field}` for flagged fields; members: [{ key, record }]. */
export function saltFlags(members) {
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
