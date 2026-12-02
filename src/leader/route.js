// Route to the field (2 Dec, executive decision): the road part from Google's Routes API (computeRoutes), called
// from the phone with the app's Maps key (its website restrictions and a daily cap in the Cloud console). One request
// per tap, never automatic; a route is kept on this phone for the day, so the same field again costs nothing.
// Walking first; two-wheeler when Google has no walking route.
import { decodePolyline } from './walk';

const URL = 'https://routes.googleapis.com/directions/v2:computeRoutes';
const FIELDS = 'routes.distanceMeters,routes.duration,routes.polyline.encodedPolyline';
const MODES = ['WALK', 'TWO_WHEELER'];

const ll = (p) => ({ location: { latLng: { latitude: p.lat, longitude: p.lng } } });
const r4 = (p) => `${p.lat.toFixed(4)},${p.lng.toFixed(4)}`;
const keyOf = (from, to) => `nila.route.${new Date().toISOString().slice(0, 10)}.${r4(from)}.${r4(to)}`;

export class NoRoute extends Error {}

/** { path: [{ lat, lng }], m, s, mode } from `from` to `to`, or throws NoRoute (Google has no road) / Error (offline,
 *  key refused). */
export async function routeTo(from, to, { key = process.env.REACT_APP_GOOGLE_MAPS, fetchFn = fetch } = {}) {
  const k = keyOf(from, to);
  try { const hit = JSON.parse(localStorage.getItem(k) || 'null'); if (hit) return hit; } catch { /* private mode */ }
  for (const mode of MODES) {
    const res = await fetchFn(URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': key || '', 'X-Goog-FieldMask': FIELDS },
      body: JSON.stringify({ origin: ll(from), destination: ll(to), travelMode: mode }),
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      console.warn('[route] refused', res.status, body?.error?.status, body?.error?.message);
      // A mode Google does not offer here (no two-wheeler routing in this region): the next one.
      if (res.status === 400 && mode !== MODES[MODES.length - 1]) continue;
      throw new Error(body?.error?.message || `route request refused (${res.status})`);
    }
    const r = (await res.json())?.routes?.[0];
    if (!r?.polyline?.encodedPolyline) continue;
    const out = { path: decodePolyline(r.polyline.encodedPolyline), m: r.distanceMeters || 0, s: parseInt(r.duration, 10) || 0, mode };
    try { localStorage.setItem(k, JSON.stringify(out)); } catch { /* full or private */ }
    return out;
  }
  throw new NoRoute('no route');
}
