// Print member QRs (14 Dec, executive decision): in the leader's Settings, rarely used. A page per member with the
// account number as a QR, for the leader to scan at the office when the member has no phone with her. Every member
// with a title is ticked to start; untick to leave out. One print (Save as PDF on a phone), a page each.
import { useState } from 'react';
import MapCard from '../shell/MapCard';
import ListRow from '../shell/ListRow';
import { C, FONT, R } from '../shell/tokens';
import { usePlanClient } from '../plan/hooks';
import { useContactBook } from '../union/hooks';
import { useUnionInfo } from '../shell/SettingsParts';
import { useUnionMembers } from './unionMembers';
import { ReadyCircle } from './ReadyPickup';
import { printPaper } from '../print/printPaper';

export default function PrintQrs({ onBack }) {
  const api = usePlanClient();
  const members = useUnionMembers(api);
  const book = useContactBook();
  const union = useUnionInfo();
  const [off, setOff] = useState({});   // the members unticked
  const nameOf = (m) => (m.address && book.data?.names.get(m.address)?.name) || m.label;
  const list = (members.data || []).filter((m) => m.lands?.length && m.address)
    .sort((a, b) => nameOf(a).localeCompare(nameOf(b), undefined, { sensitivity: 'base' }));
  const picked = list.filter((m) => !off[m.key]);
  const print = () => printPaper(picked.map((m) => ({
    title: nameOf(m), subtitle: `Member of ${union.name || 'the union'}`,
    rows: [['Farm', m.label], ['Land title', m.titleId != null ? `#${m.titleId}` : '—']], qr: m.address,
    text: ['Show this paper at the union office. The leader scans the code to find your account.'] })));
  return (
    <MapCard style={{ padding: '0 8px', fontFamily: FONT, color: C.text, display: 'flex', flexDirection: 'column', gap: 12 }} header={{ title: 'Print member QRs', onBack, settings: false }}>
      <span style={{ color: C.muted }}>A page per member with the code to find their account at the office.</span>
      <button type="button" disabled={!picked.length} onClick={print}
        style={{ height: 44, borderRadius: R.button, border: 0, background: C.accent, color: C.ink, fontFamily: FONT, fontSize: 14, fontWeight: 700, cursor: 'pointer', opacity: picked.length ? 1 : 0.5 }}>
        {`Print ${picked.length} QR${picked.length === 1 ? '' : 's'}`}</button>
      <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', borderTop: `1px solid ${C.raised}` }}>
        {members.isLoading && <li style={{ color: C.muted, padding: '12px 0' }}>…</li>}
        {list.map((m, i) => (
          <ListRow key={m.key} first={i === 0} title={nameOf(m)} sub={<span style={{ color: C.muted }}>{m.label}</span>}
            lead={<ReadyCircle on={!off[m.key]} can known />} onClick={() => setOff((o) => ({ ...o, [m.key]: !o[m.key] }))} />
        ))}
      </ul>
    </MapCard>
  );
}
