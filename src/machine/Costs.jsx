// The owner's cost list (moved out of MyMachine.jsx 14 Dec, shared with Start work).
import { C } from '../shell/tokens';
import { KV } from '../loan/AssetParts';
import { inr } from '../plan/ui';
import { PARTS, UNION_PART_BITS, splitOf } from './hooks';

/** The cost list for the acres worked (27 Oct): each part of the price an acre × acres; the union's parts marked as
 *  the union's (2 Nov), then what the owner is paid now and what when the member repays (owner split, 1 Nov). */
export default function Costs({ parts, acres, split }) {
  const mask = split?.mask ?? 48;
  const rows = PARTS.filter(([k]) => parts[k] > 0).map(([k, name]) => [name, parts[k] * acres, !!(mask & (UNION_PART_BITS[k] || 0))]);
  const x = splitOf(parts, acres, split);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 14, lineHeight: 1.5 }}>
      {rows.map(([name, all, union]) => (
        <div key={name} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ flexGrow: 1, color: C.muted }}>{name}{union ? ' · to the union' : ''}</span>
          <b>{inr(all)}</b>
        </div>
      ))}
      <div style={{ height: 1, background: C.raised }} />
      <KV k="Paid to you now" v={inr(x.now)} />
      {x.later > 0 && <KV k="Paid when the member repays" v={inr(x.later)} />}
      <KV k="Total for you" v={inr(x.now + x.later)} />
    </div>
  );
}

