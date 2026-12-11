// Route to the field (2 Dec, executive decision; G2): the road part from Google's Routes API (route.js), drawn on our
// map from the union office (or from here) to where Google's route ends, then a dashed walk line to the field's
// nearest edge. "Walk to the field" follows her with the phone's GPS (high accuracy, as the field points screen):
// the dashed line runs from her dot to the field, with the distance and the direction, green once she is in it.
import { useEffect, useMemo, useRef, useState } from 'react';
import SharedGoogleMap from '../shell/SharedGoogleMap';
import MapCard from '../shell/MapCard';
import { C, FONT, R } from '../shell/tokens';
import { useFieldMapLoaded } from '../register/FieldMap';
import { NoRoute, routeTo } from './route';
import { areas, direction, fmtDistance, fmtDuration, inField, insidePoint, metres, nearestEdge } from './walk';

const FAR_M = 30_000;   // farther from the union office than this, the route starts at the office

const STYLE = { width: '100%', height: '100%' };
const OPTIONS = { clickableIcons: false, disableDefaultUI: true, mapTypeId: 'hybrid', gestureHandling: 'greedy' };
const GREEN = '#7FB069';
const T = {
  title: 'Route to the field',
  inField: 'You are in the field',
  offline: 'No route without internet. Walk to the field still works.',
  noRoad: 'Google has no road to this field',
  gpsOff: 'Allow location for this app in your phone settings.',
  finding: 'Finding the route…',
};

function dot(colour) {
  const c = document.createElement('div');
  Object.assign(c.style, { width: '16px', height: '16px', backgroundColor: colour, borderRadius: '50%', border: '3px solid #FFFFFF',
    boxShadow: '0 1px 4px rgba(0,0,0,0.4)', transform: 'translate(0%, 50%)' });
  return c;
}

const paths = (g) => (g?.type === 'Polygon' ? [g.coordinates] : g?.type === 'MultiPolygon' ? g.coordinates : [])
  .map((poly) => poly.map((ring) => ring.map(([lng, lat]) => ({ lat, lng }))));

/** The map: her fields (the chosen one highlighted), the road route, the dashed walk line and the dots. */
function RouteMap({ fields, sel, route, walkFrom, walkTo, me, near }) {
  const { ok } = useFieldMapLoaded();
  const map = useRef(null);
  const drawn = useRef([]);
  const fitted = useRef('');
  const draw = () => {
    const m = map.current; const g = window.google?.maps;
    if (!m || !g) return;
    drawn.current.forEach((x) => { if (x.setMap) x.setMap(null); else x.map = null; });
    drawn.current = [];
    fields.forEach((f, i) => paths(f.geometry).forEach((p) => drawn.current.push(new g.Polygon({ map: m, paths: p, clickable: false,
      strokeColor: i === sel ? (near ? GREEN : C.accent) : '#FFFFFF', strokeWeight: i === sel ? 3 : 1.5, strokeOpacity: 1,
      fillColor: i === sel ? (near ? GREEN : C.accent) : '#FFFFFF', fillOpacity: i === sel ? 0.25 : 0.06 }))));
    if (route?.path?.length) drawn.current.push(new g.Polyline({ map: m, path: route.path, clickable: false, strokeColor: C.accent, strokeWeight: 5, strokeOpacity: 0.9 }));
    if (walkFrom && walkTo) drawn.current.push(new g.Polyline({ map: m, path: [walkFrom, walkTo], clickable: false, strokeOpacity: 0,
      icons: [{ icon: { path: 'M 0,-1 0,1', strokeOpacity: 1, strokeColor: near ? GREEN : '#FFFFFF', strokeWeight: 3, scale: 3 }, offset: '0', repeat: '12px' }] }));
    if (g.marker?.AdvancedMarkerElement) {
      // The union office: the shared map's own marker (SharedGoogleMap), as on every map.
      if (me) drawn.current.push(new g.marker.AdvancedMarkerElement({ map: m, position: me, content: dot('#3B82F6') }));
    }
    // Fit once per route (and per field): the route, the field and her dot; then she moves the map herself.
    const sig = `${sel}|${route?.path?.length || 0}|${!!me}`;
    if (fitted.current !== sig) {
      fitted.current = sig;
      const b = new g.LatLngBounds();
      paths(fields[sel]?.geometry).flat(2).forEach((p) => b.extend(p));
      (route?.path || []).forEach((p) => b.extend(p));
      if (me) b.extend(me);
      if (!b.isEmpty()) m.fitBounds(b, { top: 80, bottom: Math.round(window.innerHeight * 0.45), left: 32, right: 32 });
    }
  };
  useEffect(draw);   // every render: a handful of shapes, the dot moves with her
  useEffect(() => () => drawn.current.forEach((x) => { if (x.setMap) x.setMap(null); else x.map = null; }), []);
  if (!ok) return <div style={{ ...STYLE, background: C.ink }} />;
  return <SharedGoogleMap style={STYLE} options={OPTIONS} onLoad={(m) => { map.current = m; fitted.current = ''; draw(); }}
    onPark={() => { drawn.current.forEach((x) => { if (x.setMap) x.setMap(null); else x.map = null; }); drawn.current = []; map.current = null; }} />;
}

