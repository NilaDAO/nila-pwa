// Land use under the Soil fill (21 Dec, executive decision): NRSC's SISDP land use and land cover, 1:10,000, mapped
// 2016–19, read by the phone straight from Bhuvan Panchayat's map service (no node), in NRSC's own colours. Bhuvan's
// thematic policy asks the source to be cited: the map chip carries it (LAND_USE_SOURCE).
const WMS = 'https://bhuvanpanchayat.nrsc.gov.in/geoserver2/SISDP_P2/wms';
const LAYER = 'SISDP_P2:LULC_PHASE_II';

// The classes by NRSC's codes (REG_DESCRI: ALCLCL01 single crop, ALCLCL02 multiple crop, ALFLFL01 fallow;
// LULC_1 'WL' every wasteland: salt affected, waterlogged, gullied, rocky, scrub; 'WB' every water body).
export const LAND_USE = {
  crops: { name: 'Crops a year', cql: "REG_DESCRI IN ('ALCLCL01','ALCLCL02','ALFLFL01')" },
  problem: { name: 'Problem land', cql: "LULC_1='WL'" },
  water: { name: 'Water sources', cql: "LULC_1='WB'" },   // lake / pond, reservoir / tank, river, stream, wetland
};
export const LAND_USE_SOURCE = 'NRSC 2016–19';
// Below this zoom no tiles: the map is drawn for villages, and a whole district's tile is heavy on NRSC's server.
export const LAND_USE_MIN_ZOOM = 12;

const R = 20037508.342789244;

/** One 256 px web-mercator tile (x, y, z) of the classes in cql, as a WMS GetMap URL. */
export function landUseTile(cql, x, y, z) {
  const size = (2 * R) / 2 ** z;
  const minX = -R + x * size;
  const maxY = R - y * size;
  return `${WMS}?SERVICE=WMS&VERSION=1.1.1&REQUEST=GetMap&LAYERS=${LAYER}&STYLES=&SRS=EPSG:3857`
    + `&BBOX=${minX},${maxY - size},${minX + size},${maxY}&WIDTH=256&HEIGHT=256&FORMAT=image/png&TRANSPARENT=true`
    + `&CQL_FILTER=${encodeURIComponent(cql)}`;
}
