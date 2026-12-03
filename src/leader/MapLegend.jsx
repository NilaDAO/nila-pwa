// The union maps' legend (3 Dec, executive decision): the bottom tabs only pick a preset; the legend changes the map.
//  - style: a switch, Sat or Terrain (the plain map), on every tab;
//  - fill: one at a time — None, Soil, Agreements (ready, taken up, overdue), Growing (what grows now);
//  - a tab switch resets to the tab's preset (a tab always opens the same way).
// Labels and Farm | Name stay in their own pill (plan/ui.jsx Sheet).
import { useState } from 'react';
import { C, FONT, R } from '../shell/tokens';

export const PRESETS = {
  members: { style: 'sat', fill: 'none' },
  cash: { style: 'sat', fill: 'agreements' },
  harvests: { style: 'sat', fill: 'growing' },
};
export const FILLS = [['none', 'No fill'], ['soil', 'Soil'], ['agreements', 'Agreements'], ['growing', 'Growing']];

/** [legend, setLegend] starting from the tab's preset; a new tab (a new screen) starts from its own. */
export function useMapLegend(tab) {
  return useState(() => ({ ...(PRESETS[tab] || PRESETS.members) }));
}

const pill = { pointerEvents: 'auto', display: 'flex', alignItems: 'center', height: 32, borderRadius: R.round, background: 'rgba(18,18,18,0.85)' };
const part = { height: 32, border: 0, padding: '0 12px', background: 'transparent', color: C.text, fontFamily: FONT, fontSize: 13, fontWeight: 700, cursor: 'pointer' };

/** The legend's chips above the card: the style switch (Sat / Terrain) and the fill (a tap opens its choices). */
export function LegendChips({ legend, onChange }) {
  const [open, setOpen] = useState(false);
  const set = (k, v) => onChange({ ...legend, [k]: v });
  const fillName = (FILLS.find(([k]) => k === legend.fill) || FILLS[0])[1];
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      {/* A switch (3 Dec): it names the map shown; a tap swaps Sat and Terrain. */}
      <button type="button" aria-label={legend.style === 'terrain' ? 'Terrain map shown; show satellite' : 'Satellite map shown; show terrain'}
        onClick={() => set('style', legend.style === 'terrain' ? 'sat' : 'terrain')} style={{ ...pill, ...part, background: 'rgba(18,18,18,0.85)' }}>{legend.style === 'terrain' ? 'Terrain' : 'Sat'}</button>
      <div style={{ position: 'relative' }}>
        <button type="button" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((v) => !v)}
          style={{ ...pill, ...part, borderRadius: R.round, background: 'rgba(18,18,18,0.85)', opacity: legend.fill === 'none' ? 0.5 : 1 }}>{fillName}</button>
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
