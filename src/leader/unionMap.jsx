// The leader's union map (map-centred lane, executive decision 23 Oct; release plan "Map-centred lane"): every
// member's property on the one shared map, filtered by the tab, at any scroll position of the card, with a chip on
// the map naming the filter and its count. A tap on the leader's own property opens her own Crop plan; on any other
// member's property, that member's G2.
// 13 Nov (Carst), per area from each member's field record (her title's outline when there is no record yet):
//  - members: every property's outline, with the member's name;
//  - assets: every area's outline; the areas with a crop agreement ready to use in accent, named by its crop;
//  - cash: the property outline of each member with a crop agreement taken up (cash drawn), with the name (25 Nov);
//  - harvests: what grows on each area now, from the record (its crop's colour; unidentified in grey).
// (Crop plan keeps the leader's own property, CropPlanFlow.)
import { useQuery } from '@tanstack/react-query';
import { useCallback, useContext, useMemo, useState } from 'react';
import { areasOf } from '../plan/record';
import AreaMap, { ringsOf } from '../plan/AreaMap';
import { useCropCatalogue, usePlanClient } from '../plan/hooks';
import { useNilaSigner } from '../wallet/signer';
import { C } from '../shell/tokens';
import { useUnionMembers, useUnionShares } from './unionMembers';
import { UNION_START } from '../shell/MapStage';
import { SOIL_COLOUR } from '../border/BorderMap';
import { LabelsCtx } from '../shell/stageCtx';
import { useContactBook } from '../union/hooks';
import { GROW_NAMES, GROW_NEXT, PRESETS, RES_NAMES, RES_NEXT, SOIL_NAMES, SOIL_NEXT } from './MapLegend';
import { CANOPY_GREEN, LAND_USE, LAND_USE_SOURCE } from '../plan/landUse';
import { saltFlags } from '../plan/saltFlag';
import { healthOf, sowOf } from './financed';
import { NoteBar } from '../loan/AssetParts';

// Where the union map looks before any member has land on it: UNION_START (MapStage).

import { unionBox } from './landBox';

export { unionBox };

/** The middle of all the union's land (every member's property and title fields), for a filter with nothing in it. */
export function unionCentre(members) {
  let lat = 0; let lng = 0; let k = 0;
  for (const m of members || []) {
    for (const g of [...(m.places || []), ...(m.fields || [])].map((x) => x.geometry)) {
      ringsOf(g).forEach((ring) => ring.forEach(([x, y]) => { lng += x; lat += y; k += 1; }));
    }
  }
  return k ? { lat: Math.round((lat / k) * 1e5) / 1e5, lng: Math.round((lng / k) * 1e5) / 1e5 } : UNION_START;
}
export const FILTER_NAMES = { none: 'Members', soil: 'Soil', resources: 'Resources', agreements: 'Agreements', growing: 'Growing now' };

/** { map, count }: the union map for a tab. fitBottom: the room the card leaves at the bottom (px). on: false reads
 *  nothing (a member's app, where the hook is still called). */
// The growing fill's colour for land with no known crop (3 Dec).
const EMPTY = '#6B7280';

/** legend (3 Dec, MapLegend): { fill: 'none' | 'soil' | 'agreements' | 'growing' }. Every
 *  property's outline always, with its name; the fill colours the land under it, one fill at a time. */
// focus (3 Dec, G2): one member's key: the map zooms to her land, her title's fields outlined with their names; the
// others as on Members. A tap on her land goes back to the list, on another member's to theirs.
// setLegend (4 Dec): the tab's legend setter; a tap on the Agreements chip switches Ready ⇄ Taken up.
// only (17 Dec): the member keys to draw, one per line ('' = all): Members' search shows only its results on the map.
const SALT_PINK = LAND_USE.problem.key[0][1];   // NRSC's Saline
const LAND_GREY = '#cbd5e1';                     // the properties on NRSC's views

