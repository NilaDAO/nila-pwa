// The area map on the crop-plan screens (CP1/CP2/CP4/CP10/CP13): her areas from the field record on a
// satellite basemap, each labelled ("Area n", or what grows there in the season shown). Leaflet and the
// Esri World Imagery tiles, loaded at runtime as the app's record viewer already does (no new dependency).
import { useContext, useEffect, useRef, useState } from 'react';
import { C, FONT } from '../shell/tokens';
import { LabelsCtx } from '../shell/stageCtx';
import { areasOf, recordOutline } from './record';
import SharedGoogleMap from '../shell/SharedGoogleMap';
import { useFieldMapLoaded } from '../register/FieldMap';
import { LAND_USE_MAX_ZOOM, LAND_USE_MIN_ZOOM, LAND_USE_OPACITY, landUseTile } from './landUse';
import { landUseLayer, landUseTapText } from './landUseLayer';

// Pinned 1.9.4 with Subresource Integrity (Leaflet's published hashes): unpkg cannot change the code.
const CSS = { href: 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css', integrity: 'sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=' };
const JS = { src: 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js', integrity: 'sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=' };
/** Adds the tag once; when it is already there (a remount, the record viewer) waits for it to load. */
const load = (tag, attrs) => new Promise((res, rej) => {
  const url = attrs.href || attrs.src;
  const found = document.querySelector(`${tag}[${tag === 'link' ? 'href' : 'src'}="${url}"]`);
  if (found) {
    if (tag === 'link' || found.dataset.loaded || window.L) return res();
    found.addEventListener('load', res, { once: true }); found.addEventListener('error', rej, { once: true });
    return undefined;
  }
  const el = Object.assign(document.createElement(tag), attrs, { crossOrigin: 'anonymous' });
  el.onload = () => { el.dataset.loaded = '1'; res(); }; el.onerror = rej; document.head.appendChild(el);
  return undefined;
});
/** Text for a label: crop names come from the node, never as HTML. */
const labelEl = (text, sub) => {
  const el = document.createElement('span');
  const b = document.createElement('b'); b.textContent = text; el.appendChild(b);
  if (sub) { el.appendChild(document.createElement('br')); el.appendChild(document.createTextNode(sub)); }
  return el;
};

/** True once Leaflet is loaded (shared with the border map, P11). */
export function useLeaflet() {
  const [ready, setReady] = useState(!!window.L);
  useEffect(() => {
    if (window.L) return undefined;
    let live = true;
    load('link', { rel: 'stylesheet', ...CSS }).catch(() => {});
    load('script', JS).then(() => live && window.L && setReady(true)).catch(() => {});
    return () => { live = false; };
  }, []);
  return ready;
}

/** labels: zone_id → { text, sub, colour } (default "Area n"). The Google satellite map (the same key and loader as
 *  R5–R8 and L2–L4, executive decision 21 Oct); Leaflet/Esri only when Google cannot load. height '100%' fills. */
/** The hatch for areas still to be set (13 Nov): one hidden SVG pattern in the page, used as `fill: url(#nila-hatch)`. */
function hatchPattern() {
  if (document.getElementById('nila-hatch')) return;
  const box = document.createElement('div');
  box.setAttribute('aria-hidden', 'true');
  box.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
  box.innerHTML = '<svg width="0" height="0"><defs><pattern id="nila-hatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">'
    + '<rect width="8" height="8" fill="rgba(18,18,18,0.15)"/><rect width="2" height="8" fill="rgba(241,245,249,0.4)"/></pattern></defs></svg>';
  document.body.appendChild(box);
}

export default function AreaMap(props) {
  const { ok } = useFieldMapLoaded();
  // 3 Dec: a Google map once shown stays while the phone is offline for a moment (a swap to Leaflet and back made a new
  // Google map, a new map load); a refused key still switches to Leaflet.
  const shown = useRef(false);
  if (ok) shown.current = true;
  return ok || (shown.current && !navigator.onLine) ? <GoogleAreaMap {...props} /> : <LeafletAreaMap {...props} />;
}

// Every map can be zoomed and panned with one finger or the wheel (22 Oct, G1); a tap on an area still picks it.
const PIN_COLOUR = { water: '#4FA3E0', tree: '#7FB069', soil: '#C08A5B' };
const PIN_ICON = {
  water: '<path d="M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5s-3.5-4-4-6.5c-.5 2.5-2 4.9-4 6.5C6 11.1 5 13 5 15a7 7 0 0 0 7 7z"/>',
  tree: '<path d="M8 19a4 4 0 0 1-2.24-7.32A3.5 3.5 0 0 1 9 6.03V6a3 3 0 1 1 6 0v.04a3.5 3.5 0 0 1 3.24 5.65A4 4 0 0 1 16 19Z"/><path d="M12 19v3"/>',
  soil: '<path d="M10 2v7.5a2 2 0 0 1-.2.9L4.7 20.5a1 1 0 0 0 .9 1.5h12.8a1 1 0 0 0 .9-1.5l-5.1-10.1a2 2 0 0 1-.2-.9V2"/><path d="M8.5 2h7"/><path d="M7 16h10"/>',
};
const G_OPTIONS = { mapTypeId: 'satellite', disableDefaultUI: true, gestureHandling: 'greedy', keyboardShortcuts: false, clickableIcons: false,
  maxZoom: 20, tilt: 0, mapId: '81119d6581b9e7e7a739d081', isFractionalZoomEnabled: true };   // 3 Dec: the map ID with the plain style (Terrain)

// CP10's map label (board CropPlanQ3-xdlz): one chip, the crop bold and the yield under it; the picked area's chip
// is filled in the accent with on-accent (ink) text (21 Oct), the others fade; an accepted area shows a check. Text from the node, never as HTML.
// warn (18 Dec, the Growing fill): an icon before the name, no outline: 'health' (a warning triangle) or 'water' (a drop).
const WARN = { health: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"></path><path d="M12 9v4"></path><path d="M12 17h.01"></path>',
  water: '<path d="M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5s-3.5-4-4-6.5c-.5 2.5-2 4.9-4 6.5C6 11.1 5 13 5 15a7 7 0 0 0 7 7z"></path>',
  // 18 Dec: the satellite does not see the agreement's crop or sowing day (the record's verification).
  unverified: '<circle cx="12" cy="12" r="10"></circle><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"></path><path d="M12 17h.01"></path>' };
function chip({ text, sub, acc, soil, regular, warn }, on, faded, clickable) {
  const el = document.createElement('div');
  // A soil cover's chip (21 Oct) has a dashed green border, so it never reads as a crop for sale.
  // 13 Nov: a size smaller (12/11 px, tighter padding), so the labels cover less of the land.
  Object.assign(el.style, { display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '2px 8px', borderRadius: '10px',
    // 20 Nov: a faded area's chip stays opaque (at 0.3 it read as behind the fills), its text grey instead.
    background: on ? '#D4CF5A' : 'rgba(18,18,18,0.85)', color: on ? '#121212' : faded ? '#94A3B8' : '#F1F5F9', fontFamily: 'Inter, system-ui, sans-serif', whiteSpace: 'nowrap',
    border: on ? '0' : soil ? '1.5px dashed #7FB069' : '0', opacity: '1', cursor: clickable ? 'pointer' : 'default', transform: 'translateY(50%)' });
  const a = document.createElement('span');
  // regular (3 Dec): the union maps' names in regular weight.
  Object.assign(a.style, { display: 'flex', alignItems: 'center', gap: '4px', fontSize: '12px', lineHeight: '1.4', fontWeight: regular ? '400' : '700' });
  if (acc) {
    a.insertAdjacentHTML('beforeend', `<svg aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="${on ? '#121212' : '#D4CF5A'}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"></path></svg>`);
  }
  (warn || []).forEach((w) => a.insertAdjacentHTML('beforeend', `<svg aria-hidden="true" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="${w.colour}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">${WARN[w.icon] || ''}</svg>`));
  a.appendChild(document.createTextNode(text));
  el.appendChild(a);
  if (sub) {
    const b = document.createElement('span');
    Object.assign(b.style, { fontSize: '11px', lineHeight: '14px' });
    b.textContent = sub;
    el.appendChild(b);
  }
  return el;
}

export const ringsOf = (g) => (g?.type === 'Polygon' ? [g.coordinates[0]] : g?.type === 'MultiPolygon' ? g.coordinates.map((p) => p[0]) : []);
// Every polygon with all its rings, holes included (14 Nov: an area inside another is the other's hole).
/** Stripes across a polygon (18 Nov: two crops on one area in a season, e.g. green manure then sugarcane): diagonal
 *  lines, cut to the polygon with its holes (even-odd), as [[lng, lat], [lng, lat]] segments. Google Maps fills no
 *  pattern, so the second crop's colour is drawn as these lines over the first crop's fill. */
// 1 Dec: the dots on a sugarcane ratoon's area (dark, small: its fill stays the cane colour).
const RATOON_LINE = '#10180A';

export function stripes(poly, n = 14, dir = 1, every = 0) {
  const rings = (poly || []).filter((r) => r.length > 2);
  if (!rings.length) return [];
  const lat0 = rings[0][0][1] * Math.PI / 180;
  const k = Math.cos(lat0);   // lng degrees to the same scale as lat
  // Rotate 45°: u = x + y, v = y − x (x = lng·k, y = lat); stripes are lines of constant v.
  // dir −1 (19 Nov): the other diagonal, for a cross-hatch.
  const rot = ([lng, lat]) => { const x = lng * k * dir; return [x + lat, lat - x]; };
  const back = (u, v) => { const x = (u - v) / 2; const y = (u + v) / 2; return [x / k / dir, y]; };
  const rr = rings.map((r) => r.map(rot));
  const vs = rr.flat().map((q) => q[1]);
  const vMin = Math.min(...vs); const vMax = Math.max(...vs);
  // every (19 Nov): a fixed spacing on one grid, so the parts of an area (and its neighbours) line up.
  const step = every > 0 ? every : (vMax - vMin) / n;
  if (!(step > 0)) return [];
  const out = [];
  for (let v = every > 0 ? Math.ceil(vMin / step) * step : vMin + step / 2; v < vMax; v += step) {
    const us = [];
    for (const r of rr) for (let i = 0, j = r.length - 1; i < r.length; j = i, i += 1) {
      const [ui, vi] = r[i]; const [uj, vj] = r[j];
      if ((vi > v) !== (vj > v)) us.push(ui + ((v - vi) / (vj - vi)) * (uj - ui));
    }
    us.sort((a, b) => a - b);
    for (let i = 0; i + 1 < us.length; i += 2) out.push([back(us[i], v), back(us[i + 1], v)]);
  }
  return out;
}
// A bio manure's lines (19 Nov): single, the other diagonal from a green manure's, about 8 m apart on one grid.
export const MANURE_STEP = 0.0001;
/** A ring moved `m` metres inward (20 Nov: a selected area's white line inside its own edge, so on a border shared
 *  with a neighbour it shows which side is selected): each edge shifted inward, corners where the shifted edges meet;
 *  a corner that would shoot far off (a sharp spike) is moved straight in instead. [[lng, lat]] in and out. */
export function insetRing(ring, m = 1) {
  const pts = (ring || []).slice();
  if (pts.length > 1 && pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1]) pts.pop();
  const n = pts.length;
  if (n < 3) return ring || [];
  const lat0 = pts[0][1] * Math.PI / 180;
  const kx = 111320 * Math.cos(lat0); const ky = 110540;
  const P = pts.map(([lng, lat]) => [lng * kx, lat * ky]);
  let area = 0;
  for (let i = 0; i < n; i += 1) { const [x1, y1] = P[i]; const [x2, y2] = P[(i + 1) % n]; area += x1 * y2 - x2 * y1; }
  const sgn = area > 0 ? 1 : -1;   // counter-clockwise: the inside is to the left of each edge
  const off = [];
  for (let i = 0; i < n; i += 1) {
    const [x1, y1] = P[i]; const [x2, y2] = P[(i + 1) % n];
    const len = Math.hypot(x2 - x1, y2 - y1) || 1;
    const nx = (-(y2 - y1) / len) * sgn * m; const ny = ((x2 - x1) / len) * sgn * m;
    off.push([[x1 + nx, y1 + ny], [x2 + nx, y2 + ny], [nx, ny]]);
  }
  const out = [];
  for (let i = 0; i < n; i += 1) {
    const [a1, a2, na] = off[(i - 1 + n) % n]; const [b1, b2, nb] = off[i];
    const d1 = [a2[0] - a1[0], a2[1] - a1[1]]; const d2 = [b2[0] - b1[0], b2[1] - b1[1]];
    const den = d1[0] * d2[1] - d1[1] * d2[0];
    let q;
    if (Math.abs(den) > 1e-9) {
      const t = ((b1[0] - a1[0]) * d2[1] - (b1[1] - a1[1]) * d2[0]) / den;
      q = [a1[0] + t * d1[0], a1[1] + t * d1[1]];
    }
    const [px, py] = P[i];
    if (!q || Math.hypot(q[0] - px, q[1] - py) > 4 * m) {
      const ax = (na[0] + nb[0]) / 2; const ay = (na[1] + nb[1]) / 2; const l = Math.hypot(ax, ay) || 1;
      q = [px + (ax / l) * m, py + (ay / l) * m];
    }
    out.push([q[0] / kx, q[1] / ky]);
  }
  out.push(out[0]);
  return out;
}
export const polysOf = (g) => (g?.type === 'Polygon' ? [g.coordinates] : g?.type === 'MultiPolygon' ? g.coordinates : []);

/** Joined areas (14 Nov): an area whose label has `join` (an area she added to a touching one) is drawn as part of
 *  that area — its colour, one chip, no line between them. The root of each area, and the outline of a group: the
 *  edges of its rings that no other ring in the group shares (the areas come from one raster, so shared edges match). */
export function joinRoot(labels, zone) {
  const seen = new Set([zone]);
  let z = zone;
  while (labels[z]?.join && !labels[labels[z].join]?.gone && !seen.has(labels[z].join)) { z = labels[z].join; seen.add(z); }
  return z;
}
function outlineOf(rings) {
  const key = ([x, y]) => `${x.toFixed(7)},${y.toFixed(7)}`;
  const count = new Map();
  const segs = [];
  rings.forEach((r) => { for (let i = 1; i < r.length; i += 1) {
    const a = key(r[i - 1]); const b = key(r[i]); const k = a < b ? `${a}|${b}` : `${b}|${a}`;
    count.set(k, (count.get(k) || 0) + 1); segs.push([k, r[i - 1], r[i]]);
  } });
  return segs.filter(([k]) => count.get(k) === 1).map(([, p, q]) => [p, q]);
}

/** outline: the parcel (record meta.geometry.out), drawn as a dashed white line; areas get their crop colour as fill
 *  and border (board CP10). selected / onSelect: tapping an area or its chip picks it; the others fade. */
/** The view that fitBounds would give (centre, zoom) for bounds b with padding pad in a box of w × h px (Web Mercator). */
function fitView(g, b, pad, w, h) {
  const ne = b.getNorthEast(); const sw = b.getSouthWest();
  const x = (lng) => (lng + 180) / 360;
  const y = (lat) => { const s = Math.sin((lat * Math.PI) / 180); return 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI); };
  const dx = Math.max(1e-9, x(ne.lng()) - x(sw.lng())); const dy = Math.max(1e-9, y(sw.lat()) - y(ne.lat()));
  const aw = Math.max(40, w - pad.left - pad.right); const ah = Math.max(40, h - pad.top - pad.bottom);
  const zoom = Math.min(21, Math.log2(Math.min(aw / (256 * dx), ah / (256 * dy))));
  const scale = 256 * 2 ** zoom;
  // The bounds' middle sits in the middle of the padded box: the map's centre is shifted by half the padding difference.
  const cx = (x(sw.lng()) + x(ne.lng())) / 2 + (pad.right - pad.left) / 2 / scale;
  const cy = (y(sw.lat()) + y(ne.lat())) / 2 + (pad.bottom - pad.top) / 2 / scale;
  const lng = cx * 360 - 180;
  const lat = (Math.atan(Math.sinh(Math.PI * (1 - 2 * cy))) * 180) / Math.PI;
  return { center: new g.LatLng(lat, lng), zoom };
}

