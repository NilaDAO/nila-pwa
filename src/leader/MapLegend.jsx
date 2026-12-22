// The union maps' legend (3 Dec, executive decision): the bottom tabs only pick a preset; the legend changes the map.
//  - style: a switch, Sat or Terrain, one choice for every map (kept between tabs and G2, StyleSwitch);
//  - fill: one at a time — Property (outlines only), Soil, Agreements (a switch: Ready, or Taken up with overdue in coral),
//    Growing (what grows now);
//  - a tap on a bottom tab resets it to the tab's preset; G2 shares the Members legend.
// Labels and Farm | Name stay in their own pill (plan/ui.jsx Sheet).
import { useContext, useEffect, useReducer, useState } from 'react';
import { LabelsCtx } from '../shell/stageCtx';
import { C, FONT, R } from '../shell/tokens';

export const PRESETS = {
  members: { fill: 'none', agree: 'taken' },
  cash: { fill: 'agreements', agree: 'taken' },
  harvests: { fill: 'growing', agree: 'taken' },
};
export const FILLS = [['none', 'Property'], ['soil', 'Soil'], ['resources', 'Resources'], ['agreements', 'Agreements'], ['growing', 'Growing']];
// 18 Dec (executive decision): Growing's switch in the same pill (as Agreements' Ready / Taken up), also a tap on the
// map's chip: the chosen state full, the others faded.
export const GROW_NAMES = { growing: 'Growing', harvested: 'Harvested', issues: 'Issues', unverified: 'Unverified' };
export const GROW_NEXT = { growing: 'harvested', harvested: 'issues', issues: 'unverified', unverified: 'growing' };
// 21 Dec (executive decision): Soil's switch in the same pill: the leader's soil picks, or NRSC's land use (plan/landUse.js).
export const SOIL_NAMES = { soil: 'Soil type', crops: 'Crop seasons', problem: 'Land condition' };
export const SOIL_NEXT = { soil: 'crops', crops: 'problem', problem: 'soil' };
// 22 Dec (executive decision): Resources, its own fill: Water sources and Trees (were under Soil), as G2's Resources.
export const RES_NAMES = { water: 'Water sources', trees: 'Trees' };
export const RES_NEXT = { water: 'trees', trees: 'water' };

// The legend per tab, shared by the tab and the screens opened from it (G2 from Members), until a tap on the tab bar
// resets it (resetLegend, Shell). Kept in memory only.
const store = new Map();
const subs = new Set();
const notify = () => subs.forEach((f) => f());

/** [legend, setLegend] of a tab: its preset until changed; the same state in G2 as on its tab. */
export function useMapLegend(tab) {
  const [, force] = useReducer((x) => x + 1, 0);
  useEffect(() => { subs.add(force); return () => { subs.delete(force); }; }, []);
  const v = store.get(tab) || { ...(PRESETS[tab] || PRESETS.members) };
  const set = (nv) => { store.set(tab, typeof nv === 'function' ? nv(store.get(tab) || v) : nv); notify(); };
  return [v, set];
}

/** Back from G2 (3 Dec): Members opens with its card half way, where G2's card was, not at the top. A tap on the tab
 *  bar opens it as usual. */
// stop (11 Dec): where Members' card was when G2 opened ('up', 'mid', 'low'); back from G2 it opens there again.
export const g2Return = { on: false, stop: null };

/** Members from the Assets, Cash or Harvests tab (3 Dec): its card opens half way too, as back from G2. */
export function halfFrom(tab) {
  if (['assets', 'cash', 'harvests'].includes(tab)) { g2Return.on = true; g2Return.stop = 'mid'; }
}

/** A tap on a bottom tab: that tab opens on its preset again. */
export function resetLegend(tab) {
  g2Return.on = false;
  if (store.delete(tab)) notify();
}

const pill = { pointerEvents: 'auto', display: 'flex', alignItems: 'center', height: 32, borderRadius: R.round, background: 'rgba(18,18,18,0.85)' };
const part = { height: 32, border: 0, padding: '0 12px', background: 'transparent', color: C.text, fontFamily: FONT, fontSize: 13, fontWeight: 700, cursor: 'pointer' };

