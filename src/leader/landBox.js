// The box the union maps fit (3 Dec). Plain module (no Stellar imports), so it is tested on its own.

// Outer rings of a Polygon / MultiPolygon (as AreaMap's ringsOf).
const ringsOf = (g) => (g?.type === 'Polygon' ? [g.coordinates[0]] : g?.type === 'MultiPolygon' ? g.coordinates.map((p) => p[0]) : []);

// 3 Dec (executive decision): the fit leaves strays out. Members whose land lies within LINK_KM of each other are one
// cluster; the map fits the largest cluster and every other cluster of at least MIN_CLUSTER members (or MIN_SHARE of
// all); a lone stray (points taken at a desk, a far relative's field) is still drawn, it only does not zoom the map out.
const LINK_KM = 1;
const MIN_CLUSTER = 3;
const MIN_SHARE = 0.1;

/** Each member's land as { box, x, y } (its bounds and middle), members without land left out. */
function landsOf(members) {
  const out = [];
  for (const m of members || []) {
    const geoms = [...(m.places || []).map((x) => x.geometry), ...(m.places?.length ? [] : (m.record?.zones || []).map((z) => z.geometry))];
    let south = 90; let north = -90; let west = 180; let east = -180; let k = 0;
    for (const g of geoms) {
      ringsOf(g).forEach((ring) => ring.forEach(([x, y]) => {
        south = Math.min(south, y); north = Math.max(north, y); west = Math.min(west, x); east = Math.max(east, x); k += 1;
      }));
    }
    if (k) out.push({ south, north, west, east, x: (west + east) / 2, y: (south + north) / 2 });
  }
  return out;
}

const km = (a, b) => Math.hypot((a.x - b.x) * 111.32 * Math.cos((a.y * Math.PI) / 180), (a.y - b.y) * 110.57);

/** The box the union maps fit (Members, Cash, Harvests): the main cluster of members' land and any other cluster large
 *  enough, strays left out; null without any land. */
export function unionBox(members) {
  const lands = landsOf(members);
  if (!lands.length) return null;
  const group = lands.map((_, i) => i);
  const root = (i) => (group[i] === i ? i : (group[i] = root(group[i])));
  for (let i = 0; i < lands.length; i += 1) {
    for (let j = i + 1; j < lands.length; j += 1) if (root(i) !== root(j) && km(lands[i], lands[j]) <= LINK_KM) group[root(j)] = root(i);
  }
  const sizes = new Map();
  lands.forEach((_, i) => sizes.set(root(i), (sizes.get(root(i)) || 0) + 1));
  const biggest = Math.max(...sizes.values());
  const need = Math.max(MIN_CLUSTER, Math.ceil(lands.length * MIN_SHARE));
  const kept = lands.filter((_, i) => sizes.get(root(i)) === biggest || sizes.get(root(i)) >= need);
  const r = (v) => Math.round(v * 1e5) / 1e5;
  return { south: r(Math.min(...kept.map((l) => l.south))), west: r(Math.min(...kept.map((l) => l.west))),
    north: r(Math.max(...kept.map((l) => l.north))), east: r(Math.max(...kept.map((l) => l.east))) };
}
