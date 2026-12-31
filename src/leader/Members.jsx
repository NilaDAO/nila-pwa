// G1 (board LeaderGrowers): the leader's Members tab, a map card. The header is A1L's (History, All tasks, Settings);
// the card: "N members" (land title holders, 24 Oct) and "Joining · K" (onboarding), Add a member (→ L14), search with a scan button (her wallet QR, A1a → her row), and one
// row per grower: her name and a summary (coral when a loan is overdue); a row, or her property on the map, opens G2
// (#/members/<id>). No crop agreements here (22 Oct): they belong under batches (the Harvests tab, later).
// Data: src/leader/unionMembers.js.
import { useContactBook } from '../union/hooks';
import { useDeferredValue, useLayoutEffect, useMemo, useState } from 'react';
import { useQueries } from '@tanstack/react-query';
import { readContract } from '../stellar/soroban';
import { useKeypadMembers } from '../keypad/hooks';
import { lastStop, openNextLow } from '../shell/useSheetDrag';
import { usePlanClient } from '../plan/hooks';
import { C, FONT, R, SHADOW } from '../shell/tokens';
import MapCard from '../shell/MapCard';
import RoundButton, { SettingsButton } from '../shell/RoundButton';
import { ChevronIcon, HistoryIcon, RefreshIcon, ScanIcon, UserPlusIcon, WarnIcon } from '../shell/icons';
import { harvestCrop, useCropPrices } from './harvestData';
import { useHarvests } from './Harvests';
import { financedOf, healthOf, issueOf, issueText, outlookOf } from './financed';
import { LeaderTasksButton } from '../shell/A1';
import { SkeletonRows, UpdatingDot } from '../shell/Skeleton';
import CameraView from '../shell/CameraView';
import ListRow from '../shell/ListRow';
import { inr } from '../plan/ui';
import { accountFromQr, addressFromQr, useUnionMembers, useUnionShares } from './unionMembers';
import { useStellarConfig } from '../stellar/hooks';
import { accountOf } from '../stellar/account';
import { scannedNewMember } from './AddMember';
import { memberOfQr } from '../stellar/session';
import { useLeaderMap } from './unionMap';
import { LegendChips, StyleSwitch, g2Return, useMapLegend } from './MapLegend';
import ClearButton from '../shell/ClearButton';
import { ReachChip, ReadyBar, ReadyCircle, ReadySend, ReadyDots, TONE, useReadyPickup } from './ReadyPickup';

const PAGE = 10;
const MORE = 20;
// A row's second line: what she owes (coral when overdue), else where her onboarding stands, else her land.
// 15 Dec (executive decision): the node's joining notes, shortened in the list (no field count).
function shortNote(note) {
  const t = String(note || '');
  if (/title on its way/.test(t)) return 'Title on its way';
  if (/borders to check/.test(t)) return 'Borders to check';
  return { 'Opened the link': 'Link opened', 'Keypad phone set up': 'Phone set up', 'Land title removed': 'Title removed' }[t] || t || 'SMS sent';
}

