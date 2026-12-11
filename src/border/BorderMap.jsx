// The border map of L2a–L4 (boards LeaderBorder*): her points and the shapes per field on the satellite basemap,
// pan and zoom. Dashed white = to check, accent = being checked, solid white = accepted; numbered pins.
// The Google satellite map, with the same key and loader as the member's R5–R8 map (src/register/FieldMap.jsx,
// executive decision 21 Oct); the Leaflet/Esri map only when Google Maps cannot load (offline, a refused key).
import { useEffect, useRef } from 'react';
import { googlePaths, hatch } from './overlap';
import SharedGoogleMap from '../shell/SharedGoogleMap';
import { useFieldMapLoaded } from '../register/FieldMap';
import { useLeaflet } from '../plan/AreaMap';
import { C } from '../shell/tokens';
import { shapeFor } from './api';

// The field's number on its soil's colour once a soil is chosen (13 Nov); dark figures on the light sandy soil.
export const soilInk = (c) => (c === '#D9C38A' ? C.ink : C.text);
const pinHtml = (n, on, soil) => {
  const el = document.createElement('span');
  el.textContent = String(n);
  const bg = on ? C.accent : soil || C.raised;
  el.style.cssText = `width:24px;height:24px;border-radius:9999px;display:flex;align-items:center;justify-content:center;font:700 14px Inter,system-ui,sans-serif;background:${bg};color:${on ? C.ink : soil ? soilInk(soil) : C.text}`;
  return el;
};

/**
 * fields: the job's fields; plan: field n → shape id (the job's, or a preview); active: the field being
 * checked (or drawn); drawing: show the points only, in accent; onField(n): a pin or shape was tapped.
 */
/** A field's soil on the map (13 Nov): an earth colour per soil (1 red, 2 black, 3 sandy, 4 clay / tank silt, 5 gravelly),
 *  as on the soil chips. `soils`: field n → soil (the job's, with the one just picked). */
export const GREY = '#d9dcdf';   // other members' land titles, hatched (16 Nov)
export const RED = '#e5484d';           // a drawn shape that overlaps one
export const SOIL_COLOUR = { 1: '#B5562F', 2: '#3A3330', 3: '#D9C38A', 4: '#6F8696', 5: '#9A8C74' };

export default function BorderMap(props) {
  const { ok } = useFieldMapLoaded();
  return ok ? <GoogleBorderMap {...props} /> : <LeafletBorderMap {...props} />;
}
BorderMap.ownMap = true;   // not the shell's land map: a Sheet draws it behind its card (plan/ui.jsx)

// maxZoom 20: satellite imagery stops there in rural Tamil Nadu (zoom 22 tiles answer 404); no + / − buttons.
const G_OPTIONS = { mapTypeId: 'satellite', disableDefaultUI: true, zoomControl: false, maxZoom: 20, gestureHandling: 'greedy', tilt: 0,
  clickableIcons: false, mapId: '81119d6581b9e7e7a739d081' };   // 3 Dec: as AreaMap (satellite is the same under any style)

