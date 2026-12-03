// The union maps' legend (3 Dec, executive decision): the bottom tabs only pick a preset; the legend changes the map.
//  - style: a switch, Sat or Terrain (the plain map), on every tab;
//  - fill: one at a time — Property (outlines only), Soil, Agreements (a switch: Ready, or Taken up with overdue in coral),
//    Growing (what grows now);
//  - a tab switch resets to the tab's preset (a tab always opens the same way).
// Labels and Farm | Name stay in their own pill (plan/ui.jsx Sheet).
import { useState } from 'react';
import { C, FONT, R } from '../shell/tokens';

export const PRESETS = {
  members: { style: 'sat', fill: 'none', agree: 'taken' },
  cash: { style: 'sat', fill: 'agreements', agree: 'taken' },
  harvests: { style: 'sat', fill: 'growing', agree: 'taken' },
};
export const FILLS = [['none', 'Property'], ['soil', 'Soil'], ['agreements', 'Agreements'], ['growing', 'Growing']];

/** [legend, setLegend] starting from the tab's preset; a new tab (a new screen) starts from its own. */
export function useMapLegend(tab) {
  return useState(() => ({ ...(PRESETS[tab] || PRESETS.members) }));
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

/** Sat / Terrain (3 Dec): at the right end of the chip row, after Labels (MapCard toolsEnd). */
export function StyleSwitch({ legend, onChange }) {
  const set = (k, v) => onChange({ ...legend, [k]: v });
  return (
    <>
      {/* A switch (3 Dec): its icon shows the map shown (a globe: satellite, a mountain: terrain); a tap swaps them. */}
      <button type="button" aria-label={legend.style === 'terrain' ? 'Terrain map shown; show satellite' : 'Satellite map shown; show terrain'}
        onClick={() => set('style', legend.style === 'terrain' ? 'sat' : 'terrain')} style={{ ...pill, ...part, width: 32, padding: 0, justifyContent: 'center', background: 'rgba(18,18,18,0.85)' }}>
        {legend.style === 'terrain' ? <TerrainIcon /> : <SatIcon />}
      </button>
    </>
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
