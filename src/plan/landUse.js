// Land use under the Soil fill (21 Dec, executive decision): NRSC's SISDP land use and land cover, 1:10,000, mapped
// 2016–19, read by the phone straight from Bhuvan Panchayat's map service (no node), in NRSC's own colours. Bhuvan's
// thematic policy asks the source to be cited: the map chip carries it (LAND_USE_SOURCE).
const WMS = 'https://bhuvanpanchayat.nrsc.gov.in/geoserver2/SISDP_P2/wms';
const LAYER = 'SISDP_P2:LULC_PHASE_II';

// The classes by NRSC's codes (REG_DESCRI: ALCLCL01 single crop, ALCLCL02 multiple crop, ALFLFL01 fallow;
// LULC_1 'WL' every wasteland: salt affected, waterlogged, gullied, rocky, scrub; 'WB' every water body).
// key: the legend top right (MapStage), NRSC's class names with the colour each class shows at 4× (TILE_PX): its fill
// and pattern blended, sampled from NRSC's tiles around the union (21 Dec); classes not found there are left out.
export const LAND_USE = {
  // 22 Dec (executive decision): 'Crop seasons' (was Crops a year), 'Land condition' (was Problem land).
  crops: { name: 'Crop seasons', cql: "REG_DESCRI IN ('ALCLCL01','ALCLCL02','ALFLFL01')",
    key: [['One season', '#fcf676'], ['Two or more seasons', '#f3e095'], ['Fallow', '#bb997f']] },
  problem: { name: 'Land condition', cql: "LULC_1='WL'",
    key: [['Saline', '#e5aaf2'], ['Saline-sodic', '#ae80fb'], ['Sodic', '#daa1e4'], ['Barren rocky', '#fa98f5'], ['Stony waste', '#dd7eed'],
      ['Dense scrub', '#f937fb'], ['Sparse scrub', '#a22a9d']],
    // 22 Dec: our own readings on top (saltFlag.js), in the legend under NRSC's classes; never used to read a tile.
    ours: [['Salty (our reading)', '#e5aaf2'], ['Turning salty', '#e5aaf2', 'dashed']] },
  // 21 Dec: ponds and tanks under ~2 ha left out (1.7e-6 square degrees here): the small ones on the map were all false.
  // Rivers, streams and canals are long and thin, so they stay whatever their area.
  water: { name: 'Water sources', cql: "LULC_1='WB' AND (LULC_2 NOT IN ('WBLP','WBRT') OR area(the_geom) > 0.0000017)",
    key: [['Reservoir / tank', '#56a4cc'], ['Lake / pond', '#6098f7'], ['River', '#0833c6'], ['Canal', '#3b44f3']] },
};
// 22 Dec (executive decision): our own views beside NRSC's, in the same legend: Trees = the canopy Meta's 1 m map sees
// (the node, plan/canopy.py) and the trees the leaders registered (Resources).
export const CANOPY_GREEN = '#4caf50';
export const OWN_VIEWS = {
  trees: { name: 'Trees', key: [['Tree canopy (satellite)', CANOPY_GREEN]], source: 'Meta canopy height, 2010' },
};
/** 22 Dec: the class of the view's patch at pixel (px, py) of a loaded tile, from its colour: no call to NRSC. The tile's
 *  pixels around the point (a 33 px square at 4×, about 8 on the screen) averaged, as the legend's colours were sampled,
 *  and the nearest legend colour taken; null where the tile is empty there. The tile must be loaded with CORS. */
const probe = typeof document !== 'undefined' ? document.createElement('canvas') : null;
export function landUseClassAt(cql, img, px, py) {
  const view = Object.values(LAND_USE).find((v) => v.cql === cql);
  if (!view || !probe || !img?.naturalWidth) return null;
  const r = 16; const w = 2 * r + 1;
  probe.width = w; probe.height = w;
  const cx = probe.getContext('2d', { willReadFrequently: true });
  cx.clearRect(0, 0, w, w);
  cx.drawImage(img, px - r, py - r, w, w, 0, 0, w, w);
  let d;
  try { d = cx.getImageData(0, 0, w, w).data; } catch { return null; }
  let n = 0; let R0 = 0; let G0 = 0; let B0 = 0;
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 128) { n += 1; R0 += d[i]; G0 += d[i + 1]; B0 += d[i + 2]; }
  if (n < (w * w) / 4) return null;
  const c = [R0 / n, G0 / n, B0 / n];
  const rgb = (h) => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16));
  let best = null; let bd = Infinity;
  view.key.forEach(([name, hex]) => { const e = rgb(hex); const dd = (e[0] - c[0]) ** 2 + (e[1] - c[1]) ** 2 + (e[2] - c[2]) ** 2; if (dd < bd) { bd = dd; best = name; } });
  return best;
}

export const LAND_USE_SOURCE = 'NRSC 2016–19';
// Below this zoom no tiles: the map is drawn for villages, and a whole district's tile is heavy on NRSC's server.
export const LAND_USE_MIN_ZOOM = 12;
// Above this zoom the tiles of this zoom, enlarged (AreaMap): no more detail at 1:10,000, far fewer calls to NRSC.
export const LAND_USE_MAX_ZOOM = 16;
// 21 Dec: at 4× the patterns blend into a solid colour; the land under it shows through.
export const LAND_USE_OPACITY = 0.4;

const R = 20037508.342789244;
// 21 Dec (executive decision): each 256 px tile fetched at 4×: NRSC draws its class names into the tiles (no option to
// leave them out), and scaled down they shrink to a blur; the legend names the classes instead. ~16 KB a tile.
export const TILE_PX = 1024;

/** One 256 px web-mercator tile (x, y, z) of the classes in cql, as a WMS GetMap URL. */
export function landUseTile(cql, x, y, z) {
  const size = (2 * R) / 2 ** z;
  const minX = -R + x * size;
  const maxY = R - y * size;
  return `${WMS}?SERVICE=WMS&VERSION=1.1.1&REQUEST=GetMap&LAYERS=${LAYER}&STYLES=&SRS=EPSG:3857`
    + `&BBOX=${minX},${maxY - size},${minX + size},${maxY}&WIDTH=${TILE_PX}&HEIGHT=${TILE_PX}&FORMAT=image/png&TRANSPARENT=true`
    + `&CQL_FILTER=${encodeURIComponent(cql)}`;
}