/** Google: the same drawing rules as below, on the satellite map. */
// cut (11 Dec): Split's line [[lng, lat], [lng, lat]], dashed in the accent.
function GoogleBorderMap({ fields = [], plan = {}, active, shapeOverride, drawing, onField, others = [], red = {}, height = 360, fitBottom, plots = [], plotOn, onPlot, soils = {}, cut = null }) {
  const map = useRef(null);
  const drawn = useRef([]);
  const fitKey = useRef();
  const draw = () => {
    const m = map.current; const g = window.google?.maps;
    if (!m || !g) return;
    drawn.current.forEach((x) => { if (x.setMap) x.setMap(null); else x.map = null; });
    drawn.current = [];
    const bounds = new g.LatLngBounds(); const focus = new g.LatLngBounds(); let hasFocus = false;
    // Other members' land titles (16 Nov): grey, under everything; a field's drawn shape that overlaps one: red.
    const gpaths = googlePaths;   // every part of a Polygon or MultiPolygon (overlap.js)
    others.forEach((o) => hatch(o.geometry).forEach(([a, b]) => drawn.current.push(new g.Polyline({ map: m, clickable: false,
      path: [{ lat: a[0], lng: a[1] }, { lat: b[0], lng: b[1] }], strokeColor: GREY, strokeOpacity: 0.8, strokeWeight: 1.5 }))));
    Object.values(red).forEach((geo) => drawn.current.push(new g.Polygon({ map: m, paths: gpaths(geo), clickable: false,
      strokeColor: RED, strokeOpacity: 1, strokeWeight: 2, fillColor: RED, fillOpacity: 0.4 })));
    if (cut) drawn.current.push(new g.Polyline({ map: m, path: cut.map(([lng, lat]) => ({ lat, lng })), strokeOpacity: 0, clickable: false, zIndex: 5,
      icons: [{ icon: { path: 'M 0,-1 0,1', strokeOpacity: 1, strokeColor: C.accent, strokeWeight: 3, scale: 3 }, offset: '0', repeat: '12px' }] }));
    fields.forEach((f) => {
      const on = f.n === active;
      const shape = drawing && f.state === 'drawing' ? null
        : on && shapeOverride ? f.shapes?.find((s) => s.id === shapeOverride) : shapeFor(f, plan);
      // Every part's outer ring (16 Nov): a MultiPolygon shape was read as one ring of polygons, so Google got
      // arrays for lat and lng, threw, and the app crashed on that shape tile.
      const paths = gpaths(shape?.geometry).filter((path) => path.length);
      if (paths.length) {
        const accepted = !!f.accepted && !on;
        const dashed = !on && !accepted;
        const soil = SOIL_COLOUR[soils[f.n] || f.soil];
        const poly = new g.Polygon({ map: m, paths, clickable: !!onField,
          strokeColor: on ? C.accent : '#ffffff', strokeOpacity: dashed ? 0 : 1, strokeWeight: on ? 3 : 2,
          fillColor: soil || (on ? C.accent : '#ffffff'), fillOpacity: soil ? 0.5 : on ? 0.28 : accepted ? 0.08 : 0 });
        if (onField) poly.addListener('click', () => onField(f.n));
        drawn.current.push(poly);
        paths.forEach((path) => {
          if (dashed) {   // dashed white = to check (a dashed polyline over the outline)
            drawn.current.push(new g.Polyline({ map: m, path: [...path, path[0]], strokeOpacity: 0, clickable: false,
              icons: [{ icon: { path: 'M 0,-1 0,1', strokeOpacity: 1, strokeColor: '#ffffff', scale: 2 }, offset: '0', repeat: '10px' }] }));
          }
          path.forEach((q) => { bounds.extend(q); if (on) { focus.extend(q); hasFocus = true; } });
        });
      }
      const p = f.moved || f.point;
      if (p) {
        const pinOn = on || (drawing && f.state === 'drawing');
        if (g.marker?.AdvancedMarkerElement) {
          const mk = new g.marker.AdvancedMarkerElement({ map: m, position: { lat: p.lat, lng: p.lng }, content: pinHtml(f.n, pinOn, SOIL_COLOUR[soils[f.n] || f.soil]), gmpClickable: !!onField });
          if (onField) mk.addListener('click', () => onField(f.n));
          drawn.current.push(mk);
        }
        bounds.extend(p);
        if (on && !shape) { focus.extend(p); hasFocus = true; }
      }
    });
    // Neighbour plots (28 Oct): a thin dotted outline; the one picked in amber. A tap opens its choices.
    plots.forEach((p) => {
      const paths = gpaths(p.geometry).filter((path) => path.length);   // every part (16 Nov), as the fields' shapes
      if (!paths.length) return;
      const on = p.id === plotOn;
      const poly = new g.Polygon({ map: m, paths, clickable: !!onPlot, strokeOpacity: on ? 1 : 0, strokeColor: C.accent, strokeWeight: 2,
        fillColor: on ? C.accent : '#ffffff', fillOpacity: on ? 0.2 : 0.04 });
      if (onPlot) poly.addListener('click', () => onPlot(p.id));
      drawn.current.push(poly);
      if (!on) {
        paths.forEach((path) => drawn.current.push(new g.Polyline({ map: m, path: [...path, path[0]], strokeOpacity: 0, clickable: false,
          icons: [{ icon: { path: g.SymbolPath.CIRCLE, fillOpacity: 1, fillColor: '#ffffff', strokeOpacity: 0, scale: 1.5 }, offset: '0', repeat: '8px' }] })));
      }
    });
    const key = `${active || 'all'}:${fields.length}`;
    if (fitKey.current !== key && !bounds.isEmpty()) {
      fitKey.current = key;
      // Full height behind a card (26 Oct): the fields sit in the part above the card.
      m.fitBounds(hasFocus ? focus : bounds, fitBottom ? { top: 72, left: 32, right: 32, bottom: fitBottom } : 32);
    }
  };
  useEffect(draw); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { drawn.current.forEach((x) => { if (x.setMap) x.setMap(null); else x.map = null; }); }, []);
  return (
    <div style={{ height, width: '100%' }} aria-label="Satellite map with field shapes">
      <SharedGoogleMap style={{ height: '100%', width: '100%' }} options={G_OPTIONS}
        onLoad={(m) => { map.current = m; fitKey.current = undefined; m.setZoom(18); m.setCenter(fields[0]?.point ? { lat: fields[0].point.lat, lng: fields[0].point.lng } : { lat: 11.878671, lng: 78.964561 }); draw(); }}
        onResume={(m) => { map.current = m; draw(); }}
        onPark={() => { drawn.current.forEach((x) => { if (x.setMap) x.setMap(null); else x.map = null; }); drawn.current = []; map.current = null; }} />
    </div>
  );
}