// 14 Dec: the Mode sort, in this order: joining, SMS only, assist mode (a key on her phone, smartphone or keypad),
// self mode (Privy). From her account's signer on chain (as G2's "Account" row) and the node's keypad row.
const MODES = ['joining', 'sms', 'assist', 'self'];
const MODE_TEXT = { sms: 'SMS only', assist: 'Assist mode', self: 'Self mode' };
function useModes(members, on) {
  const { data: cfg } = useStellarConfig();
  const keypads = useKeypadMembers();
  const accounts = on && cfg ? members.map((m) => m.address).filter((a) => /^C/.test(a || '')) : [];
  const signers = useQueries({ queries: accounts.map((a) => ({
    queryKey: ['stellar', 'signerKind', a], staleTime: 300_000,
    queryFn: async () => { const v = await readContract(cfg, a, 'signer', []).catch(() => null); return Array.isArray(v) ? v[0] : null; },
  })) });
  const kind = new Map(accounts.map((a, i) => [a, signers[i]?.data]));
  const sms = new Set((keypads.data || []).filter((k) => k.account && k.phone_type === 'sms' && k.recovery?.state !== 'pending').map((k) => k.account));
  return (m) => (sms.has(m.address) ? 'sms' : kind.get(m.address) === 'Ed25519' ? 'self' : kind.get(m.address) === 'P256' ? 'assist' : '');
}
export default function Members({ go }) {
  const api = usePlanClient();
  const members = useUnionMembers(api);
  const [q, setQ] = useState('');
  const [n, setN] = useState(PAGE);
  const [scan, setScan] = useState(false);
  const [msg, setMsg] = useState('');
  const all = members.data || [];
  // A member picked on the map, in the list or by her QR opens G2.
  const pick = useMemo(() => (key) => { const m = all.find((x) => x.key === key); if (m) go(`members/${m.route}`); }, [all, go]);
  // The union map, Members filter (map-centred lane, 23 Oct): a tap opens G2, or her own Crop plan for the leader.
  // The legend (3 Dec): the Members preset (satellite, no fill); the chips change it until the next tab switch.
  const [legend, setLegend] = useMapLegend('members');
  // Back from G2 (3 Dec): the card stays half way (where G2's was) and the map zooms out to every member.
  // 11 Dec: back from G2 the card opens where it was left (up, half or down); from another tab half way.
  const [half] = useState(() => {
    const stop = g2Return.on ? g2Return.stop || 'mid' : 'up';
    g2Return.on = false; g2Return.stop = null;
    if (stop === 'low') openNextLow();
    return stop !== 'up';
  });
  // The card's place as this screen closes (G2 opening): read back above.
  // A layout clean-up: it runs before G2's card sets its own place.
  useLayoutEffect(() => () => { g2Return.stop = lastStop(); }, []);
  // No S1 here (22 Oct): the card shows at once; grey rows until the first list, the phone's copy meanwhile.
  const waiting = !members.data;
  // The leaders' contact book (1 Nov): the full name a leader gave the account, with the public farm name.
  const book = useContactBook();
  // 13 Nov: the row's title is the name alone (the farm name when there is none); the farm name is the subtitle.
  const personal = (m) => (m.address && book.data?.names.get(m.address)?.name) || m.label;
  // A pasted help QR or address finds the member by account (26 Oct).
  const { data: cfg } = useStellarConfig();
  const pasted = addressFromQr(q.trim());
  // A pasted key (G…, an ID-checked account's QR, 30 Nov) finds the account that follows from it.
  const needle = ((/^G/.test(pasted) && cfg && accountOf(cfg, pasted)) || pasted || q.trim()).toLowerCase();
  // A member holds a land title (24 Oct); people still onboarding (keypad link, fields sent, title on its way) are
  // listed under "Joining"; anyone else (no title and no onboarding, e.g. a test borrower) is not listed.
  // 18 Dec: also by crop ("paddy"): the crops of her crop agreements, not the lapsed ones.
  const shares = useUnionShares(api);
  const cropsOf = (m) => (shares.data?.[m.address]?.shares || []).filter((x) => !x.lapsed).flatMap((x) => [x.crop, x.crop_key]);
  const hits = (m, n) => !n || [m.label, book.data?.names.get(m.address)?.name, m.name, m.phone, m.address, ...m.lands.map(String), ...cropsOf(m)].some((v) => String(v || '').toLowerCase().includes(n));
  const match = (m) => hits(m, needle);
  // 18 Dec (executive decision): a search naming a crop ("black gram") shows that crop first, as a row of its own that
  // opens it in the Harvests tab (H2 for all its harvests); from three letters, so a name's first letters show none.
  const harvests = useHarvests();
  const cropHits = needle.length >= 3
    ? harvests.groups.filter((c) => [c.name, c.crop].some((v) => String(v || '').toLowerCase().includes(needle))) : [];
  // 17 Dec: the map shows only the search's results; deferred, so typing stays quick while the map redraws.
  const mapNeedle = useDeferredValue(needle);
  const only = mapNeedle ? (members.data || []).filter((m) => hits(m, mapNeedle)).map((m) => m.key).join('\n') || '-' : '';
  const { map, note } = useLeaderMap(legend, half ? Math.round(window.innerHeight * 0.62) : 170, true, null, setLegend, only);
  const joiningOf = (m) => !m.lands.length && (!!m.note || !!m.job || String(m.key).startsWith('keypad:'));
  const membersAll = all.filter((m) => m.lands.length);
  // Ready to pick up (12 Dec, from the Cash tab): a sort chip puts the members with cash ready first, in that order;
  // while messaging only they are listed (members still joining hold no title, so no cash is ready for them).
  const [order, setOrder] = useState('new');   // 15 Dec: Agreements by default (ABC replaced by Repay)
  const [sub, setSub] = useState('');   // the filter's option for the main sort (ReadyPickup SUBS)
  const ready = useReadyPickup(all, api, book.data, order, sub);
  const cashSort = order === 'new';
  const sorted = cashSort ? [...ready.list.map((r) => r.m), ...membersAll.filter((m) => !ready.byKey.has(m.key))] : membersAll;
  // 12 Dec: members joining in the one list, last; first with the Mode chip (14 Dec). A "Joining" label marks their rows.
  const joiningAll = all.filter(joiningOf);
  const isJoining = new Set(joiningAll.map((m) => m.key));
  const modeOf = useModes(membersAll, order === 'mode');
  const rank = (m) => { const i = MODES.indexOf(isJoining.has(m.key) ? 'joining' : modeOf(m)); return i < 0 ? MODES.length : i; };
  // 12 Dec: by the row's title (the contact book's name, else the farm name). 15 Dec (executive decision): no ABC sort;
  // members with nothing for the chosen sort follow A–Z, members still joining last.
  const abc = (a, b) => personal(a).localeCompare(personal(b), undefined, { sensitivity: 'base' });
  // 15 Dec (executive decision): Repay, members with an open loan first: overdue first (default), harvested (the
  // harvest reported on chain, repayment due now), due soonest or largest first.
  const owedOf = (m) => m.loans.reduce((t, x) => t + (x.left || 0), 0);
  const dueOf = (m) => Math.min(...m.loans.filter((x) => (x.left || 0) > 0).map((x) => x.due || Infinity));
  const harvestedOf = (m) => Math.min(...(shares.data?.[m.address]?.shares || []).filter((x) => x.loan && x.harvested).map((x) => x.harvested), Infinity);
  const overdueOf = (m) => m.loans.some((x) => x.overdue && (x.left || 0) > 0);
  const byDue = (a, b) => dueOf(a) - dueOf(b);
  const repayCmp = sub === 'harvested' ? (a, b) => (harvestedOf(a) - harvestedOf(b)) || byDue(a, b)
    : sub === 'due' ? byDue : sub === 'largest' ? (a, b) => owedOf(b) - owedOf(a)
      : sub === 'crop' ? (a, b) => cropOf(a).localeCompare(cropOf(b)) || byDue(a, b)
        : sub === 'issue' ? (a, b) => (ISSUES.indexOf(fins.get(a.key)?.issue || '') - ISSUES.indexOf(fins.get(b.key)?.issue || '')) || byDue(a, b)
          : (a, b) => (overdueOf(b) - overdueOf(a)) || byDue(a, b);
  const owing = membersAll.filter((m) => owedOf(m) > 0);
  // 17 Dec (executive decision): Financed (was Repay): her financed crops' dots, a warning when the expected sales are
  // below what she owes (coral) or a zone of them has a crop health issue (amber), By crop and By issue, and a divider
  // with its name between the groups of each option.
  const prices = useCropPrices();
  const priceOf = (crop) => {
    const b = (prices.data || []).find((x) => x.crop === crop);
    return { inrPerKg: b?.inrPerKg > 0 ? b.inrPerKg : b?.catalogueInrPerKg || 0 };
  };
  const finOf = (m) => {
    const fin = financedOf(shares.data?.[m.address]);
    const outlook = outlookOf(fin, priceOf);
    const health = healthOf(m.record, fin);
    return { fin, outlook, health, issue: issueOf(outlook, health) };
  };
  const fins = order === 'repay' ? new Map(owing.map((m) => [m.key, finOf(m)])) : new Map();
  // Her main crop: the financed crop with the most left to repay.
  const cropOf = (m) => [...(fins.get(m.key)?.fin || [])].sort((a, b) => b.loan.left - a.loan.left)[0]?.crop || '';
  const ISSUES = ['repay', 'health', ''];
  const ISSUE_GROUP = { repay: 'Hard to repay', health: 'Crop health issue', '': 'No issue' };
  const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
  // 17 Dec (executive decision): the due date in the divider, not on each row: two-week windows from a Monday, written as
  // Harvests' dates ("Due 30 Mar – 12 Apr").
  const dueMonth = (m) => {
    const t = dueOf(m);
    if (!Number.isFinite(t)) return 'No due date yet';
    const W = 14 * 86400; const MON = 345600;   // 5 Jan 1970, a Monday
    const a = MON + Math.floor((t - MON) / W) * W;
    const d = (x) => new Date(x * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
    return `Due ${d(a)} – ${d(a + W - 86400)}`;
  };
  const groupOf = (m) => (sub === 'largest' ? ''
    : sub === 'harvested' ? (Number.isFinite(harvestedOf(m)) ? 'Harvested' : 'Growing')
      : sub === 'due' ? dueMonth(m)
        : sub === 'crop' ? cap(cropOf(m) || 'Crop')
          : sub === 'issue' ? ISSUE_GROUP[fins.get(m.key)?.issue || '']
            : (overdueOf(m) ? 'Overdue' : dueMonth(m)));
  // 14 Dec: while messaging, the same list without members still joining (no title, nothing to reach them by).
  const list = (order === 'repay' ? [...owing.sort(repayCmp), ...membersAll.filter((m) => !(owedOf(m) > 0)).sort(abc), ...joiningAll.sort(abc)]
    : order === 'mode' ? [...joiningAll, ...sorted].sort((a, b) => rank(a) - rank(b) || abc(a, b))
      : [...ready.list.map((r) => r.m), ...membersAll.filter((m) => !ready.byKey.has(m.key)).sort(abc), ...joiningAll.sort(abc)])
    .filter(match).filter((m) => !ready.picking || !isJoining.has(m.key));
  const left = ready.picking ? 0 : list.length - n;
  // The Financed sort's group of a row (members not financed under one divider; members joining have none).
  const groupKey = (m) => (isJoining.has(m.key) ? '' : owedOf(m) > 0 ? groupOf(m) : 'Not financed');
  const divider = (key, text) => (
    <li key={key} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 0' }}>
      <span style={{ flex: 1, borderTop: `1px solid ${C.muted}` }} />
      <span style={{ color: C.muted, fontSize: 11, fontWeight: 700, letterSpacing: 0.4, whiteSpace: 'nowrap' }}>{text}</span>
      <span style={{ flex: 1, borderTop: `1px solid ${C.muted}` }} />
    </li>);
  const onQr = async (text) => {
    setScan(false);
    // Her crop agreement QR (her Ready share, 23 Oct): straight to L11 with that share picked.
    const share = /^nila:share:(\w+):/.exec(String(text || '').trim());
    if (share) { go(`loan/${share[1]}`); return; }
    const g = await accountFromQr(cfg, text);
    const m = g && all.find((x) => x.address === g);
    if (m) { pick(m.key); return; }
    // Someone not in the list yet (29 Oct): an assist-mode smartphone's QR carries the Polygon address, so the
    // leader goes on to Add a member with it (name, phone, then the field points).
    const n = memberOfQr(text);
    if (n) { scannedNewMember(n); go('tasks/member/qr'); return; }
    setMsg('Not a member of your union.');
  };
  const head = (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
      <RoundButton label="History" onClick={() => go('history')}><HistoryIcon color={C.text} /></RoundButton>
      <LeaderTasksButton onClick={() => go('tasks')} />
      <SettingsButton onClick={() => go('settings')} />
    </div>
  );
  const field = { height: 44, borderRadius: R.button, border: 0, background: C.raised, color: C.text, fontFamily: FONT, fontSize: 14 };
  const pillBtn = { ...field, height: 36, borderRadius: R.round, fontWeight: 700, padding: '0 14px', display: 'flex', alignItems: 'center',
    gap: 8, cursor: 'pointer', whiteSpace: 'nowrap', flexShrink: 0 };
  // One row of the list (15 Dec: a function, so the cash line can go before a row).
  const cutKey = cashSort ? ready.list.find((r) => r.tone && r.tone !== 'ok')?.m.key : undefined;
  const rowOf = (m, i) => {
    if (isJoining.has(m.key)) {
      return <ListRow key={m.key} first={i === 0} title={personal(m)} sub={<span style={{ color: C.muted }}>{shortNote(m.note)}</span>}
        trailing={<span style={{ flexShrink: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ height: 24, padding: '0 8px', borderRadius: R.round, background: C.raised, color: C.muted, fontSize: 11, fontWeight: 700, letterSpacing: 0.4,
            display: 'flex', alignItems: 'center' }}>Joining</span><ChevronIcon color={C.muted} /></span>}
        onClick={() => pick(m.key)} />;
    }
    // 14 Dec: in the Mode sort every row shows its mode, also a member with cash ready. 15 Dec: dots and the cash
    // chip in the Agreements sort only.
    const r = order === 'new' ? ready.byKey.get(m.key) : null;
    if (!r) {
      const mode = order === 'mode' && MODE_TEXT[modeOf(m)];
      if (ready.picking) {
        const how = ready.howOf(m);
        return <ListRow key={m.key} first={i === 0} title={personal(m)} sub={<span style={{ color: C.muted }}>{m.label}</span>}
          trailing={<span style={{ flexShrink: 0, display: 'flex', alignItems: 'center', gap: 8 }}><ReachChip how={how} /></span>}
          lead={<ReadyCircle on={!!ready.picked[m.key]} can={!!how} known={!!ready.reach} />}
          onClick={() => how && ready.toggle(m.key)} />;
      }
      // 15 Dec (executive decision): the contact name over the farm name only; the farm name as the title when the
      // contact book has no name. In the Repay sort a member who owes: when it is due (coral when overdue, Harvested
      // once reported) and what is left in the chip.
      const contact = m.address && book.data?.names.get(m.address)?.name;
      const owes = order === 'repay' && owedOf(m) > 0;
      const late = owes && overdueOf(m);
      const f = owes ? fins.get(m.key) : null;
      // 17 Dec: the dots only; the due date is in the divider.
      const when = owes && Number.isFinite(harvestedOf(m)) ? 'Harvested' : '';
      const sub = owes ? <span style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
        {f?.fin.length > 0 && <ReadyDots r={{ xs: f.fin.map((x) => ({ token: x.token, name: x.crop, crop: x.crop_key, colour: x.colour })) }} colourOf={ready.colourOf} />}
        <span style={{ color: late ? C.coral : C.muted, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{when || (f?.fin.length ? '' : m.label)}</span></span>
        : contact ? <span style={{ color: C.muted }}>{m.label}</span> : undefined;
      // The warning left of the amount; a tap says why in the info bar.
      const warn = f?.issue && (
        <button type="button" aria-label={f.issue === 'repay' ? 'Hard to repay' : 'Crop health issue'}
          onClick={(ev) => { ev.stopPropagation(); ready.setNote(issueText(f.issue, f.outlook, f.health)); }}
          style={{ width: 28, height: 24, padding: 0, border: 0, borderRadius: R.round, background: C.raised, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
          <WarnIcon size={14} color={f.issue === 'repay' ? C.coral : C.gold} /></button>);
      const chipStyle = { height: 24, padding: '0 8px', borderRadius: R.round, background: C.raised, color: C.muted, fontSize: 11, fontWeight: 700, letterSpacing: 0.4,
        display: 'flex', alignItems: 'center', whiteSpace: 'nowrap' };
      return <ListRow key={m.key} first={i === 0} title={personal(m)} sub={sub}
        trailing={mode ? <span style={{ flexShrink: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={chipStyle}>{mode}</span><ChevronIcon color={C.muted} /></span>
          : owes ? <span style={{ flexShrink: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
            {warn}
            <span style={{ height: 24, padding: '0 10px', borderRadius: R.round, border: `1px solid ${late ? C.coral : C.muted}`, color: late ? C.coral : C.text, fontSize: 12, fontWeight: 700,
              display: 'flex', alignItems: 'center', whiteSpace: 'nowrap' }}>{inr(owedOf(m))}</span><ChevronIcon color={C.muted} /></span> : undefined}
        onClick={() => pick(m.key)} />;
    }
    // Cash ready: the crop dots in place of the farm name, the amount in place of the chevron, and the row
    // coloured while a sort is chosen (11 Dec: green covered by the office cash, orange by brings, red beyond).
    const how = ready.howOf(m);
    const on = !!ready.picked[m.key];
    const last = ready.sentAt[m.key];
    // 15 Dec (executive decision): a loan of another season not repaid yet: no owed amount, the chip says Repay
    // first and the dots are grey.
    const repayFirst = m.loans.some((x) => (x.left || 0) > 0);
    return (
      <ListRow key={m.key} first={i === 0} title={personal(m)}
        sub={<span style={{ display: 'flex', alignItems: 'center', gap: 8 }}><ReadyDots r={r} colourOf={ready.colourOf} grey={repayFirst} /></span>}
        sub2={last && `${last.how === 'sms' ? 'SMS' : 'Notification'} sent ${new Date(last.at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}`}
        // 14 Dec: the amount in the chip's place (as Joining), with the chevron back.
        trailing={<span style={{ flexShrink: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
          {ready.picking && <ReachChip how={how} />}
          <span style={{ height: 24, padding: '0 10px', borderRadius: R.round, border: `1px solid ${C.muted}`, color: C.text, fontSize: 12, fontWeight: 700,
            display: 'flex', alignItems: 'center', whiteSpace: 'nowrap' }}>{repayFirst ? 'Repay first' : inr(r.total)}</span><ChevronIcon color={C.muted} /></span>}
        lead={ready.picking && <ReadyCircle on={on} can={!!how} known={!!ready.reach} />}
        onClick={() => (ready.picking ? how && ready.toggle(m.key) : pick(m.key))}
        // 15 Dec (executive decision): no red tint for now (a row the cash does not cover stays plain).
        style={cashSort && r.tone && r.tone !== 'short' ? { background: TONE[r.tone], borderTop: 0, borderRadius: R.button, padding: '12px 10px', margin: '0 -10px 4px', width: 'calc(100% + 20px)' } : undefined} />
    );
  };
  return (
    <MapCard style={{ padding: '0 8px', fontFamily: FONT, color: C.text }} head={head} map={map} full={!half}
      tools={<LegendChips legend={legend} onChange={setLegend} />} toolsEnd={<StyleSwitch />}>
      {note}
      <section aria-label="Members" style={{ background: C.ink, borderRadius: R.card, boxShadow: SHADOW, padding: '14px 22px 22px',
        display: 'flex', flexDirection: 'column', gap: 12, fontSize: 14, lineHeight: 1.5 }}>
        {/* 12 Dec: when the buttons don't fit beside it, "N members" goes up a line; the buttons stay on one line. */}
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingTop: 8 }}>
          <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
            {waiting ? 'Members' : `${membersAll.length} member${membersAll.length === 1 ? '' : 's'}`}
            {members.isFetching && !waiting && <UpdatingDot />}
          </h2>
          {/* 12 Dec: Send message (members with cash ready) next to Add a member. */}
          <span style={{ display: 'flex', gap: 8, marginLeft: 'auto' }}>
            <ReadySend ready={ready} style={pillBtn} />
            <button type="button" aria-label="Add a member" onClick={() => go('tasks/member')} style={pillBtn}>
              <UserPlusIcon color={C.text} />Add
            </button>
          </span>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <input type="search" value={q} onChange={(e) => { setQ(e.target.value); setN(PAGE); setMsg(''); }} placeholder="Search a member"
            aria-label="Search a member" style={{ ...field, flexGrow: 1, minWidth: 0, padding: '0 14px', outline: 'none', boxSizing: 'border-box' }} />
          {q && <ClearButton label="Clear the search" onClick={() => { setQ(''); setN(PAGE); setMsg(''); }} />}
          <button type="button" aria-label="Scan a wallet QR" onClick={() => { setScan(!scan); setMsg(''); }}
            style={{ ...field, width: 44, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
            <ScanIcon color={C.text} />
          </button>
          {/* 1 Dec: the list at once (a title just written on Stellar), not at the next minute's ask. */}
          <button type="button" aria-label="Refresh the member list" disabled={members.isFetching} onClick={() => members.refetch()}
            style={{ ...field, width: 44, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
              cursor: members.isFetching ? 'default' : 'pointer' }}>
            {/* 1 Dec: the icon spins while the list is read again. */}
            <span style={{ display: 'flex', animation: members.isFetching ? 'nila-spin 900ms linear infinite' : 'none' }}><RefreshIcon color={C.text} /></span>
            <style>{'@keyframes nila-spin{to{transform:rotate(360deg)}}'}</style>
          </button>
        </div>
        {scan && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <CameraView mode="qr" onText={onQr} />
            <span style={{ color: C.muted }}>Scan the member's QR or account number.</span>
          </div>
        )}
        {msg && <span style={{ color: C.coral, fontWeight: 700 }}>{msg}</span>}
        {cropHits.length > 0 && (
          <ul aria-label="Crops" style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
            {cropHits.map((c, i) => {
              const count = c.groups.reduce((t, g) => t + g.shares.length, 0);
              return (
                <ListRow key={`crop-${c.crop}`} first={i === 0} title={`${c.name} · ${count} crop agreement${count === 1 ? '' : 's'}`}
                  onClick={() => go(`harvests/all_${harvestCrop(c.crop)}`)}
                  // As the search field: grey, rounded, 44 high.
                  style={{ background: C.raised, borderRadius: R.button, borderTop: 0, minHeight: 44, padding: '0 14px' }}
                  lead={<span aria-hidden="true" style={{ width: 22, height: 22, flexShrink: 0, borderRadius: R.round, border: `3px solid ${c.colour || C.accent}`,
                    boxSizing: 'border-box', background: `${c.colour || C.accent}55` }} />} />
              );
            })}
          </ul>
        )}
        <ReadyBar ready={ready} order={order} setOrder={setOrder} sub={sub} setSub={setSub} />
        <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', borderTop: `1px solid ${C.raised}` }}>
          {list.slice(0, ready.picking ? list.length : n).flatMap((m, i) => (
            // 15 Dec (executive decision): in the Agreements sort a line where the cash at the office stops covering the
            // members above it (at the top when it covers none), in place of the red tint.
            cashSort && !ready.picking && m.key === cutKey ? [
              <li key={`cut-${m.key}`} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 0' }}>
                <span style={{ flex: 1, borderTop: `1px solid ${C.muted}` }} />
                <span style={{ color: C.muted, fontSize: 11, fontWeight: 700, letterSpacing: 0.4, whiteSpace: 'nowrap' }}>{i === 0 ? 'No cash available' : 'Cash available ends here'}</span>
                <span style={{ flex: 1, borderTop: `1px solid ${C.muted}` }} />
              </li>, rowOf(m, i)]
              : order === 'repay' && !ready.picking && (i === 0 || groupKey(list[i - 1]) !== groupKey(m)) && groupKey(m) ? [divider(`g-${m.key}`, groupKey(m)), rowOf(m, i)]
                : [rowOf(m, i)]))}
          {waiting && <li><SkeletonRows rows={5} /></li>}
          {!waiting && !list.length && <li style={{ color: C.muted, padding: '12px 0', borderTop: `1px solid ${C.raised}` }}>
            {needle ? 'No member found.' : 'No members yet.'}</li>}
        </ul>
        {left > 0 && (
          <button type="button" onClick={() => setN(n + MORE)} style={{ ...field, fontWeight: 700, cursor: 'pointer' }}>
            Show {Math.min(MORE, left)} more of {left}
          </button>
        )}
      </section>
    </MapCard>
  );
}
