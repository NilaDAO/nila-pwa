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
  crops: { name: 'Crops a year', cql: "REG_DESCRI IN ('ALCLCL01','ALCLCL02','ALFLFL01')",
    key: [['Single crop', '#fcf676'], ['Multiple crop', '#f3e095'], ['Fallow', '#bb997f']] },
  problem: { name: 'Problem land', cql: "LULC_1='WL'",
    key: [['Saline', '#e5aaf2'], ['Saline-sodic', '#ae80fb'], ['Sodic', '#daa1e4'], ['Barren rocky', '#fa98f5'], ['Stony waste', '#dd7eed'],
      ['Dense scrub', '#f937fb'], ['Sparse scrub', '#a22a9d']] },
  // 21 Dec: ponds and tanks under ~2 ha left out (1.7e-6 square degrees here): the small ones on the map were all false.
  // Rivers, streams and canals are long and thin, so they stay whatever their area.
  water: { name: 'Water sources', cql: "LULC_1='WB' AND (LULC_2 NOT IN ('WBLP','WBRT') OR area(the_geom) > 0.0000017)",
    key: [['Reservoir / tank', '#56a4cc'], ['Lake / pond', '#6098f7'], ['River', '#0833c6'], ['Canal', '#3b44f3']] },
};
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
const TILE_PX = 1024;

/** One 256 px web-mercator tile (x, y, z) of the classes in cql, as a WMS GetMap URL. */
export function landUseTile(cql, x, y, z) {
  const size = (2 * R) / 2 ** z;
  const minX = -R + x * size;
  const maxY = R - y * size;
  return `${WMS}?SERVICE=WMS&VERSION=1.1.1&REQUEST=GetMap&LAYERS=${LAYER}&STYLES=&SRS=EPSG:3857`
    + `&BBOX=${minX},${maxY - size},${minX + size},${maxY}&WIDTH=${TILE_PX}&HEIGHT=${TILE_PX}&FORMAT=image/png&TRANSPARENT=true`
    + `&CQL_FILTER=${encodeURIComponent(cql)}`;
}