/** Leaflet + Esri: only when Google Maps cannot load. */
function LeafletBorderMap({ fields = [], plan = {}, active, shapeOverride, drawing, onField, others = [], red = {}, height = 360, plots = [], plotOn, onPlot, soils = {}, cut = null }) {
  const ready = useLeaflet();
  const box = useRef();
  const map = useRef();
  const layer = useRef();
  const fitKey = useRef();
  useEffect(() => {
    if (!ready || !box.current || map.current) return undefined;
    const L = window.L;
    const m = L.map(box.current, { zoomControl: false });
    m.attributionControl.setPrefix(false);
    L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, attribution: 'Esri World Imagery' }).addTo(m);
    layer.current = L.featureGroup().addTo(m);
    map.current = m;
    return () => { m.remove(); map.current = undefined; fitKey.current = undefined; };
  }, [ready]);
  useEffect(() => {
    const m = map.current;
    if (!ready || !m) return;
    const L = window.L;
    const g = layer.current;
    g.clearLayers();
    const focus = [];
    others.forEach((o) => hatch(o.geometry).forEach((seg) => L.polyline(seg, { color: GREY, weight: 1.5, opacity: 0.8, interactive: false }).addTo(g)));
    Object.values(red).forEach((geo) => L.geoJSON(geo, { style: { color: RED, weight: 2, fillColor: RED, fillOpacity: 0.4 }, interactive: false }).addTo(g));
    if (cut) L.polyline(cut.map(([lng, lat]) => [lat, lng]), { color: C.accent, weight: 3, dashArray: '6 6', interactive: false }).addTo(g);
    fields.forEach((f) => {
      const on = f.n === active;
      const shape = drawing && f.state === 'drawing' ? null
        : on && shapeOverride ? f.shapes?.find((s) => s.id === shapeOverride) : shapeFor(f, plan);
      if (shape?.geometry) {
        const accepted = !!f.accepted && !on;
        const soil = SOIL_COLOUR[soils[f.n] || f.soil];
        const base = on ? { color: C.accent, weight: 3, fillColor: C.accent, fillOpacity: 0.28 }
          : accepted ? { color: '#ffffff', weight: 2, fillOpacity: 0.08, fillColor: '#ffffff' }
            : { color: '#ffffff', weight: 1.5, dashArray: '6 4', fillOpacity: 0 };
        const style = soil ? { ...base, fillColor: soil, fillOpacity: 0.5 } : base;
        const shp = L.geoJSON(shape.geometry, { style });
        if (onField) shp.on('click', () => onField(f.n));
        shp.addTo(g);
        if (on) focus.push(shp.getBounds());
      }
      const p = f.moved || f.point;
      if (p) {
        const pinOn = on || (drawing && f.state === 'drawing');
        const mk = L.marker([p.lat, p.lng], { icon: L.divIcon({ html: pinHtml(f.n, pinOn, SOIL_COLOUR[soils[f.n] || f.soil]), className: '', iconSize: [24, 24] }), keyboard: false });
        if (onField) mk.on('click', () => onField(f.n));
        mk.addTo(g);
        if (on && !shape) focus.push(L.latLngBounds([p.lat, p.lng], [p.lat, p.lng]).pad(0.002));
      }
    });
    plots.forEach((p) => {
      const on = p.id === plotOn;
      const shp = L.geoJSON(p.geometry, { style: on ? { color: C.accent, weight: 2, fillColor: C.accent, fillOpacity: 0.2 }
        : { color: '#ffffff', weight: 1.5, dashArray: '1 6', fillOpacity: 0.04, fillColor: '#ffffff' } });
      if (onPlot) shp.on('click', () => onPlot(p.id));
      shp.addTo(g);
    });
    // Fit once per view (all fields, or the field being checked); later redraws keep her pan and zoom.
    const key = `${active || 'all'}:${fields.length}`;
    if (fitKey.current !== key && g.getLayers().length) {
      fitKey.current = key;
      const b = focus.length ? focus.reduce((a, x) => a.extend(x), L.latLngBounds(focus[0].getSouthWest(), focus[0].getNorthEast())) : g.getBounds();
      m.fitBounds(b, { padding: [32, 32], maxZoom: 18 });
    }
  }, [ready, fields, plan, active, shapeOverride, drawing, onField, plots, plotOn, onPlot, JSON.stringify(soils), others, red, JSON.stringify(cut)]); // eslint-disable-line react-hooks/exhaustive-deps
  return <div ref={box} style={{ height, width: '100%', background: '#25361f' }} aria-label="Satellite map with field shapes" />;
}

