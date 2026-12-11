// One Google map per session (3 Dec, executive decision: Nila users always stay in the same area, and every new
// Google map is a map load). The map is made once; each screen that shows a Google map (the shell's AreaMap, BorderMap,
// the route to the field, the field points map) borrows it: the map's box moves into that screen's box. The screen on
// top holds it; the one underneath is parked (its shapes taken off, its view kept) and gets the map back, at the same
// view, when the screen on top closes.
import { useEffect, useRef } from 'react';
import { useUnionOffice } from '../union/office';

/** The map ID of the one map: '81119d65…' carries the plain style for Terrain; satellite is the same under any style. */
export const SHARED_MAP_ID = '81119d6581b9e7e7a739d081';

// Every option any screen sets, at its default: a screen's own options go on top, so nothing of the screen before stays.
const BASE = { mapTypeId: 'satellite', disableDefaultUI: true, gestureHandling: 'greedy', draggable: true, scrollwheel: true,
  keyboardShortcuts: false, clickableIcons: false, zoomControl: false, streetViewControl: false, fullscreenControl: false,
  mapTypeControl: false, rotateControl: false, tilt: 0, maxZoom: null };

let map = null;
let div = null;
let officeMark = null;   // the union office (8 Dec, executive decision: the same marker on every map); stays on the one map

// A white house (8 Dec: the icon only): the union office, the same on every screen.
const OFFICE_SVG = '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#F1F5F9" stroke-width="2.2" '
  + 'stroke-linecap="round" stroke-linejoin="round"><path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-5h4v5"/></svg>';
function placeOffice(g, at) {
  if (!map || !at || !g?.marker?.AdvancedMarkerElement) return;
  // 11 Dec: back on the map when it fell off (a map type switch could leave it off).
  if (officeMark) { officeMark.position = at; if (officeMark.map !== map) officeMark.map = map; return; }
  const el = document.createElement('div');
  el.style.cssText = 'display:flex;filter:drop-shadow(0 1px 2px rgba(0,0,0,.8))';   // readable on any imagery
  el.title = 'Union office';
  // 8 Dec (executive decision): zoomed in (14 and up) a dot only, zoomed out the house.
  const DOT = '<div style="width:16px;height:16px;border-radius:50%;background:#F1F5F9;border:3px solid #1F2733"></div>';
  let shown = null;
  const look = () => {
    const house = (map.getZoom() ?? 0) < 14;
    if (house === shown) return;
    shown = house;
    el.innerHTML = house ? OFFICE_SVG : DOT;
  };
  look();
  map.addListener('zoom_changed', look);
  officeMark = new g.marker.AdvancedMarkerElement({ map, position: at, content: el, zIndex: 0 });
}
const holders = [];   // the screens showing the map, the one on top last

const own = (o) => { const { mapId, ...rest } = o || {}; return rest; };   // the map ID is set once, when the map is made

function attach(h, first) {
  h.box.appendChild(div);
  map.setOptions({ ...BASE, ...own(h.latest.current.options) });
  if (!first && h.view) { map.setCenter(h.view.c); map.setZoom(h.view.z); }
  h.ls = Object.keys(h.latest.current.listeners || {}).map((e) => map.addListener(e, (...a) => h.latest.current.listeners?.[e]?.(...a)));
  if (officeMark && officeMark.map !== map) officeMark.map = map;
  const { onLoad, onResume } = h.latest.current;
  (first ? onLoad : onResume || onLoad)?.(map);
}

function park(h) {
  h.view = map.getCenter() ? { c: map.getCenter(), z: map.getZoom() } : null;
  (h.ls || []).forEach((l) => l.remove());
  h.ls = [];
  h.latest.current.onPark?.();
}

/** As @react-google-maps/api's GoogleMap, on the one map: onLoad(map) when first shown, onResume(map) when it comes back
 *  (default onLoad; the view is already as it was), onPark() when another screen takes it or this one closes (take
 *  every shape off the map there). listeners: { event: fn } on the map while this screen holds it. */
export default function SharedGoogleMap({ options, onLoad, onResume, onPark, listeners, style }) {
  const box = useRef(null);
  const latest = useRef({});
  const office = useUnionOffice();
  const officeRef = useRef(office);
  officeRef.current = office;
  useEffect(() => { placeOffice(window.google?.maps, office); }, [office]);
  latest.current = { options, onLoad, onResume, onPark, listeners };
  useEffect(() => {
    const g = window.google?.maps;
    if (!g || !box.current) return undefined;
    if (!map) {
      div = document.createElement('div');
      div.style.cssText = 'width:100%;height:100%';
      map = new g.Map(div, { ...BASE, ...own(latest.current.options), mapId: SHARED_MAP_ID, isFractionalZoomEnabled: true });
      // 11 Dec: a switch between satellite and the plain map drops the office marker at times: put it back.
      map.addListener('maptypeid_changed', () => { if (officeMark) { officeMark.map = null; officeMark.map = map; } });
    }
    const h = { box: box.current, latest, ls: [], view: null };
    const top = holders.at(-1);
    if (top) park(top);
    holders.push(h);
    attach(h, true);
    placeOffice(g, officeRef.current);
    return () => {
      const i = holders.indexOf(h);
      if (i < 0) return;
      park(h);
      holders.splice(i, 1);
      if (i === holders.length && holders.length) attach(holders.at(-1), false);
      else if (!holders.length) div.remove();
    };
  }, []);
  // New options while this screen holds the map (the field points map between fixed and panning).
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (map && holders.at(-1)?.latest === latest) map.setOptions({ ...BASE, ...own(options) });
  }, [options]);
  return <div ref={box} style={style} />;
}
