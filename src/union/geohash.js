// A geohash's middle (the union office's nila.geo, 3 Dec).
const B32 = '0123456789bcdefghjkmnpqrstuvwxyz';

/** A geohash's middle ({ lat, lng }), or null for an invalid one. */
export function decodeGeohash(hash) {
  const h = String(hash || '').trim().toLowerCase();
  if (!h || [...h].some((c) => !B32.includes(c))) return null;
  const lat = [-90, 90]; const lng = [-180, 180]; let even = true;
  for (const c of h) {
    const v = B32.indexOf(c);
    for (let i = 4; i >= 0; i -= 1) {
      const r = even ? lng : lat;
      const mid = (r[0] + r[1]) / 2;
      if ((v >> i) & 1) r[0] = mid; else r[1] = mid;
      even = !even;
    }
  }
  return { lat: (lat[0] + lat[1]) / 2, lng: (lng[0] + lng[1]) / 2 };
}
