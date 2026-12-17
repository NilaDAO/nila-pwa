// Crop health (17 Dec, executive decision: on the crop plan screen, not G2): per area of the agreements growing now,
// the land record's health and advice, only where the satellite sees the agreement's crop and sowing date
// (healthOf: same crop, within 21 days); elsewhere one line that it was not checked against the agreement.
import { C } from '../shell/tokens';
import { KV } from '../loan/AssetParts';
import { Section } from './ui';
import { HEALTH_TEXT, healthOf } from '../leader/financed';

export const NOT_MATCHED = 'Satellite sees another crop: health not checked against the agreement.';

export default function CropHealth({ record, agreements }) {
  const health = healthOf(record, agreements);
  if (!health.length) return null;
  return (
    <Section title="Crop health">
      {health.map((h) => (
        <div key={h.zone} style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <KV k={h.name} v={!h.matched ? 'Not checked'
            : h.stress && !['stressed', 'underperforming'].includes(h.health) ? 'Off its crop curve' : HEALTH_TEXT[h.health] || '—'}
            color={h.issue ? C.gold : h.matched ? C.text : C.muted} />
          {!h.matched && <span style={{ color: C.muted }}>{NOT_MATCHED}</span>}
          {h.summary && <span style={{ color: C.muted }}>{h.summary}</span>}
          {h.advice.map(([k, t]) => <span key={k} style={{ color: C.muted }}><b style={{ color: C.text }}>{k}:</b> {t}</span>)}
        </div>
      ))}
    </Section>
  );
}