/** 3 Dec (Members ⇄ G2): one soft settle on the raster map, which animates a single zoom level: the view jumps to one
 *  level short of the target (one level too close when zooming out) and the last level is animated in. */
function flyTo(m, view) {
  const from = view.zoom >= m.getZoom() ? view.zoom - 1 : view.zoom + 1;
  m.moveCamera ? m.moveCamera({ center: view.center, zoom: from }) : (m.setCenter(view.center), m.setZoom(from));
  requestAnimationFrame(() => m.setZoom(view.zoom));
}

/** center ({ lat, lng }): where the map looks when there is no record to draw (26 Oct: a leader's filter with nothing
 *  in it shows the union's land, never a black screen). */
// focus (17 Nov): several areas shown at once (a tapped job tile's areas): they stand out, the others fade, the map fits them.
function GoogleAreaMap({ record, labels = {}, height = 220, selected = null, focus = null, onSelect, fitBottom, fitSide = 40, center, zoom = 14, chipsOff = false, fitTo = null, closer = 0, plain: plainProp, labelZoom = 0, fly = false, landUse = null, onLand, onPoint, point = null, pins = null, onPin, onConfirm, pointIcon = null }) {
  // 3 Dec: the style is one choice for the whole stage (MapStage, kept on the phone); a map may still set plain itself.
  const stageStyle = useContext(LabelsCtx).style;
  const plain = plainProp ?? stageStyle === 'terrain';
  const map = useRef(null);
  const drawn = useRef([]);
  // landUse (21 Dec): NRSC's land-use tiles of these classes (a CQL filter, landUse.js) over the base map.
  const overlay = useRef(null);
  const dropOverlay = () => {
    const o = overlay.current; overlay.current = null;
    if (o) o.layer.setMap(null);
  };
  // 21 Dec: one sheet at the opacity holding the tiles (landUseLayer.js): as a map type, a zoom stacked the old zoom's
  // tiles under the new ones and the 40 % layers added up to nearly solid.
  const putOverlay = (m, g) => {
    if (overlay.current?.map === m && overlay.current.cql === landUse) return;
    dropOverlay();
    if (!landUse) return;
    overlay.current = { map: m, layer: landUseLayer(g, m, landUse, onLand), cql: landUse };
  };
  const lastBox = useRef(null);
  const fitted = useRef(null);
  const tapPoint = useRef(null);
  // labelZoom (3 Dec, the union maps): the name chips only from this zoom in; zoomed out they blur into one another.
  const chips = useRef([]);
  const chipZoom = useRef(labelZoom);
  chipZoom.current = labelZoom;
  const showChips = () => {
    const m = map.current;
    if (!m) return;
    const on = !chipZoom.current || m.getZoom() >= chipZoom.current;
    chips.current.forEach((mk) => { if ((mk.map === m) !== on) mk.map = on ? m : null; });
  };
  const draw = () => {
    const m = map.current; const g = window.google?.maps;
    if (!m || !g) return;
    chips.current = [];
    // plain (3 Dec, Harvests): the street map of this map ID ('81119d65…', style "Nila harvest plain": no names or icons);
    // the same map switches type, so moving between tabs never makes a new map.
    // 4 Dec: the plain road map (the map ID's style drawn flat); the terrain type added Google's hill shading.
    const type = plain ? 'roadmap' : 'satellite';
    if (m.getMapTypeId() !== type) m.setMapTypeId(type);
    putOverlay(m, g);
    drawn.current.forEach((x) => { if (x.setMap) x.setMap(null); else x.map = null; });
    drawn.current = [];
    if (!record) {
      const key = center ? `c:${center.lat}:${center.lng}:${zoom}` : null;
      if (key && fitted.current !== key) { fitted.current = key; m.setCenter(center); m.setZoom(zoom); }
      return;
    }
    // onPoint (22 Dec, Resources): a tap anywhere sets a point (the areas let the tap through); point: its marker.
    if (tapPoint.current) tapPoint.current.remove();
    tapPoint.current = onPoint ? m.addListener('click', (e) => e.latLng && onPoint({ lat: e.latLng.lat(), lng: e.latLng.lng() })) : null;
    // onConfirm (22 Dec): a Confirm button on the map above the tapped point; a tap on it confirms the point.
    const pointMarker = () => {
      if (!point || !g.marker?.AdvancedMarkerElement) return;
      const box = document.createElement('div');
      box.style.cssText = 'display:flex;flex-direction:column;align-items:center;gap:6px;transform:translateY(9px)';
      if (onConfirm) {
        const b = document.createElement('div');
        b.textContent = 'Confirm';
        b.style.cssText = `padding:8px 16px;border-radius:12px;background:${C.text};color:${C.ink};font:700 14px ${FONT};box-shadow:0 1px 6px rgba(0,0,0,.5);cursor:pointer`;
        box.appendChild(b);
      }
      // pointIcon: the kind's icon (a drop, a tree, a flask) in the badge, else a plain dot.
      const dot = document.createElement('div');
      dot.style.cssText = `width:${pointIcon ? 30 : 18}px;height:${pointIcon ? 30 : 18}px;border-radius:50%;box-sizing:border-box;display:flex;align-items:center;justify-content:center;background:${PIN_COLOUR[pointIcon] || '#D4CF5A'};border:3px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.5)`;
      if (pointIcon) dot.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${PIN_ICON[pointIcon]}</svg>`;
      box.appendChild(dot);
      const mk = new g.marker.AdvancedMarkerElement({ map: m, position: point, content: box, zIndex: 20, gmpClickable: !!onConfirm });
      if (onConfirm) mk.addListener('click', () => onConfirm());
      drawn.current.push(mk);
    };
    // pins (22 Dec, Resources): saved water sources, trees and tests as dots; a tap calls onPin(key).
    (pins || []).forEach((p) => {
      if (!g.marker?.AdvancedMarkerElement) return;
      // 22 Dec: an icon in a round badge: water a drop, trees a tree, a soil test a flask.
      const dot = document.createElement('div');
      dot.style.cssText = `width:28px;height:28px;border-radius:50%;display:flex;align-items:center;justify-content:center;box-sizing:border-box;background:${p.colour};border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.5);transform:translateY(50%);cursor:${onPin ? 'pointer' : 'default'}`;
      dot.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${PIN_ICON[p.icon] || ''}</svg>`;
      const mk = new g.marker.AdvancedMarkerElement({ map: m, position: { lat: p.lat, lng: p.lng }, content: dot, zIndex: 8, title: p.title || '', gmpClickable: !!onPin });
      if (onPin) mk.addListener('click', () => onPin(p.key));
      drawn.current.push(mk);
    });
    pointMarker();
    const bounds = new g.LatLngBounds();
    const pick = onSelect && !onPoint ? (z) => () => onSelect(selected === z ? null : z) : null;
    const all = areasOf(record);
    const labOf = (z, i) => (labels[z.zone_id] && !labels[z.zone_id].join ? labels[z.zone_id] : { text: z.name || `Area ${i + 1}` });
    const rootOf = (z) => joinRoot(labels, z.zone_id);
    all.forEach((z, i) => {
      if (rootOf(z) !== z.zone_id) return;    // drawn with the area it was added to
      const group = all.filter((y) => rootOf(y) === z.zone_id);
      const joined = group.length > 1;
      const rings = group.flatMap((y) => ringsOf(y.geometry));
      if (!rings.length) return;
      let lab = labOf(z, i);
      if (lab.gone) return;   // an area she left out of the plan (5 Nov): not drawn, not tappable
      // lab.dim (3 Dec, G2): the other members' land, faded behind hers.
      const faded = !!lab.dim || (selected ? !group.some((y) => y.zone_id === selected) : !!focus?.length && !group.some((y) => focus.includes(y.zone_id)));
      // 17 Nov: picked areas on the approved plan: the others nearly vanish, so the picked ones show at once.
      const FADE = !selected && focus?.length ? 0.06 : 0.3;
      // 18 Nov: a focused area with nothing on it in the season shown (or no labels at all, the take-up screen) is
      // filled in the accent, so a tap or the crop agreement's areas show at once against the faded others.
      if (!selected && focus?.length && !faded && (!lab.colour || lab.outline)) lab = { ...lab, colour: lab.colour || '#D4CF5A', outline: false };
      // The picked area (14 Nov): a white line around it and a lighter fill, so it stands out on the map.
      // lab.sel (17 Nov): one of several areas selected at once (the areas step), as the picked area.
      const sel = (!!selected && !faded) || !!lab.sel;   // a focus (17 Nov) only fades the others, no white line
      const colour = lab.colour || '#ffffff';
      let sx = 0; let sy = 0; let k = 0;
      // Joined areas: one outline around the group, no line between its parts.
      // 20 Nov: a hatched group still to set too (its accent outline).
      if (joined && !lab.dashed) {
        outlineOf(group.flatMap((y) => polysOf(y.geometry).flat())).forEach(([p, q]) => drawn.current.push(new g.Polyline({ map: m, path: [{ lat: p[1], lng: p[0] }, { lat: q[1], lng: q[0] }],
          clickable: false, zIndex: 2, strokeColor: sel ? '#ffffff' : lab.edge || (lab.hatch ? '#D4CF5A' : colour),
          strokeOpacity: sel ? 1 : lab.hatch || lab.edge ? (faded ? FADE : 1) : (lab.colour ? 1 : 0.15) * (faded ? FADE : 1), strokeWeight: sel ? 3 : 1.5 })));
      }
      group.forEach((part) => polysOf(part.geometry).forEach((poly0) => {
        // Its holes as holes (14 Nov): an area inside it is not painted over.
        const paths = poly0.filter((r) => r.length > 2).map((r) => r.map(([lng, lat]) => ({ lat, lng })));
        if (!paths.length) return;
        const path = paths[0];
        path.forEach((q) => { bounds.extend(q); sx += q.lng; sy += q.lat; k += 1; });
        // Still to be set (13 Nov, lab.hatch): Google Maps fills no pattern, so an accent outline (solid since 14 Nov) and a faint fill.
        // 14 Nov: its outline solid in the accent, no longer dashed.
        const poly = new g.Polygon({ map: m, paths, clickable: !!pick, fillColor: lab.hatch ? '#F1F5F9' : colour,
          // lab.heat (4 Dec, the agreements heat map): the fill's opacity itself.
          fillOpacity: (lab.heat ?? (lab.hatch ? 0.1 : lab.outline ? 0.06 : (lab.colour ? (lab.solid ? 0.75 : lab.soil ? 0.3 : 0.55) : 0.15))) * (faded ? FADE : sel ? 0.5 : 1),
          // An area with nothing on it (12 Nov): its line as faint as its fill, not solid white.
          // 20 Nov: a selected area keeps its own edge; its white line is drawn inside it (below).
          // lab.edge (20 Nov): the area's line in that colour whatever its fill (an area with a cover set keeps its line).
          strokeColor: sel && joined ? '#ffffff' : lab.edge || (lab.hatch ? '#D4CF5A' : colour),
          // lab.borderless (3 Dec, the soil layer): a fill only, the property outline drawn on its own.
          strokeOpacity: (joined && !lab.dashed) || lab.borderless ? 0 : sel ? 1 : lab.hatch || lab.edge ? (faded ? FADE : 1) : lab.dashed ? 0 : (lab.colour ? 1 : 0.15) * (faded ? FADE : 1),
          strokeWeight: 1.5, zIndex: sel ? 3 : 1 });
        if (sel && !joined) {
          paths.slice(0, 1).forEach(() => drawn.current.push(new g.Polyline({ map: m, clickable: false, zIndex: 4, strokeColor: '#ffffff', strokeOpacity: 1, strokeWeight: 3,
            path: insetRing(poly0[0]).map(([lng, lat]) => ({ lat, lng })) })));
        }
        // lab.dashed (13 Nov, the members map): a property's outline as a dashed line.
        if (lab.dashed) {
          drawn.current.push(new g.Polyline({ map: m, path: [...path, path[0]], strokeOpacity: 0, clickable: false, zIndex: 2,
            icons: [{ icon: { path: 'M 0,-1 0,1', strokeOpacity: faded ? FADE : 1, strokeColor: colour, strokeWeight: 2, scale: 3 }, offset: '0', repeat: '10px' }] }));
        }
        // Each part opens itself (the leave-out step: undo the join); tapRoot (the plan): the area it is part of.
        if (pick) poly.addListener('click', pick(labels[part.zone_id]?.tapRoot ? z.zone_id : part.zone_id));
        drawn.current.push(poly);
        // lab.stripe (18 Nov): a second crop on the area this season, drawn as stripes in its colour over the fill.
        if (lab.stripe) {
          stripes(poly0).forEach(([a, b]) => drawn.current.push(new g.Polyline({ map: m, path: [{ lat: a[1], lng: a[0] }, { lat: b[1], lng: b[0] }],
            clickable: false, zIndex: 2, strokeColor: lab.stripe, strokeOpacity: faded ? FADE : 0.9, strokeWeight: 3 })));
        }
        // lab.ratoon (1 Dec): a sugarcane ratoon, rows of small dark dots over its fill (as on its bar; hatching is manure).
        if (lab.ratoon) {
          stripes(poly0).forEach(([a, b]) => drawn.current.push(new g.Polyline({ map: m, path: [{ lat: a[1], lng: a[0] }, { lat: b[1], lng: b[0] }],
            clickable: false, zIndex: 2, strokeOpacity: 0,
            icons: [{ icon: { path: g.SymbolPath.CIRCLE, scale: 1.5, strokeWeight: 0, fillColor: RATOON_LINE, fillOpacity: faded ? FADE : 0.7 }, offset: '0', repeat: '9px' }] })));
        }
        // lab.cross (19 Nov): a bio manure before the crop this season, single lines in its colour.
        if (lab.cross) {
          stripes(poly0, 0, -1, MANURE_STEP).forEach(([a, b]) => drawn.current.push(new g.Polyline({ map: m, path: [{ lat: a[1], lng: a[0] }, { lat: b[1], lng: b[0] }],
            clickable: false, zIndex: 2, strokeColor: lab.cross, strokeOpacity: faded ? FADE : 0.9, strokeWeight: 2 })));
        }
      }));
      if (k && !lab.hide && !chipsOff && g.marker?.AdvancedMarkerElement) {   // hide: a shape with no chip (a member's further fields)
        const mk = new g.marker.AdvancedMarkerElement({ map: m, position: { lat: sy / k, lng: sx / k }, gmpClickable: !!pick,
          title: lab.text, content: chip(lab, sel, faded, !!pick) });
        if (pick) mk.addListener('click', pick(z.zone_id));
        drawn.current.push(mk);
        chips.current.push(mk);
      }
    });
    showChips();
    ringsOf(recordOutline(record)).forEach((ring) => {
      const path = ring.map(([lng, lat]) => ({ lat, lng }));
      path.forEach((q) => bounds.extend(q));
      drawn.current.push(new g.Polyline({ map: m, path: [...path, path[0]], strokeOpacity: 0, clickable: false, zIndex: 3,
        icons: [{ icon: { path: 'M 0,-1 0,1', strokeOpacity: 1, strokeColor: '#F1F5F9', strokeWeight: 1.5, scale: 3 }, offset: '0', repeat: '10px' }] }));
    });
    // A picked area: the map centres on it (CP10, 21 Oct); none picked: all her areas.
    const pickedArea = selected && areasOf(record).find((z) => z.zone_id === selected);
    let target = bounds;
    const focused = !pickedArea && focus?.length ? areasOf(record).filter((z) => focus.includes(z.zone_id)) : [];
    if (pickedArea || focused.length) {
      const b = new g.LatLngBounds();
      (pickedArea ? [pickedArea] : focused).forEach((a) => ringsOf(a.geometry).forEach((ring) => ring.forEach(([lng, lat]) => b.extend({ lat, lng }))));
      if (!b.isEmpty()) target = b;
    } else if (fitTo) {
      // 3 Dec: the union maps (Members, Cash, Harvests) all fit every member's land, whatever their filter draws.
      target = new g.LatLngBounds({ lat: fitTo.south, lng: fitTo.west }, { lat: fitTo.north, lng: fitTo.east });
    }
    // Which land, not only which report (13 Nov): a record without a report hash gave every land the same key, so the
    // map stayed on a member's land (G2) when the leader's crop plan opened.
    // 20 Nov: the areas drawn are in the key too: the union maps (Members, Cash, Harvests) have no land id, so moving
    // between those tabs drew new areas but never fitted the map to them.
    const drawnIds = record?.land_id == null ? (record?.zones || []).map((z) => z.zone_id).join(',') : '';
    const fitKey = fitTo && !pickedArea && !focused.length
      ? `box:${fitTo.south}:${fitTo.west}:${fitTo.north}:${fitTo.east}:${fitBottom || ''}`
      : `${record?.land_id ?? ''}:${record?.report_hash_bytes32 || record?.report_hash || ''}:${fitBottom || ''}:${selected || ''}:${(focus || []).join('+')}:${drawnIds}`;
    if (!target.isEmpty() && fitted.current !== fitKey) {
      fitted.current = fitKey;
      // Her areas sit in the part above the card (the card covers the lower part of the screen).
      const full = height === '100%';
      const pad = full ? { top: 80, left: fitSide, right: fitSide, bottom: fitBottom ?? Math.round(window.innerHeight * 0.6) } : 16;
      // fly (3 Dec, Members ⇄ G2): another box than the last one fitted (the union's ⇄ a member's) glides there.
      const box = fitTo ? `${fitTo.south}:${fitTo.west}:${fitTo.north}:${fitTo.east}` : null;
      const glide = fly && full && box && lastBox.current && lastBox.current !== box;
      lastBox.current = box;
      if (glide) {
        const v = fitView(g, target, pad, m.getDiv().clientWidth, m.getDiv().clientHeight);
        flyTo(m, { center: v.center, zoom: v.zoom + closer });
      } else {
        m.fitBounds(target, pad);
        // closer (3 Dec): a little past the fit, the outer edges just off the screen rather than empty map around them.
        if (closer) g.event.addListenerOnce(m, 'idle', () => m.setZoom(m.getZoom() + closer));
      }
    }
  };
  useEffect(draw, [record, labels, selected, focus, onSelect, height, fitBottom, center, zoom, chipsOff, fitTo, closer, plain, labelZoom, landUse, onPoint, point, pins, onPin, onConfirm, pointIcon]); // eslint-disable-line react-hooks/exhaustive-deps
  // 3 Dec: a tap asking for labels while zoomed out past labelZoom zooms in to it, so the labels appear.
  const { shown } = useContext(LabelsCtx);
  useEffect(() => {
    const m = map.current;
    if (shown && labelZoom && m && m.getZoom() < labelZoom) m.setZoom(labelZoom);
  }, [shown]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { drawn.current.forEach((x) => { if (x.setMap) x.setMap(null); else x.map = null; }); dropOverlay(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div style={{ height, width: '100%', background: '#25361f' }} aria-label="Map of your areas">
      <SharedGoogleMap style={{ height: '100%', width: '100%' }} options={G_OPTIONS} listeners={{ zoom_changed: showChips }}
        onLoad={(m) => { map.current = m; m.setZoom(17); m.setCenter({ lat: 11.878671, lng: 78.964561 }); draw(); }}
        onResume={(m) => { map.current = m; draw(); }}
        onPark={() => { drawn.current.forEach((x) => { if (x.setMap) x.setMap(null); else x.map = null; }); drawn.current = []; dropOverlay(); if (tapPoint.current) tapPoint.current.remove(); tapPoint.current = null; map.current = null; }} />
    </div>
  );
}

function LeafletAreaMap({ record, labels = {}, height = 220, selected = null, focus = null, onSelect, fitBottom, center, zoom = 14, chipsOff = false, landUse = null, onLand }) {
  const box = useRef();
  const ready = useLeaflet();
  useEffect(() => {
    if (!ready || !window.L || !box.current || (!record && !center)) return undefined;
    const L = window.L;
    const map = L.map(box.current, { zoomControl: false });
    map.attributionControl.setPrefix(false);
    L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, attribution: 'Esri World Imagery' }).addTo(map);
    // landUse (21 Dec): NRSC's land-use tiles over the imagery, as on the Google map.
    if (landUse) {
      const Tiles = L.TileLayer.extend({ getTileUrl: (c) => landUseTile(landUse, c.x, c.y, c.z) });
      const tl = new Tiles('', { minZoom: LAND_USE_MIN_ZOOM, maxZoom: 19, maxNativeZoom: LAND_USE_MAX_ZOOM, opacity: LAND_USE_OPACITY, attribution: 'NRSC/ISRO', crossOrigin: 'anonymous' }).addTo(map);
      // 22 Dec: a tap names the class from the loaded tile's colour (Leaflet keeps its tiles by 'x:y:z').
      if (onLand) map.on('click', (e) => { if (map.getZoom() >= LAND_USE_MIN_ZOOM) onLand(landUseTapText(landUse, (z, x, y) => tl._tiles?.[`${x}:${y}:${z}`]?.el, Math.min(LAND_USE_MAX_ZOOM, Math.round(map.getZoom())), e.latlng.lat, e.latlng.lng)); });
    }
    if (!record) { map.setView([center.lat, center.lng], zoom); return () => map.remove(); }
    const areas = areasOf(record);
    const group = L.featureGroup().addTo(map);
    const focused = [];
    // 20 Nov: joined areas as one shape, as on the Google map: no line between the parts, one outline around them.
    const groupOf = (r) => areas.filter((y) => y.geometry && joinRoot(labels, y.zone_id) === r);
    const outlined = new Set();
    areas.forEach((z, i) => {
      if (!z.geometry) return;
      const root = joinRoot(labels, z.zone_id);   // 14 Nov: an added area in its neighbour's style, no label of its own
      const joined = groupOf(root).length > 1;
      const own = labels[z.zone_id] && !labels[z.zone_id].join ? labels[z.zone_id] : { text: z.name || `Area ${i + 1}` };
      if (own.gone) return;   // an area she left out of the plan (5 Nov): not drawn, not tappable
      let lab = root === z.zone_id ? own : { ...(labels[root] || {}), hide: true };
      const tapTo = root !== z.zone_id && labels[z.zone_id]?.tapRoot ? root : z.zone_id;
      const faded = selected ? selected !== z.zone_id && joinRoot(labels, selected) !== root
        : !!focus?.length && !focus.includes(z.zone_id) && !focus.some((f) => joinRoot(labels, f) === root);
      const FADE = !selected && focus?.length ? 0.06 : 0.3;   // 17 Nov: as the Google map
      // 18 Nov: a focused area with nothing on it in the season shown (or no labels at all, the take-up screen) is
      // filled in the accent, so a tap or the crop agreement's areas show at once against the faded others.
      if (!selected && focus?.length && !faded && (!lab.colour || lab.outline)) lab = { ...lab, colour: lab.colour || '#D4CF5A', outline: false };
      const sel = (!!selected && !faded) || !!lab.sel;   // a focus (17 Nov) only fades the others, no white line   // 14 Nov: the picked area, a white line and a lighter fill (17 Nov: lab.sel, several)
      const colour = lab.colour || '#ffffff';
      // An area still to be set (13 Nov): hatched, so she sees at once which areas are left (lab.hatch).
      if (lab.hatch) hatchPattern();
      const layer = L.geoJSON(z.geometry, { style: lab.hatch
        ? { color: '#F1F5F9', weight: 2, opacity: faded ? FADE : 1, fillColor: 'url(#nila-hatch)', fillOpacity: faded ? FADE : 1 }
        : { color: lab.edge || colour, weight: 1.5, ...(lab.dashed && !sel ? { dashArray: '6 4', weight: 2 } : {}), opacity: sel || lab.edge ? (faded ? FADE : 1) : (lab.colour ? 1 : 0.15) * (faded ? FADE : 1), fillColor: colour, fillOpacity: (lab.heat ?? (lab.outline ? 0.06 : lab.colour ? (lab.solid ? 0.75 : lab.soil ? 0.3 : 0.55) : 0.15)) * (faded ? FADE : sel ? 0.5 : 1) } });
      // A joined group whatever its fill (a hatched one still to set too): its parts without their own line.
      if (joined && !lab.dashed) layer.setStyle({ opacity: 0 });
      layer.addTo(group);
      if (joined && !lab.dashed && !outlined.has(root)) {
        outlined.add(root);
        const line = sel ? { color: '#ffffff', weight: 3, opacity: 1 } : lab.edge ? { color: lab.edge, weight: 1.5, opacity: faded ? FADE : 1 }
          : lab.hatch ? { color: '#F1F5F9', weight: 2, opacity: faded ? FADE : 1 }
          : { color: colour, weight: 1.5, opacity: (lab.colour ? 1 : 0.15) * (faded ? FADE : 1) };
        outlineOf(groupOf(root).flatMap((y) => polysOf(y.geometry).flat())).forEach(([p, q]) => L.polyline([[p[1], p[0]], [q[1], q[0]]],
          { ...line, interactive: false }).addTo(group));
      }
      // 20 Nov: a selected area's white line inside its own edge (as on the Google map); a joined group's is its outline.
      if (sel && !lab.hatch && !joined) polysOf(z.geometry).forEach((poly0) => L.polyline(insetRing(poly0[0]).map(([lng, lat]) => [lat, lng]),
        { color: '#ffffff', weight: 3, opacity: 1, interactive: false }).addTo(group));
      // 19 Nov: the lines go in the areas' group, not straight on the map: added to the map before it has a view, a
      // line made Leaflet's renderer before the group's polygons drew, and they crashed ("reading 'min'").
      if (lab.stripe) {   // 18 Nov: as on the Google map, the second crop's colour as stripes
        polysOf(z.geometry).forEach((poly0) => stripes(poly0).forEach(([a, b]) => L.polyline([[a[1], a[0]], [b[1], b[0]]],
          { color: lab.stripe, weight: 3, opacity: faded ? FADE : 0.9, interactive: false }).addTo(group)));
      }
      if (lab.ratoon) {   // 1 Dec: a sugarcane ratoon, rows of small dark dots (as on the Google map)
        polysOf(z.geometry).forEach((poly0) => stripes(poly0).forEach(([a, b]) => L.polyline([[a[1], a[0]], [b[1], b[0]]],
          { color: RATOON_LINE, weight: 3, dashArray: '0 9', lineCap: 'round', opacity: faded ? FADE : 0.7, interactive: false }).addTo(group)));
      }
      if (lab.cross) {    // 19 Nov: a bio manure, single lines in its colour
        polysOf(z.geometry).forEach((poly0) => stripes(poly0, 0, -1, MANURE_STEP).forEach(([a, b]) => L.polyline([[a[1], a[0]], [b[1], b[0]]],
          { color: lab.cross, weight: 2, opacity: faded ? FADE : 0.9, interactive: false }).addTo(group)));
      }
      if (focus?.length && !faded) focused.push(layer);
      if (onSelect) layer.on('click', () => onSelect(selected === tapTo ? null : tapTo));
      if (!lab.hide && !chipsOff) layer.bindTooltip(labelEl(lab.text, lab.sub), { permanent: true, direction: 'center', className: 'nila-area-label' });
    });
    const out = recordOutline(record);
    if (out) L.geoJSON(out, { interactive: false, style: { color: '#F1F5F9', weight: 1.5, dashArray: '6 4', fill: false } }).addTo(map);
    // 17 Nov: focused areas (a tapped tile or areas tapped on the map): the map zooms to them, above the half-open card.
    if (focused.length) map.fitBounds(L.featureGroup(focused).getBounds(), { paddingTopLeft: [24, 80], paddingBottomRight: [24, fitBottom ?? Math.round(window.innerHeight * 0.55)] });
    else if (group.getLayers().length) map.fitBounds(group.getBounds(), { padding: [16, 16] });
    return () => map.remove();
  }, [ready, record, labels, selected, focus, onSelect, fitBottom, center, zoom, chipsOff, landUse, onLand]);
  return (
    <>
      <style>{`.nila-area-label{background:${C.ink};color:${C.text};border:0;border-radius:9999px;padding:2px 8px;font:700 11px Inter,system-ui,sans-serif;box-shadow:none;text-align:center}.nila-area-label:before{display:none}`}</style>
      <div ref={box} style={{ height, width: '100%', background: '#25361f' }} aria-label="Map of your areas" />
    </>
  );
}