RouteMap.ownMap = true;   // not the shell's land map: the Sheet draws it behind its card (as BorderMap, plan/ui.jsx)

/** fields: [{ name, geometry }] (her title's fields); office: { lat, lng } of the union, or null.
 *  2 Dec (executive decision): opens on the route at once, from where the leader is (the office without a location),
 *  the GPS following her; fields less than 100 m apart are one area, chips only when there are several areas. */
export default function RouteToField({ fields, office, onBack }) {
  const groups = useMemo(() => areas(fields, 100), [fields]);
  const [sel, setSel] = useState(0);
  const [start, setStart] = useState(null);       // where the route starts: her first fix, else the office
  const [route, setRoute] = useState(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState(null);
  const [me, setMe] = useState(null);
  const target = groups[sel];
  const dest = useMemo(() => (target ? insidePoint(target.geometry) : null), [target]);

  // The GPS from the moment the screen opens until she leaves it (high accuracy, as the field points screen). Her
  // first fix is where the route starts; no fix within 15 s (or no permission): the union office.
  // 6 Dec: a first fix more than 30 km from the union office (a leader away from the union) starts at the office.
  useEffect(() => {
    let first = true;
    const fallback = setTimeout(() => { if (first) { first = false; setStart(office || null); if (!office) { setBusy(false); setError(T.gpsOff); } } }, 15_000);
    if (!navigator.geolocation?.watchPosition) { clearTimeout(fallback); setStart(office || null); return undefined; }
    const id = navigator.geolocation.watchPosition(
      (p) => {
        const at = { lat: p.coords.latitude, lng: p.coords.longitude };
        setMe(at);
        if (first) { first = false; clearTimeout(fallback); setStart(office && metres(at, office) > FAR_M ? office : at); }
      },
      (e) => {
        if (e.code === 1 && first) { first = false; clearTimeout(fallback); setStart(office || null); setError(office ? null : T.gpsOff); if (!office) setBusy(false); }
      },
      { enableHighAccuracy: true, maximumAge: 0 });
    return () => { clearTimeout(fallback); navigator.geolocation.clearWatch(id); };
  }, [office]);

  // One route request per area (and start); kept for the day on this phone.
  useEffect(() => {
    if (!start || !dest) return undefined;
    let live = true;
    setBusy(true); setError(null); setRoute(null);
    if (!navigator.onLine) { setBusy(false); setError(T.offline); return undefined; }
    routeTo(start, dest).then((r) => { if (live) setRoute(r); })
      .catch((e) => { if (live) setError(e instanceof NoRoute ? T.noRoad : navigator.onLine ? e.message : T.offline); })
      .finally(() => { if (live) setBusy(false); });
    return () => { live = false; };
  }, [start, dest]);

  // 11 Dec: a phone more than 30 km from the field (the route then starts at the office) is left off the map, the walk
  // line and the live line: the map stays on the route.
  const here = me && dest && metres(me, dest) <= FAR_M ? me : null;
  // The dashed walk line: from where Google's route ends to the area's nearest edge (from her dot without a route).
  const walkFrom = route?.path?.at(-1) || here || start || null;
  const edge = walkFrom && target ? nearestEdge(walkFrom, target.geometry) : null;
  const meEdge = here && target ? nearestEdge(here, target.geometry) : null;
  const inside = here && target ? inField(here, target.geometry) : false;
  const summary = route ? `Road ${fmtDistance(route.m)} · ${fmtDuration(route.s)}${edge ? `, then walk ${fmtDistance(edge.m)}` : ''}`
    : busy ? T.finding : null;
  const live = inside ? T.inField : meEdge ? `${fmtDistance(meEdge.m)} ${direction(here, meEdge)}` : null;

  return (
    <MapCard full={false} header={{ title: T.title, onBack }}
      map={<RouteMap fields={groups} sel={sel} route={route} walkFrom={walkFrom} walkTo={edge}
        me={here} near={inside} />}
      style={{ fontFamily: FONT, color: C.text, fontSize: 14, lineHeight: 1.5 }}>
      <div style={{ padding: '0 14px', display: 'flex', flexDirection: 'column', gap: 12 }}>
        {groups.length > 1 && (
          <div role="radiogroup" aria-label="Area" style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {groups.map((g, i) => (
              <button key={i} type="button" role="radio" aria-checked={i === sel} onClick={() => setSel(i)}
                style={{ height: 32, padding: '0 12px', borderRadius: R.round, border: 0, background: i === sel ? C.accent : C.raised,
                  color: i === sel ? C.ink : C.text, fontFamily: FONT, fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>{g.name}</button>
            ))}
          </div>
        )}
        {summary && <div style={{ color: C.muted }}>{summary}</div>}
        {live && <div role="status" style={{ fontSize: 16, fontWeight: 700, color: inside ? GREEN : C.text }}>{live}</div>}
        {error && <div role="alert" style={{ color: C.coral }}>{error}</div>}
      </div>
    </MapCard>
  );
}
