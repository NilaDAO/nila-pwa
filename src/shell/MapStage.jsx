// DEVIATION (executive decision 21 Oct, map-central trial; branch t1/pwa/P13-map): one satellite map of her land
// behind the Crop plan and Assets tabs, member and leader app alike. No board has A1 on a map yet.
//  - The map is mounted once in the Shell and stays mounted on every tab and screen, so moving between tabs never
//    loads it again; full-screen screens (nIN, Invested, vouchers, settings, history, tasks) cover it with the gradient.
//  - A Sheet with an AreaMap hands the map's props to the stage (ui.jsx) instead of drawing its own map, so CP1–CP13,
//    A1, A4/A4a and A5 all move the same map: labels, the picked area, where the card leaves room.
//  - useHomeMap: A1's map, her areas labelled with what grows there in the season she is in; a tap on an area opens
//    its crop agreement for that season.
import { useCallback, useMemo, useRef, useState } from 'react';
import { LabelsCtx, StageCtx } from './stageCtx';
import { STATUS, useStatusBar } from '../utils/metaTheme';
import AreaMap from '../plan/AreaMap';
import { useFieldRecord } from '../plan/record';
import { useCropPlan } from '../plan/hooks';
import { planOnChain, useLandAgreements } from '../plan/chainAgreements';
import { currentSeason } from '../plan/ActivePlan';
import { fmtKg, rowsInSeason, zonesOf } from '../plan/PlanResult';
import { rowOf, useMyLand, useMyShares } from '../loan/MyShares';
import { useUnionOffice } from '../union/office';
import { OWN_VIEWS, LAND_USE, LAND_USE_SOURCE } from '../plan/landUse';
import { SOIL_COLOUR } from '../border/BorderMap';

// 22 Dec: the leader's soil picks (LeaderBorder's SOILS) in the same legend, no source line (her own picks).
const SOIL_TYPE = { name: 'Soil type', key: [['Red', SOIL_COLOUR[1]], ['Black', SOIL_COLOUR[2]], ['Sandy', SOIL_COLOUR[3]], ['Clay / tank silt', SOIL_COLOUR[4]], ['Gravelly', SOIL_COLOUR[5]]] };

export { useStage } from './stageCtx';

const same = (a, b) => (a === b) || (!!a && !!b && a.record === b.record && a.selected === b.selected && a.onSelect === b.onSelect
  && a.fitBottom === b.fitBottom && a.chip === b.chip && !!a.onChip === !!b.onChip && !!a.names === !!b.names && !!a.plain === !!b.plain && JSON.stringify(a.fitTo || null) === JSON.stringify(b.fitTo || null)
  // 18 Nov: focus too; without it every highlight (a tapped tile or area, a crop agreement's areas) was dropped as the same map.
  && a.landUse === b.landUse && a.landKey === b.landKey && JSON.stringify(a.landRows || null) === JSON.stringify(b.landRows || null) && a.onPoint === b.onPoint && a.onPin === b.onPin && a.pointIcon === b.pointIcon && JSON.stringify(a.pins || null) === JSON.stringify(b.pins || null) && JSON.stringify(a.point || null) === JSON.stringify(b.point || null) && JSON.stringify(a.focus || null) === JSON.stringify(b.focus || null) && JSON.stringify(a.scale || null) === JSON.stringify(b.scale || null) && JSON.stringify(a.center || null) === JSON.stringify(b.center || null) && JSON.stringify(a.labels || {}) === JSON.stringify(b.labels || {}));

const LOGO = `${process.env.PUBLIC_URL || ''}/images/reg-logo.png`;

/** The leader's tab filter (23 Oct): a chip naming it and its count, on the map at any card position. */
// onClick (4 Dec): the Agreements chip switches Ready ⇄ Taken up.
const Chip = ({ text, onClick }) => (
  <div role={onClick ? 'button' : undefined} onClick={onClick} style={{ position: 'absolute', top: 'calc(env(safe-area-inset-top, 0px) + 16px)', left: '50%', transform: 'translateX(-50%)', zIndex: 2,
    pointerEvents: onClick ? 'auto' : 'none', cursor: onClick ? 'pointer' : undefined, background: 'rgba(18,18,18,0.85)', color: '#F1F5F9', borderRadius: 9999, padding: '4px 12px',
    fontFamily: 'Inter, system-ui, sans-serif', fontSize: 14, fontWeight: 700, whiteSpace: 'nowrap' }}>{text}</div>
);