export function useLeaderMap(legend = PRESETS.members, fitBottom = 170, on = true, focus = null, setLegend = null, only = '') {
  const fill = legend?.fill || 'none';
  // 21 Dec: Soil's switch; Crop seasons / Land condition / Water sources draw NRSC's land use, not her soil picks.
  // The view under Soil (Soil type, Crop seasons, Land condition) or Resources (Water sources, Trees); null otherwise.
  const soilView = fill === 'soil' ? (SOIL_NAMES[legend?.soil] ? legend.soil : 'soil')
    : fill === 'resources' ? (RES_NAMES[legend?.res] ? legend.res : 'water') : null;
  const landUse = soilView ? LAND_USE[soilView] || null : null;
  const client = usePlanClient();
  const api = on ? client : null;
  const s = useNilaSigner();
  const members = useUnionMembers(api);
  const shares = useUnionShares(api);
  const catalogue = useCropCatalogue();
  // Names (3 Dec): with the chip on, each property by the leaders' contact book (its full name), else its farm name.
  const { names } = useContext(LabelsCtx);
  // 3 Dec: read for the tenant tick too (Property fill: rented land dashed), not only for Name.
  const book = useContactBook({ enabled: !!api });
  const all = useMemo(() => {
    const list = members.data || [];
    if (!names || !book.data?.names) return list;
    return list.map((m) => { const n = m.address && book.data.names.get(m.address)?.name; return n ? { ...m, label: n } : m; });
  }, [members.data, names, book.data]);
  const me = s?.stellarAddress;
  // 22 Dec: the Water sources view shows every water source the leaders registered (Resources), as drops.
  const waterView = soilView === 'water';
  const anyLand = (members.data || []).find((m) => m.titleId != null)?.titleId;
  const wells = useQuery({ queryKey: ['plan', 'ground-union', String(anyLand)], enabled: !!api && waterView && anyLand != null, staleTime: 60_000,
    queryFn: () => { const c = unionCentre(members.data); return api.groundNear(anyLand, c.lat, c.lng, 15, true); } });
  const wellPins = useMemo(() => (waterView ? (wells.data || []).map((w) => ({ key: `w${w.id}`, lat: w.lat, lng: w.lng, icon: 'water', size: 16, title: w.type })) : null),
    [waterView, wells.data]);
  // 22 Dec (executive decision): the Trees view: the canopy Dynamic World sees (the node, once a month) in green, and the
  // trees the leaders registered as tree icons (a little larger for more trees), their kinds counted in the legend.
  const treeView = soilView === 'trees';
  const centre = useMemo(() => unionCentre(members.data), [members.data]);
  // The union's property outlines go to the node, which answers the canopy inside them (Meta, 1 m; kept 30 days there).
  const outlines = useMemo(() => (members.data || []).flatMap((m) => (m.places?.length ? m.places : areasOf(m.record)).map((p) => p.geometry).filter(Boolean)).slice(0, 400),
    [members.data]);
  const canopy = useQuery({ queryKey: ['plan', 'canopy', String(anyLand), outlines.length], enabled: !!api && treeView && anyLand != null && outlines.length > 0,
    staleTime: 24 * 3600_000, retry: false, queryFn: () => api.canopy(anyLand, outlines),
    refetchInterval: (q) => (q.state.data?.pending ? 60_000 : false) });   // the node makes the first map in the background
  const trees = useQuery({ queryKey: ['plan', 'trees-union', String(anyLand)], enabled: !!api && treeView && anyLand != null, staleTime: 60_000,
    queryFn: () => api.groundNear(anyLand, centre.lat, centre.lng, 15, true, 'trees') });
  const treePins = useMemo(() => (treeView ? (trees.data || []).map((t) => ({ key: `t${t.id}`, lat: t.lat, lng: t.lng, icon: 'tree',
    size: 14 + Math.round(Math.min(t.count || 1, 40) / 4), title: `${t.kind} · ${t.count}${t.field ? ` · ${t.field}` : ''}` })) : null), [treeView, trees.data]);
  // A tap on a drop or a tree says what was registered (the info bar).
  const pinTap = useCallback((key) => { const p = [...(wellPins || []), ...(treePins || [])].find((x) => x.key === key); if (p) setNote({ text: p.title, n: Date.now() }); },
    [wellPins, treePins]); // eslint-disable-line react-hooks/exhaustive-deps
  const treeRows = useMemo(() => {
    if (!treeView) return null;
    const n = {};
    (trees.data || []).forEach((t) => { n[t.kind] = (n[t.kind] || 0) + (t.count || 0); });
    return Object.entries(n).sort((a, b) => b[1] - a[1]).map(([k]) => k);   // the kinds only, most trees first
  }, [treeView, trees.data]);
  // 18 Dec: a tap on an unverified agreement's area says what the satellite sees (the info bar), in place of opening her.
  const [note, setNote] = useState(null);
  // 22 Dec: a tap on a land-use patch names its class in the info bar.
  const onLand = useCallback((text) => setNote({ text, n: Date.now() }), []);
  const pick = useCallback((key, why) => {
    if (why) { setNote({ text: why, n: Date.now() }); return; }
    const m = all.find((x) => x.key === key);
    if (!m) return;
    window.location.hash = focus && key === focus ? '#/members' : m.address && m.address === me ? '#/crop' : `#/members/${m.route}`;
  }, [all, me, focus]);

  return useMemo(() => {
    const crops = catalogue.data?.crops || [];
    const cropOf = (key) => {
      if (!key || key === 'unknown') return { name: 'Unidentified', colour: '#8A94A6' };
      const hit = crops.find((c) => c.key === key) || crops.find((c) => key.startsWith(`${c.key}_`));
      return { name: hit?.name || String(key).replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase()), colour: hit?.colour || '#7BA05B' };
    };
    // What grows on each area now (the record's current reading, else its open cycle), as the crop plan's first step.
    const growing = (rec) => {
      const out = {};
      for (const c of Array.isArray(rec?.current_cycle) ? rec.current_cycle : []) {
        const z = c.cluster_id ?? c.zone_id;
        if (z != null && c.crop_type !== undefined) out[z] = c.crop_type || 'unknown';
      }
      for (const c of Array.isArray(rec?.cycles) ? rec.cycles : []) {
        if (c.zone_id != null && !c.eos && out[c.zone_id] === undefined) out[c.zone_id] = c.crop_type || 'unknown';
      }
      return out;
    };
    const label = {};
    const zones = [];
    let count = 0;
    // Agreements (4 Dec): per property, the rupees of her agreements in the switch (Ready: the cash to collect; Taken
    // up: the cash drawn on her open loans), shaded from the union's lowest total (faint) to its highest (strong).
    const taken = legend?.agree !== 'ready';
    const totals = new Map();
    if (fill === 'agreements') {
      for (const m of all) {
        const mine = (shares.data?.[m.address]?.shares || []).filter((x) => (taken ? x.loan : x.ready));
        if (mine.length) totals.set(m.key, { sum: mine.reduce((a, x) => a + Number((taken ? x.loan.principal : x.cash) || 0), 0), overdue: taken && mine.some((x) => x.loan.overdue) });
      }
    }
    const sums = [...totals.values()].map((t) => t.sum);
    const lo = Math.min(...sums);
    const hi = Math.max(...sums);
    // 4 Dec: the heat map's scale, top right on the map (MapStage): its lowest and highest totals, coral if any overdue.
    const scale = sums.length ? { lo, hi, overdue: [...totals.values()].some((t) => t.overdue) } : undefined;
    const heatOf = (t) => (t.overdue || !(hi > lo) ? 0.75 : 0.15 + (0.6 * (t.sum - lo)) / (hi - lo));
    const add = (id, geometry, lab) => { if (geometry && !label[id]) { zones.push({ zone_id: id, geometry }); label[id] = { ...lab, regular: true }; } };
    const keep = only ? new Set(only.split('\n')) : null;
    const grow = GROW_NAMES[legend?.grow] ? legend.grow : 'growing';
    const grown = { growing: 0, harvested: 0, issues: 0, unverified: 0 };
    const whyOf = {};
    // 22 Dec: on Land condition, our own salt readings next to NRSC's: flagged fields in NRSC's saline pink, a warning.
    const salt = soilView === 'problem' ? saltFlags(all) : null;
    for (const m of all) {
      if (keep && !keep.has(m.key)) continue;
      const areas = areasOf(m.record).filter((z) => z.geometry);   // 14 Nov: scattered unknown pieces shared out (plan/scattered.js)
      if (!areas.length && !m.places.length) continue;
      const under = [];   // this member's fill: [id, geometry, colour, text?]
      // 22 Dec (executive decision): on NRSC's views (Crop seasons, Land condition, Water sources) each property a light grey
      // fill, no border; her name on it. Our salt flags (Land condition) on top.
      const own0 = focus && m.key === focus && (m.fields || []).some((f) => f.geometry);
      if (landUse || treeView) (own0 ? m.fields.filter((f) => f.geometry).map((f) => f.geometry) : m.places.length ? m.places.map((p) => p.geometry) : areas.map((z) => z.geometry))
        .forEach((g, i) => under.push([`lu${i}`, g, LAND_GREY, i || soilView === 'problem' ? undefined : m.label]));   // Land condition: labels only on warnings
      if (fill === 'soil' && !landUse && !treeView) {
        // Her fields in their soil's colour (as on the border screens); no soil set, no fill.
        (m.fields || []).filter((f) => f.geometry && SOIL_COLOUR[f.soil]).forEach((f, i) => under.push([`s${i}`, f.geometry, SOIL_COLOUR[f.soil]]));
      } else if (salt) {
        // Salty: NRSC's saline pink, filled. Turning salty: a pink dashed outline, no fill. Both a warning on the name.
        const fieldsOf = (set) => [...new Set(areas.map((z) => z.field).filter((f) => f && set.has(`${m.key}|${f}`)))];
        // 22 Dec: the warning's label is her farm (or contact book) name, once per member, not the field's name.
        let labelled = false;
        [['salt', salt.salty], ['turn', salt.turning]].forEach(([tag, set]) => fieldsOf(set).forEach((f) => {
          const text = labelled ? undefined : m.label;
          labelled = true;
          const zs = areas.filter((z) => z.field === f);
          const why = tag === 'salt' ? `${f}: our radar reads salt here, as on NRSC's saline land. A soil test is needed.`
            : `${f}: our readings show this field turning salty since 2019. A check-up is needed: test the well water and the soil.`;
          zs.forEach((z, i) => { whyOf[`${m.key}#${tag}${f}${i}`] = why; });
          const look = tag === 'salt' ? {} : { outline: true, dashed: true, borderless: false, edge: SALT_PINK };
          zs.forEach((z, i) => under.push([`${tag}${f}${i}`, z.geometry, SALT_PINK, i ? undefined : text, undefined,
            i ? { ...look, join: `${m.key}#${tag}${f}0` } : { ...look, ...(text ? { warn: [{ icon: 'health', colour: C.gold }] } : {}) }]));
        }));
      } else if (fill === 'agreements') {
        // Her whole land in one shade (4 Dec, the heat map above): white (Ready and Taken up alike), any overdue coral.
        const t = totals.get(m.key);
        if (t) {
          const colour = t.overdue ? C.coral : '#ffffff';
          (m.places.length ? m.places.map((p) => p.geometry) : areas.map((z) => z.geometry)).forEach((g, i) => under.push([`a${i}`, g, colour, undefined, heatOf(t)]));
        }
      } else if (fill === 'growing') {
        // 18 Dec (executive decision): her crop agreements' own areas (from the chain, not the satellite's guess), in the
        // crop's colour: growing solid; harvested (the harvest reported on chain) faded with a white edge; not sown yet a
        // dashed outline only; a health or water issue of the record an icon on its name (no outline).
        const now = Date.now() / 1000;
        const mine = (shares.data?.[m.address]?.shares || []).filter((x) => !x.lapsed).map((x) => ({ ...x, sow: sowOf(x.token) }));
        const health = Object.fromEntries(healthOf(m.record, mine).map((h) => [h.zone, h]));
        const byId = Object.fromEntries(areas.map((z) => [String(z.zone_id), z]));
        const seen = new Set();
        // 18 Dec: one agreement, one label: its areas joined to its first (one chip, no lines between them); counted once.
        mine.forEach((x) => {
          const zids = (x.zones || []).map(String).filter((zid) => byId[zid] && !seen.has(zid));
          if (!zids.length) return;
          zids.forEach((zid) => seen.add(zid));
          const c = cropOf(x.crop_key || x.crop);
          const hs = zids.map((zid) => health[zid]).filter(Boolean);
          const water = hs.some((h) => h.water === 'short') ? 'short' : hs.some((h) => h.water) ? 'watch' : '';
          const warn = [...(hs.some((h) => h.issue) ? [{ icon: 'health', colour: C.gold }] : []), ...(water ? [{ icon: 'water', colour: water === 'short' ? C.coral : C.gold }] : [])];
          // 18 Dec: the record's verification: unverified if any of its areas is, verified when all are, else pending.
          const vs = hs.map((h) => h.verification).filter(Boolean);
          const unv = vs.find((v) => v.status === 'unverified');
          const verified = vs.length === zids.length && vs.every((v) => v.status === 'verified');
          if (unv) grown.unverified += 1;
          const why = unv ? `The satellite sees ${unv.crop_seen ? String(unv.crop_seen).replace(/_/g, ' ') : 'another crop'}${unv.sos_seen ? `, sown about ${new Date(unv.sos_seen).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })}` : ''}.` : '';
          if (unv) warn.push({ icon: 'unverified', colour: C.gold });
          const state = x.harvested > 0 ? 'harvested' : x.sow && new Date(x.sow).getTime() / 1000 > now ? 'later' : 'growing';
          grown[state === 'later' ? 'growing' : state] += 1;
          if (warn.some((w) => w.icon !== 'unverified')) grown.issues += 1;
          const on = grow === 'unverified' ? !!unv : grow === 'issues' ? warn.some((w) => w.icon !== 'unverified') : grow === state || (grow === 'growing' && state === 'later');
          const look = { ...(state === 'harvested' ? { sub: 'Harvested', edge: '#ffffff', borderless: false } : {}),
            ...(state === 'later' ? { outline: true, dashed: true, borderless: false } : {}), ...(warn.length ? { warn } : {}), ...(on ? {} : { dim: true }),
            ...(verified ? { acc: true } : {}) };
          if (why) zids.forEach((zid) => { whyOf[`${m.key}#g${zid}`] = why; });
          zids.forEach((zid, i) => under.push([`g${zid}`, byId[zid].geometry, c.colour, c.name, state === 'harvested' ? 0.2 : undefined,
            i ? { ...look, join: `${m.key}#g${zids[0]}` } : look]));
        });
        // No crop agreement on her land: an empty, grey fill (no label), as before.
        if (!under.length) (m.places.length ? m.places.map((p) => p.geometry) : areas.map((z) => z.geometry)).forEach((g, i) => under.push([`e${i}`, g, EMPTY]));
      }
      const dim = focus && m.key !== focus ? { dim: true } : {};   // 3 Dec: in G2 the others fade behind her land
      under.forEach(([id, g, colour, text, heat, more]) => add(`${m.key}#${id}`, g, { ...(text ? { text } : { hide: true }), colour, borderless: true, ...(heat != null ? { heat } : {}), ...(more || {}), ...dim }));
      if (landUse || treeView) { count += 1; continue; }   // no property outline on NRSC's views and Trees
      // The property outline, white, with her name (on the growing fill the crops carry the names). 3 Dec: with a fill
      // (soil, agreements, growing) and labels off, the outlines go too (MapStage), the fill alone.
      const named = fill !== 'growing';
      // 3 Dec: on the Property fill, rented land (the contact book's tenant tick) has a dashed outline, own land solid.
      const rented = fill === 'none' && !!(m.address && book.data?.state === 'ok' && book.data.names.get(m.address)?.tenant);
      const ten = rented ? { sub: 'Tenant' } : {};   // 3 Dec: a second line under the name on the Property fill
      const line = { colour: '#ffffff', outline: true, ...dim, ...(rented ? { dashed: true } : {}), ...(fill !== 'none' && under.length ? { withLabels: true } : {}) };
      const own = focus && m.key === focus && (m.fields || []).some((f) => f.geometry);
      // 4 Dec: on Agreements only the properties with one in the switch keep their white outline (and her own in G2).
      if (fill === 'agreements' && !under.length && !(focus && m.key === focus)) continue;
      // 18 Dec (executive decision): on Growing no white property outlines (labels on or off), the crops alone; G2 keeps hers.
      if (fill === 'growing' && !own) continue;
      if (own) {
        // G2 (3 Dec): her title's fields. Farm: each field by its name (as on her land title); Name: her full name from
        // the contact book on her land, as on Members.
        const byPerson = names && m.label !== (members.data || []).find((x) => x.key === m.key)?.label;
        m.fields.filter((f) => f.geometry).forEach((f, i) => add(`${m.key}#f${i}`, f.geometry, {
          ...(!named ? { hide: true } : byPerson ? (i ? { hide: true } : { text: m.label, ...ten }) : { text: f.name || `Field ${i + 1}`, ...(i ? {} : ten) }), ...line }));
      } else {
        const shapes = m.places.length ? m.places.map((p) => p.geometry) : areas.map((z) => z.geometry);
        shapes.forEach((g, i) => add(`${m.key}#p${i}`, g, { ...(i || !named ? { hide: true } : { text: m.label, ...ten }), ...line }));
      }
      count += fill === 'none' ? 1 : under.some((u) => u[2] !== EMPTY) ? 1 : 0;
    }
    // The canopy on top of the grey properties, no border; a tap says what it is.
    if (treeView) (canopy.data?.features || []).forEach((f, i) => {
      const id = `canopy#c${i}`;
      zones.push({ zone_id: id, geometry: f.geometry });
      label[id] = { hide: true, colour: CANOPY_GREEN, borderless: true, regular: true };
      whyOf[id] = 'Trees seen from above (Meta canopy height, 1 m). Register them under Resources.';
    });
    const chip = landUse ? `${landUse.name} · ${LAND_USE_SOURCE}` : fill === 'growing' ? `${GROW_NAMES[grow]} · ${grown[grow]}`
      : `${fill === 'agreements' ? (legend?.agree === 'ready' ? 'Ready' : 'Taken up') : FILTER_NAMES[fill] || fill} · ${count}`;
    // No property to show (26 Oct): the satellite map centred on the union's land, the chip saying 0.
    const fm = focus ? all.find((x) => x.key === focus) : null;
    const box = fm ? unionBox([fm.fields?.length ? { places: fm.fields } : fm]) : unionBox(keep ? all.filter((m) => keep.has(m.key)) : all);
    const map = <AreaMap record={zones.length || box ? { zones } : null} center={zones.length || box ? undefined : unionCentre(all)} labels={label} onSelect={(z) => z && pick(String(z).split('#')[0], whyOf[String(z)])}
      fitSide={16} fitBottom={fitBottom} fitTo={box} closer={fm ? 0 : 0.3} chip={fm ? undefined : chip}
      onChip={!fm && setLegend ? (fill === 'agreements' ? () => setLegend((v) => ({ ...v, agree: v.agree === 'ready' ? 'taken' : 'ready' }))
        : fill === 'growing' ? () => setLegend((v) => ({ ...v, grow: GROW_NEXT[GROW_NAMES[v.grow] ? v.grow : 'growing'] }))
        : fill === 'soil' ? () => setLegend((v) => ({ ...v, soil: SOIL_NEXT[SOIL_NAMES[v.soil] ? v.soil : 'soil'] }))
        : fill === 'resources' ? () => setLegend((v) => ({ ...v, res: RES_NEXT[RES_NAMES[v.res] ? v.res : 'water'] })) : undefined) : undefined} labelZoom={15} names={fill !== 'growing'} scale={scale} fly landUse={landUse?.cql || null} landKey={soilView || undefined} onLand={onLand} pins={wellPins || treePins} onPin={pinTap} landRows={treeRows} />;
    // The note goes beside the map card, not into the map element (the stage reads the element's props).
    return { map, note: note ? <NoteBar key={note.n}>{note.text}</NoteBar> : null, count, loading: !members.data };
  }, [all, fill, landUse, soilView, legend?.agree, legend?.grow, note, focus, names, book.data, shares.data, catalogue.data, pick, onLand, fitBottom, members.data, only, wellPins, treePins, treeRows, treeView, canopy.data, pinTap]);
}
