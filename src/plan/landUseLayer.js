// The land-use layer on the Google map (21 Dec): one sheet over the map at LAND_USE_OPACITY holding NRSC's tiles at full
// strength. As a map type every tile carried the opacity itself, and on a zoom the old zoom's tiles stayed under the new
// ones until they loaded: two or three 40 % layers looked solid. Here the sheet's opacity covers them all once, and the
// old tiles go only when every new one has loaded (or failed).
import { LAND_USE_MAX_ZOOM, LAND_USE_MIN_ZOOM, LAND_USE_OPACITY, LAND_USE_SOURCE, TILE_PX, landUseClassAt, landUseTile } from './landUse';

/** 22 Dec: the info bar's text for a tap at (lat, lng): the class under it, read from the tile already loaded (tileOf(z, x, y)
 *  gives that tile's img), at the tile zoom z. */
export function landUseTapText(cql, tileOf, z, lat, lng) {
  const n = 2 ** z;
  const fx = ((lng + 180) / 360) * n;
  const s = Math.sin((lat * Math.PI) / 180);
  const fy = (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n;
  const x = Math.floor(fx); const y = Math.floor(fy);
  const name = landUseClassAt(cql, tileOf(z, x, y), Math.floor((fx - x) * TILE_PX), Math.floor((fy - y) * TILE_PX));
  return name ? `${name} · ${LAND_USE_SOURCE}` : 'Nothing of this view here';
}

const lngOf = (x, n) => (x / n) * 360 - 180;
const latOf = (y, n) => {
  const k = Math.PI - (2 * Math.PI * y) / n;
  return (180 / Math.PI) * Math.atan(Math.sinh(k));
};
const tileX = (lng, n) => ((lng + 180) / 360) * n;
const tileY = (lat, n) => {
  const s = Math.sin((lat * Math.PI) / 180);
  return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n;
};
// At most this many tiles in view (a very tall or wide screen at the lowest zoom); NRSC's server is not ours.
const MAX_TILES = 48;

/** An OverlayView drawing the classes in cql (landUse.js) over map m; setMap(null) removes it. */
export function landUseLayer(g, m, cql, onTap) {
  const ov = new g.OverlayView();
  const sheet = document.createElement('div');
  sheet.style.cssText = `position:absolute;left:0;top:0;opacity:${LAND_USE_OPACITY};pointer-events:none`;
  const tiles = new Map();   // 'z/x/y' → img
  let want = new Set();
  const prune = () => {
    if (![...want].every((k) => tiles.get(k)?.dataset.done)) return;
    tiles.forEach((img, k) => { if (!want.has(k)) { img.remove(); tiles.delete(k); } });
  };
  const place = (img, key) => {
    const pr = ov.getProjection();
    const [z, x, y] = key.split('/').map(Number);
    const n = 2 ** z;
    const a = pr.fromLatLngToDivPixel(new g.LatLng(latOf(y, n), lngOf(x, n)));
    const b = pr.fromLatLngToDivPixel(new g.LatLng(latOf(y + 1, n), lngOf(x + 1, n)));
    if (!a || !b) return;
    img.style.left = `${a.x}px`; img.style.top = `${a.y}px`;
    img.style.width = `${b.x - a.x}px`; img.style.height = `${b.y - a.y}px`;
  };
  // draw follows zooms; after a pan the map only moves its panes, so the tiles newly in view come on 'idle'.
  let idle = null; let tap = null;
  ov.onAdd = () => {
    ov.getPanes().overlayLayer.appendChild(sheet);
    idle = g.event.addListener(m, 'idle', () => ov.draw());
    if (onTap) tap = g.event.addListener(m, 'click', (e) => {
      if (!e.latLng || m.getZoom() < LAND_USE_MIN_ZOOM) return;
      const z = Math.min(LAND_USE_MAX_ZOOM, Math.round(m.getZoom()));
      const t = (tz, x, y) => { const img = tiles.get(`${tz}/${x}/${y}`); return img?.dataset.done ? img : null; };
      onTap(landUseTapText(cql, t, z, e.latLng.lat(), e.latLng.lng()));
    });
  };
  ov.onRemove = () => { sheet.remove(); tiles.clear(); want = new Set(); [idle, tap].forEach((l) => l && l.remove()); idle = null; tap = null; };
  ov.draw = () => {
    const bounds = m.getBounds();
    const zoom = m.getZoom();
    if (!ov.getProjection() || !bounds || zoom == null) return;
    sheet.style.display = zoom < LAND_USE_MIN_ZOOM ? 'none' : '';
    if (zoom < LAND_USE_MIN_ZOOM) return;
    // The tiles of this zoom, up to LAND_USE_MAX_ZOOM (past it the same tiles, larger: no more detail at 1:10,000).
    const z = Math.min(LAND_USE_MAX_ZOOM, Math.round(zoom));
    const n = 2 ** z;
    const ne = bounds.getNorthEast(); const sw = bounds.getSouthWest();
    const x0 = Math.floor(tileX(sw.lng(), n)); const x1 = Math.floor(tileX(ne.lng(), n));
    const y0 = Math.floor(tileY(ne.lat(), n)); const y1 = Math.floor(tileY(sw.lat(), n));
    const next = new Set();
    for (let x = x0; x <= x1; x += 1) for (let y = y0; y <= y1; y += 1) if (next.size < MAX_TILES) next.add(`${z}/${x}/${y}`);
    want = next;
    next.forEach((key) => {
      if (tiles.has(key)) return;
      const [, x, y] = key.split('/').map(Number);
      const img = document.createElement('img');
      img.alt = '';
      img.crossOrigin = 'anonymous';   // 22 Dec: its pixels readable for a tap (NRSC answers with CORS *)
      img.style.cssText = 'position:absolute;max-width:none;border:0';
      const done = () => { img.dataset.done = '1'; prune(); };
      img.onload = done; img.onerror = done;
      img.src = landUseTile(cql, x, y, z);
      sheet.appendChild(img);
      tiles.set(key, img);
    });
    // Every tile kept (the new ones and the old ones until those have loaded) where it lies now.
    tiles.forEach((img, key) => place(img, key));
    prune();
  };
  ov.setMap(m);
  return ov;
}
