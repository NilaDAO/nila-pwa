// Print all account data (14 Dec, executive decision): one row in Settings → Your credit union, rarely used.
// Each page: the contact book's name, phone and tenure (when this phone holds the union key), the farm, the land title,
// and the land as a line drawing (property shape, farm name, field names). One tap prints
// every member with a title, a page each (Save as PDF on a phone): the account number as a QR, for the leader to scan
// at the office when the member has no phone with her.
import { C } from '../shell/tokens';
import { usePlanClient } from '../plan/hooks';
import { useContactBook } from '../union/hooks';
import { Row, useUnionInfo } from '../shell/SettingsParts';
import { useUnionMembers } from './unionMembers';
import { printPaper } from '../print/printPaper';
import { landDrawing } from '../print/landDrawing';

export default function PrintQrsRow() {
  const api = usePlanClient();
  const members = useUnionMembers(api);
  const book = useContactBook();
  const union = useUnionInfo();
  const entry = (m) => (m.address && book.data?.names.get(m.address)) || null;
  const nameOf = (m) => entry(m)?.name || m.label;
  const list = (members.data || []).filter((m) => m.lands?.length && m.address)
    .sort((a, b) => nameOf(a).localeCompare(nameOf(b), undefined, { sensitivity: 'base' }));
  const print = () => printPaper(list.map((m) => ({
    title: nameOf(m), subtitle: `Member of ${union.name || 'the union'}`,
    rows: [['Farm', m.label], ['Phone', entry(m)?.phone || '—'], ['Land', entry(m) ? (entry(m).tenant ? 'Tenant' : 'Owned') : '—'],
      ['Land title', m.titleId != null ? `#${m.titleId}` : '—']], qr: m.address,
    drawing: landDrawing({ outlines: m.outlines || [], fields: m.fields || [], farm: m.label }),
    text: ['Show this paper at the union office. The leader scans the code to find your account.'] })));
  return (
    <Row k="Print all account data" v={
      <button type="button" aria-label={`Print the account data of all ${list.length} members`} disabled={!list.length} onClick={print}
        style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: 44, minHeight: 36, borderRadius: 12, border: 0, background: C.raised,
          cursor: 'pointer', opacity: list.length ? 1 : 0.5 }}>
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={C.text} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6 9V2h12v7" /><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" /><rect x="6" y="14" width="12" height="8" />
        </svg>
      </button>} />
  );
}