/** The legend's fill chip above the card (a tap opens its choices); the style switch is StyleSwitch, at the row's end. */
export function LegendChips({ legend, onChange }) {
  const [open, setOpen] = useState(false);
  const set = (k, v) => onChange({ ...legend, [k]: v });
  const fillName = (FILLS.find(([k]) => k === legend.fill) || FILLS[0])[1];
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      <div style={{ position: 'relative' }}>
        <div style={{ ...pill, overflow: 'hidden' }}>
          {/* Agreements (3 Dec): a switch in the same pill, as Farm | Name with Labels: Ready or Taken up. */}
          {legend.fill === 'agreements' && (
            <>
              <button type="button" aria-label={legend.agree === 'ready' ? 'Ready agreements shown; show taken up' : 'Taken up agreements shown; show ready'}
                onClick={() => set('agree', legend.agree === 'ready' ? 'taken' : 'ready')} style={part}>{legend.agree === 'ready' ? 'Ready' : 'Taken up'}</button>
              <span aria-hidden="true" style={{ width: 1, height: 16, background: 'rgba(241,245,249,0.25)' }} />
            </>
          )}
          {legend.fill === 'growing' && (() => {
            const g = GROW_NAMES[legend.grow] ? legend.grow : 'growing';
            return (
              <>
                <button type="button" aria-label={`${GROW_NAMES[g]} shown; show ${GROW_NAMES[GROW_NEXT[g]].toLowerCase()}`}
                  onClick={() => set('grow', GROW_NEXT[g])} style={part}>{GROW_NAMES[g]}</button>
                <span aria-hidden="true" style={{ width: 1, height: 16, background: 'rgba(241,245,249,0.25)' }} />
              </>
            );
          })()}
          {legend.fill === 'soil' && (() => {
            const k = SOIL_NAMES[legend.soil] ? legend.soil : 'soil';
            return (
              <>
                <button type="button" aria-label={`${SOIL_NAMES[k]} shown; show ${SOIL_NAMES[SOIL_NEXT[k]].toLowerCase()}`}
                  onClick={() => set('soil', SOIL_NEXT[k])} style={part}>{SOIL_NAMES[k]}</button>
                <span aria-hidden="true" style={{ width: 1, height: 16, background: 'rgba(241,245,249,0.25)' }} />
              </>
            );
          })()}
          {legend.fill === 'resources' && (() => {
            const k = RES_NAMES[legend.res] ? legend.res : 'water';
            return (
              <>
                <button type="button" aria-label={`${RES_NAMES[k]} shown; show ${RES_NAMES[RES_NEXT[k]].toLowerCase()}`}
                  onClick={() => set('res', RES_NEXT[k])} style={part}>{RES_NAMES[k]}</button>
                <span aria-hidden="true" style={{ width: 1, height: 16, background: 'rgba(241,245,249,0.25)' }} />
              </>
            );
          })()}
          <button type="button" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((v) => !v)} style={part}>{fillName}</button>
        </div>
        {open && (
          <div role="menu" style={{ position: 'absolute', bottom: 'calc(100% + 8px)', left: 0, display: 'flex', flexDirection: 'column', gap: 4, padding: 6,
            borderRadius: 16, background: 'rgba(18,18,18,0.92)', pointerEvents: 'auto', zIndex: 3 }}>
            {FILLS.map(([k, name]) => (
              <button key={k} type="button" role="menuitemradio" aria-checked={legend.fill === k} onClick={() => { set('fill', k); setOpen(false); }}
                style={{ ...part, height: 32, textAlign: 'left', whiteSpace: 'nowrap', borderRadius: R.round, background: legend.fill === k ? C.raised : 'transparent' }}>{name}</button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/** Sat / Terrain (3 Dec): at the right end of the chip row, after Labels (MapCard toolsEnd). One choice for every map
 *  (MapStage's LabelsCtx, kept on the phone): it stays when moving between the tabs and G2. */
export function StyleSwitch() {
  const { style, toggleStyle } = useContext(LabelsCtx);
  return (
    <button type="button" aria-label={style === 'terrain' ? 'Terrain map shown; show satellite' : 'Satellite map shown; show terrain'}
      onClick={toggleStyle} style={{ ...pill, ...part, width: 32, padding: 0, justifyContent: 'center', background: 'rgba(18,18,18,0.85)' }}>
      {style === 'terrain' ? <TerrainIcon /> : <SatIcon />}
    </button>
  );
}

function SatIcon() {
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={C.text} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10" /><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20" /><path d="M2 12h20" />
    </svg>
  );
}

function TerrainIcon() {
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={C.text} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="m8 3 4 8 5-5 5 15H2L8 3z" />
    </svg>
  );
}