// Short amounts (4 Dec): 1k … 99k, then 1L, 1.5L, 12L (lakh); below 1,000 as is.
const rupees = (v) => (v >= 100000 ? `${+(v / 100000).toFixed(v < 1000000 ? 1 : 0)}L` : v >= 1000 ? `${Math.round(v / 1000)}k` : `${Math.round(v)}`);

/** Every map legend's box (22 Dec, executive decision): top right, a bit smaller, with an arrow that folds it to the
 *  arrow alone and opens it again (kept on the phone for all legends). onClick: a tap on the legend itself. */
const LEGEND_SHUT = 'nila.legend.shut';
function LegendBox({ children, onClick }) {
  const [shut, setShut] = useState(() => { try { return localStorage.getItem(LEGEND_SHUT) === '1'; } catch { return false; } });
  const flip = (e) => { e.stopPropagation(); setShut((x) => { try { localStorage.setItem(LEGEND_SHUT, x ? '0' : '1'); } catch { /* private mode */ } return !x; }); };
  return (
    <div role={onClick && !shut ? 'button' : undefined} onClick={shut ? undefined : onClick} style={{ position: 'absolute', top: 'calc(env(safe-area-inset-top, 0px) + 16px)', right: 12, zIndex: 2,
      pointerEvents: 'auto', cursor: onClick && !shut ? 'pointer' : undefined,
      background: 'rgba(18,18,18,0.85)', color: '#F1F5F9', borderRadius: 10, padding: shut ? 4 : '6px 8px', fontFamily: 'Inter, system-ui, sans-serif',
      fontSize: 11, fontWeight: 700, display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'flex-end' }}>
      <button type="button" aria-label={shut ? 'Show the legend' : 'Hide the legend'} onClick={flip}
        style={{ width: shut ? 28 : 20, height: shut ? 28 : 16, border: 0, padding: 0, background: 'none', color: '#F1F5F9', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        {/* Folded: the layers icon (it opens the legend); open: the arrow up folds it again. */}
        {shut
          ? <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="m12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z" />
            <path d="m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65" /><path d="m22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65" /></svg>
          : <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="m18 15-6-6-6 6" /></svg>}
      </button>
      {!shut && children}
    </div>
  );
}

/** The agreements heat map's scale (4 Dec): top right, the highest total above, the lowest below, the fill's white from
 *  strong to faint between them; a coral swatch when a loan is overdue. */
const Scale = ({ lo, hi, overdue }) => (
  <LegendBox>
    {/* 4 Dec: mirrored, the texts left and the bar right, against the map's right edge. */}
    <div style={{ display: 'flex', gap: 8, alignItems: 'stretch', justifyContent: 'flex-end' }}>
      <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <span>{rupees(hi)}</span>
        {hi > lo && <span>{rupees(lo)}</span>}
      </div>
      <div style={{ width: 10, height: hi > lo ? 72 : 14, borderRadius: 3, background: hi > lo ? 'linear-gradient(rgba(255,255,255,0.75), rgba(255,255,255,0.15))' : 'rgba(255,255,255,0.75)' }} />
    </div>
    {overdue && (
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', justifyContent: 'flex-end' }}>
        <span>Late</span>
        <div style={{ width: 8, height: 8, borderRadius: 2, background: 'rgba(230,146,131,0.75)' }} />
      </div>
    )}
  </LegendBox>
);

/** The land-use legend (21 Dec): top right, as the heat map's scale, NRSC's classes of the view shown (plan/landUse.js).
 *  It carries the map chip too (the source below; a tap switches the view as the chip did). 22 Dec: no name on top, the
 *  legend pill at the bottom names the view. */
const LandKey = ({ view, onClick, rows }) => { const v = LAND_USE[view] || OWN_VIEWS[view] || SOIL_TYPE; return (
  <LegendBox onClick={onClick}>
    {v.key.map(([name, colour]) => (
      <div key={name} style={{ display: 'flex', gap: 6, alignItems: 'center', justifyContent: 'flex-end' }}>
        <span>{name}</span>
        <div style={{ width: 8, height: 8, borderRadius: 2, background: colour }} />
      </div>
    ))}
    {/* rows (22 Dec, Trees): the registered trees per kind, under the swatches. */}
    {(rows || []).map((r) => <div key={r} style={{ textAlign: 'right' }}>{r}</div>)}
    {(LAND_USE[view] || v.source) && <div style={{ fontWeight: 400, opacity: 0.7, textAlign: 'right' }}>{LAND_USE[view] ? LAND_USE_SOURCE : v.source}</div>}
    {/* 22 Dec: our own readings below NRSC's (Land condition): a filled square, or a dashed one for Turning salty. */}
    {(v.ours || []).map(([name, colour, dashed]) => (
      <div key={name} style={{ display: 'flex', gap: 6, alignItems: 'center', justifyContent: 'flex-end' }}>
        <span>{name}</span>
        <div style={{ width: 8, height: 8, borderRadius: 2, boxSizing: 'border-box', ...(dashed ? { border: `1.5px dashed ${colour}` } : { background: colour }) }} />
      </div>
    ))}
  </LegendBox>
); };

const LABELS_KEY = 'nila.map.labels';
const NAMES_KEY = 'nila.map.names';
const STYLE_KEY = 'nila.map.style';

export default function MapStage({ children }) {
  const [props, setProps] = useState(null);
  const api = useMemo(() => ({ set: (p) => setProps((was) => (same(was, p) ? was : p)) }), []);
  // Labels off (25 Oct): the outlines stay, their names and notes are hidden; kept on this phone for every map.
  const [off, setOff] = useState(() => { try { return localStorage.getItem(LABELS_KEY) === 'off'; } catch { return false; } });
  const [names, setNames] = useState(() => { try { return localStorage.getItem(NAMES_KEY) === 'on'; } catch { return false; } });
  // shown (3 Dec): counts each tap that asks to see labels (Labels on, Farm / Name); a map hiding its labels when zoomed
  // out zooms in to where they show, so the tap is never without an effect.
  const [shown, setShown] = useState(0);
  const [style, setStyle] = useState(() => { try { return localStorage.getItem(STYLE_KEY) === 'terrain' ? 'terrain' : 'sat'; } catch { return 'sat'; } });
  const labels = useMemo(() => ({ off, shown,
    toggle: () => { if (off) setShown((n) => n + 1); setOff((v) => { try { localStorage.setItem(LABELS_KEY, v ? 'on' : 'off'); } catch { /* private mode */ } return !v; }); },
    names, toggleNames: () => { setShown((n) => n + 1); setNames((v) => { try { localStorage.setItem(NAMES_KEY, v ? 'off' : 'on'); } catch { /* private mode */ } return !v; }); },
    style, toggleStyle: () => setStyle((v) => { const n = v === 'terrain' ? 'sat' : 'terrain'; try { localStorage.setItem(STYLE_KEY, n); } catch { /* private mode */ } return n; }) }), [off, names, shown, style]);
  // The status bar in the map's green while the stage shows a map (13 Nov).
  useStatusBar(STATUS.map, !!(props?.record || props?.center));
  // 3 Dec: the Google map is made once per session (every new map is a map load, billed by Google): once shown it stays
  // mounted with the last map it drew, and a screen with nothing to draw covers it with the logo instead.
  const last = useRef(null);
  if (props?.record || props?.center) last.current = props;
  const shownLabels = useMemo(() => (off && props?.labels
    ? Object.fromEntries(Object.entries(props.labels).map(([k, v]) => [k, v.withLabels ? { ...v, gone: true } : { ...v, text: undefined, sub: undefined, hide: true }])) : props?.labels), [off, props]);
  return (
    <StageCtx.Provider value={api}>
    <LabelsCtx.Provider value={labels}>
      {last.current && (
        // Clipped: the map's tiles reach past its box and would otherwise make the page taller than the card.
        <div style={{ position: 'fixed', inset: 0, zIndex: 0, overflow: 'hidden' }} data-testid={props?.record || props?.center ? 'map-stage' : undefined}>
          <AreaMap {...last.current} labels={props?.record || props?.center ? shownLabels : last.current.labels} chipsOff={off} height="100%" />
          {(props?.record || props?.center) && props.chip && !props.landKey && <Chip text={props.chip} onClick={props.onChip} />}
          {(props?.record || props?.center) && props.scale && <Scale {...props.scale} />}
          {(props?.record || props?.center) && props.landKey && <LandKey view={props.landKey} onClick={props.onChip} rows={props.landRows} />}
        </div>
      )}
      {props?.record || props?.center ? null : (
        // No record (yet): a filter with nothing to show keeps its chip; a map still loading shows the bouncing logo
        // where the map will be, never a black screen (24 Oct).
        <div style={{ position: 'fixed', inset: 0, zIndex: 0, overflow: 'hidden', background: '#121212' }} data-testid="map-stage">
          {props?.chip ? <Chip text={props.chip} /> : (
            <>
              <style>{'@keyframes nila-bounce{0%,100%{transform:translate(-50%,0)}50%{transform:translate(-50%,-14px)}}'}</style>
              <img src={LOGO} alt="" aria-hidden="true" style={{ position: 'absolute', left: '50%', top: '14vh', width: 56, height: 56,
                animation: 'nila-bounce 1s ease-in-out infinite' }} />
            </>
          )}
        </div>
      )}
      {children}
    </LabelsCtx.Provider>
    </StageCtx.Provider>
  );
}

/** The share standing on `zone` in season i of her approved plan (a merged share counts on each of its areas). */
export function shareOn(shares, seasons, i, zone) {
  const row = rowsInSeason(seasons, i)[zone];
  if (!row) return undefined;
  return (shares || []).find((x) => (x.zones || x.share?.zones || [x.zone]).includes(zone)
    && (x.crop === row.crop || x.crop === row.name) && (rowOf(x)?.sow === row.sow));
}

/** An area's page (13 Nov: one page per area, src/loan/CropArea): #/croparea/<zone>/<plan year>. */
export const areaHash = (zone, y0) => `#/croparea/${encodeURIComponent(zone)}${y0 != null ? `/${y0}` : ''}`;

/** Where a map looks with nothing of the member's to draw (the demo union's area; also the union map's start). */
export const UNION_START = { lat: 11.878671, lng: 78.964561 };   // the union's place, as registration (register/FieldMap.jsx)

/** Where A1's card opens (its top, px): a strip of map above it. */
export const homeTop = () => Math.round(window.innerHeight * 0.34);

/** A1's map: { map, record } — her areas with this season's crops; a tap on an area opens its crop agreement. */
export function useHomeMap(onShare, fitBottom) {
  const land = useMyLand();
  const field = useFieldRecord(land.landId, land.evm, land.stellarTitle ? land.stellarTitle.record_hash || '' : undefined);
  const record = field.data?.record;
  // No crop agreements on chain = no plan (9 Dec): an approved plan with none on Polygon shows no crops.
  const nodePlan = useCropPlan(land.landId).data;
  const onChain = planOnChain(nodePlan, useLandAgreements(land.landId).data);
  const plan = onChain === false ? null : nodePlan;
  const shares = useMyShares().data;
  const seasons = plan?.approval?.decision === 'approve' ? plan.plan?.seasons || [] : [];
  const i = seasons.length ? currentSeason(seasons) : -1;
  const labels = useMemo(() => {
    if (i < 0) return {};
    const rows = rowsInSeason(seasons, i);
    // 9 Dec: a crop with an intercrop: both names, the area striped in the intercrop's colour.
    return Object.fromEntries(Object.entries(rows).map(([z, r]) => [z, { text: r.intercrop ? `${r.name} + ${r.intercrop.name}` : r.name,
      sub: z !== zonesOf(r)[0] ? 'same crop' : r.kg ? fmtKg(r.kg) : undefined, colour: r.colour, ...(r.intercrop ? { stripe: r.intercrop.colour } : {}) }]));
  }, [plan, i]); // eslint-disable-line react-hooks/exhaustive-deps
  const onSelect = useCallback((z) => {
    const x = z && i >= 0 ? shareOn(shares, seasons, i, z) : undefined;
    if (x) onShare(x.token_id);
  }, [shares, plan, i, onShare]); // eslint-disable-line react-hooks/exhaustive-deps
  // No land title record (none yet, still loading, or a title without one): the union office close up (3 Dec; its
  // nila.geo on the union's account); without its place the union's area (31 Oct), never
  // a black stage.
  const office = useUnionOffice();
  const map = record ? <AreaMap record={record} labels={labels} onSelect={i >= 0 ? onSelect : undefined} fitBottom={fitBottom} />
    : office ? <AreaMap center={office} zoom={17} fitBottom={fitBottom} /> : <AreaMap center={UNION_START} fitBottom={fitBottom} />;
  return { map, record, loading: field.isLoading };
}