/** A small picture of one shape for the L3 thumbnails (no tiles: the outline in its own box). */
export function ShapeThumb({ geometry, size = 72 }) {
  // Every part's outer ring (13 Nov: a MultiPolygon shape was read as one ring of polygons, "M NaN NaN").
  const rings = (geometry?.type === 'MultiPolygon' ? (geometry.coordinates || []).map((p) => p[0] || [])
    : [geometry?.coordinates?.[0] || []]).filter((r) => r.length && r.every((q) => Number.isFinite(q[0]) && Number.isFinite(q[1])));
  if (!rings.length) return <div style={{ width: size, height: size }} />;
  const all = rings.flat();
  const xs = all.map((q) => q[0]); const ys = all.map((q) => q[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const k = (size - 12) / Math.max(x1 - x0, y1 - y0, 1e-9);
  const d = rings.map((ring) => `${ring.map((q, i) => `${i ? 'L' : 'M'}${(6 + (q[0] - x0) * k).toFixed(1)} ${(size - 6 - (q[1] - y0) * k).toFixed(1)}`).join(' ')} Z`).join(' ');
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ display: 'block' }}>
      <rect width={size} height={size} fill="#25361f" />
      <path d={d} fill="rgba(212,207,90,0.28)" stroke={C.accent} strokeWidth="2" />
    </svg>
  );
}
