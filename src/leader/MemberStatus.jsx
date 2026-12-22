// G2 (board LeaderMember): one grower for the leader, a map card from G1 (#/members/<title id>). Header: back to G1,
// her farm name, settings. Her map with this season's crops; then, from what the app can already read:
// property and fields (the title's fields); Lending (what she owes, repay date) with Repay (Photo count → the desk)
// and Mark as default (fund_core.mark_default, once her loan is past due); Invested (fund_core.position) with Invest
// more (→ the desk); Redeem from the plan (her crop agreements not drawn yet; Ready → L11); her record.
// DESIGN GAPs (left out, no data or no call yet): crop health, Batches (the Harvests tab), the lending chart and the
// repayment outlook, the rate on her investment, Plan next year, refreshing the record.
import { goBack } from '../shell/goBack';
import BorderMap, { SOIL_COLOUR } from '../border/BorderMap';
import { useBorderClient, useBorderJob } from '../border/hooks';
import { cloneElement, useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import QRCode from 'qrcode';
import { Keypair } from '@stellar/stellar-sdk';
import { CardButton, ConfirmCard, Text, useUnionInfo } from '../shell/SettingsParts';
import PhoneField, { phoneOk, phoneValue } from '../register/PhoneField';
import { useStellarConfig, useInvestment } from '../stellar/hooks';
import { readContract, signedAllowSmsClaims, signedUpdate, sv } from '../stellar/soroban';
import { PendingScreen, TxScreens, useSorobanTx } from '../stellar/TxStatus';
import { usePendingApprovals, usePlanClient } from '../plan/hooks';
import { C, FONT, R } from '../shell/tokens';
import { BrokenPiggyIcon, ChevronIcon, FileIcon, TrashIcon, WarnIcon } from '../shell/icons';
import MapCard from '../shell/MapCard';
import AreaMap from '../plan/AreaMap';
import { unionCentre, useLeaderMap } from './unionMap';
import { areaM2 } from '../plan/mapTap';
import { areasOf } from '../plan/record';
import { rowsInSeason } from '../plan/PlanResult';
import { SEASON, areaNames } from '../loan/MyShares';
import { SkeletonRows } from '../shell/Skeleton';
import LandFacts, { SOIL_NAME, groundLines, groundPins } from './LandFacts';
import { useGround } from '../plan/hooks';
import { inr } from '../plan/ui';
import { joinedHere, markJoined, useLoanDues, useUnionMembers, useUnionShares } from './unionMembers';
import { useNilaSigner } from '../wallet/signer';
import { keypadClient } from '../keypad/api';
import { shareOfToken } from '../machine/hooks';
import PhotoCount from '../loan/PhotoCount';
import { recordCash } from '../loan/CashDesk';
import { overRoom, useDeskRoom } from '../loan/deskRoom';
import { AssetScreen, Card, NoteBar, QrCircle, Secondary, Stepper } from '../loan/AssetParts';
import { Primary } from '../plan/ui';
import WithdrawStart from '../loan/WithdrawStart';
import StartHelp from '../loan/StartHelp';
import RouteToField from './RouteToField';
import { LegendChips, StyleSwitch, g2Return, useMapLegend } from './MapLegend';
import { useUnionOffice } from '../union/office';
import { useCropPrices } from './harvestData';
import { HARD_TO_REPAY, financedOf, outlookOf } from './financed';
import { useTitleFields } from '../plan/titleFields';
import { PersonalName } from '../union/UnionCards';
import { useContactBook } from '../union/hooks';
import { qrSignedByKey, useSessionUntil } from '../stellar/session';
import { clearRecoverScan, markRecover, markRecoverScan, useInviteLink, useKeypadClient, useKeypadMembers, useRecoverPhone, wantsRecoverScan } from '../keypad/hooks';
import { PHONE_KEY_TEXTS } from '../wallet/phoneKeyTexts';
import CameraView from '../shell/CameraView';
import DeskCard from '../shell/DeskCard';
import { formerMember, scannedNewMember } from './AddMember';
import { JOIN_TEXTS } from './joinTexts';
import { Bouncing } from '../register/RegFrame';
import CodeBoxes from '../shell/CodeBoxes';

const U = 10_000_000;
const n = (v) => Number(BigInt(v ?? 0)) / U;
const month = (d) => {
  const t = new Date(d); const day = t.getDate();
  return `${day <= 10 ? 'start of' : day <= 20 ? 'mid' : 'end of'} ${t.toLocaleDateString('en-GB', { month: 'short' })}`;
};
const fromLabel = (ts) => `From ${new Date(ts * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`;

// A crop agreement's state: Planned (from <month>), Ready (Take up → L11), Financed / Overdue from her open loan, Repaid
// once drawn and no loan is open any more. Harvested / Sold need the harvest and sales data (later).
function stateOf(x, loans) {
  const loan = loans.find((l) => l.token === x.token);
  // Taken up and before its last draw date (27 Oct): machine hours can still be added.
  const more = !!loan && !loan.overdue && (!x.final || Date.now() / 1000 <= x.final);
  if (loan) return loan.overdue ? { label: 'Overdue', bg: 'rgba(230,146,131,0.18)', fg: C.coral } : { label: 'Financed', bg: C.ink, fg: C.muted, more };
  if (x.drawn) return { label: 'Repaid', bg: C.ink, fg: C.text };
  if (x.lapsed) return { label: 'Not used · lapsed', bg: C.ink, fg: C.muted };   // past its last draw date (25 Oct)
  // 18 Nov: held until her land is checked (open cash above ₹1 lakh): listed, no Get the cash.
  if (x.held === 'land_check') return { label: 'Land check first', bg: 'rgba(230,146,131,0.18)', fg: C.coral };
  if (x.ready) return { take: true };
  // 12 Dec: on Polygon but not attested on Stellar yet: no opening date to show (was "From 1 Jan", the zero date).
  if (!x.from) return { label: 'Not attested yet', bg: C.ink, fg: C.muted };
  return { label: fromLabel(x.from), bg: C.ink, fg: C.muted };
}

// 22 Dec: the Land row (farm name, owned or tenant) removed: her farm name is G2's title.

// 3 Dec: one height for every row (32, as the Route row's button), its text centred.
const ROW_H = 32;
function Row({ k, v, tone }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, minHeight: ROW_H }}>
      <span style={{ color: C.muted }}>{k}</span>
      <span style={{ fontWeight: 700, textAlign: 'right', color: tone || C.text }}>{v}</span>
    </div>
  );
}
// gap: 8 by default; Join the union takes 20, the Assets cards' gap (13 Nov).
const Section = ({ title, right, children, gap = 8 }) => (
  <section style={{ borderTop: `1px solid ${C.raised}`, paddingTop: 16, display: 'flex', flexDirection: 'column', gap }}>
    {(title || right) && (
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'baseline' }}>
        <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>{title}</h2>
        {right && <span style={{ fontWeight: 700 }}>{right}</span>}
      </div>
    )}
    {children}
  </section>
);
const btn = (enabled = true) => ({ flex: 1, height: 44, borderRadius: R.button, border: 0, background: C.raised, color: C.text, fontFamily: FONT,
  fontSize: 14, fontWeight: 700, opacity: enabled ? 1 : 0.5, cursor: enabled ? 'pointer' : 'default' });

export default function MemberStatus({ id, go }) {
  const api = usePlanClient();
  const members = useUnionMembers(api);
  const desk = useDeskRoom();
  const { data: cfg } = useStellarConfig();
  const found = (members.data || []).find((x) => x.route === id);
  // 11 Dec: while her recovery waits, G2 shows only her name rows and the wait (no other sections or buttons).
  const recovering = useRecovery(found?.address);
  // Plan 057: the same while her smart account's update waits the union's wait after the recovery (the same ring).
  const upd = recovering.k?.recovery?.update;
  const updating = upd?.state === 'moving' && !!upd.at;
  const locked = (recovering.r === 'pending' && !!recovering.k?.recovery?.at) || updating;
  const lockedUntil = recovering.r === 'pending' ? recovering.k?.recovery?.at : upd?.at;
  // No land title yet, a border job open (14 Nov): the job's fields (as on the field-borders screen) on G2's map.
  const pendingJob = found && !found.titleId && !found.lands?.length ? found.job : null;
  const border = useBorderJob(pendingJob);
  // While a member's G2 is open the list is asked every 20 s (only changed rows): crop agreements just made show soon (26 Oct).
  const refetchMembers = members.refetch;
  useEffect(() => { const t = setInterval(() => refetchMembers(), 20_000); return () => clearInterval(t); }, [refetchMembers]);
  // Her crop agreements from the members list (25 Oct); hers are read on-chain again whenever her G2 opens.
  const shares = useUnionShares(api, { fresh: found?.key });
  // Her plan (what grows on each area today): one call for her plan only, not one per member.
  const planId = shares.data?.[found?.address]?.planId;
  // Self mode (5 Nov): an ID-checked member (fx_pool.id_checked) makes her crop plan in her own app; G2 offers none.
  const pendingPlans = usePendingApprovals();
  const idChecked = useQuery({ queryKey: ['stellar', 'idChecked', found?.address], enabled: !!cfg && !!found?.address,
    staleTime: 5 * 60_000, queryFn: () => readContract(cfg, 'fx_pool', 'id_checked', [sv.address(found.address)]).catch(() => false) });
  const plan = useQuery({ queryKey: ['plan', 'byId', planId], enabled: !!api && !!planId, staleTime: 5 * 60_000,
    queryFn: () => api.plan(planId) });
  // The refresh icon (27 Oct): the members list, this member's crop agreements on-chain and the plan again; it turns meanwhile.
  const [refreshing, setRefreshing] = useState(false);
  // 17 Dec: before the repay date a tap on the icon only shows why, in the info bar (each tap shows it again).
  const [defaultNote, setDefaultNote] = useState(0);
  const refresh = async () => {
    setRefreshing(true);
    try { await Promise.all([members.refetch(), shares.refetch(), planId ? plan.refetch() : null]); } finally { setRefreshing(false); }
  };
  // Her open loans: the node's list, plus any drawn share it does not hold yet (read from the share on-chain).
  const loans = useMemo(() => {
    if (!found) return undefined;
    // What is left and overdue come from her shares on-chain where read (the node's list carries the cash drawn only).
    const chain = Object.fromEntries((shares.data?.[found.address]?.shares || []).filter((x) => x.loan).map((x) => [x.token, x.loan]));
    const extra = Object.values(chain).filter((x) => !found.loans.some((l) => l.token === x.token));
    return [...found.loans.map((l) => (chain[l.token] ? { ...l, ...chain[l.token] } : l)), ...extra];
  }, [found, shares.data]);
  const dues = useLoanDues(loans);
  const m = useMemo(() => {
    if (!found) return found;
    const mine = shares.data?.[found.address] || {};
    return { ...found, plan: plan.data, shares: mine.shares || [],
      loans: loans.map((l) => ({ ...l, due: dues.data?.[l.token] || 0, dueFailed: dues.data?.[l.token] === null, ...((mine.shares || []).find((x) => x.token === l.token) ? { crop: mine.shares.find((x) => x.token === l.token).crop } : {}) })) };
  }, [found, loans, shares.data, dues.data, plan.data]);
  const inv = useInvestment(m?.address);
  const tx = useSorobanTx();
  // 17 Dec (executive decision): expected sales against what she owes (Lending); the crop health is on the crop plan screen.
  const prices = useCropPrices();
  const fin = financedOf(m);
  const outlook = outlookOf(fin, (crop) => { const b = (prices.data || []).find((x) => x.crop === crop); return { inrPerKg: b?.inrPerKg > 0 ? b.inrPerKg : b?.catalogueInrPerKg || 0 }; });
  // Invest runs in place (22 Oct): the button row turns into Photo count | Cash teller; Photo count opens the C6 count
  // with her. Withdraw (24 Oct) opens Pay out cash: the leader hands over the cash and scans her signed QR; with no
  // withdrawal on its way it starts one (26 Oct, A1: the request QR, the member's signed answer).
  const s = useNilaSigner();
  const [act, setAct] = useState();          // 'invest': the row shows the count choice
  const [step, setStep] = useState();        // 'count' (C6)
  const office = useUnionOffice();           // where Route to the field starts without a GPS fix (3 Dec)
  // 3 Dec: G2's map is the Members map focused on her land, with the Members legend (shared, MapLegend) and its chips.
  const [legend, setLegend] = useMapLegend('members');
  const focused = useLeaderMap(legend, Math.round(window.innerHeight * 0.62), true, found?.key || null);
  // Members opened from here (back, or a tap on her land) opens half way, as this card (3 Dec). Set while G2 is open:
  // Members reads it as it first renders, before G2's own clean-up would run. A tap on the tab bar clears it.
  useEffect(() => { g2Return.on = true; }, []);
  // 3 Dec: a title minted on Polygon has its outline in the NFT's own metadata (the node keeps none): read once, for
  // Route to the field, as her land title page does (useTitleFields): one read when G2 opens, so the route's first
  // request already goes to the outline.
  const polyTitle = found && !found.outlines?.length ? found.titleId ?? found.lands?.[0] ?? null : null;
  const polyShape = useTitleFields(polyTitle, polyTitle != null, null, null);
  const [noPhotos, setNoPhotos] = useState(false);
  const [bring, setBring] = useState(0);     // Invest (7 Nov): Bring cash to the office, the amount she invests
  const [scanning, setScanning] = useState(false);
  const [syncing, setSyncing] = useState(false);   // Sync with phone: its own QR screen (13 Nov)
  const [recoverScan, setRecoverScan] = useState();  // plan 054 §5: the member's keypad row, scanning the new phone
  const [helpError, setHelpError] = useState();
  const helpUntil = useSessionUntil(m?.address);
  // 22 Dec: water, soil and trees recorded for her land (LandFacts), summed up in their section below.
  const groundLand = found?.titleId ?? found?.lands?.[0] ?? null;
  const ground = useGround(groundLand);
  // The header shows the full name from the leaders' contact book when this phone can read it (15 Nov).
  const book = useContactBook();
  const borderApi = useBorderClient();
  // Sign later (plan 050): a member mapped without her phone holds her title on a keyless placeholder (G…, not a smart
  // account) until her QR is scanned. A keypad member's is moved when her phone is set up, not by a scan.
  // Plan 054: a keypad member's placeholder joins the same way (the one SMS, then her QR or the code).
  const holder = /^G[A-Z2-7]{55}$/.test(m?.address || '') && (m?.joined === false || (!!m?.keypadId && m?.joined !== true));
  const labels = useMemo(() => {
    // Only what grows on an area today (sown, not harvested), as on A5; an area with nothing in the ground stays plain.
    // A financed share grows too (23 Oct): its draw is the start, whatever the plan's sowing date says.
    const seasons = m?.plan?.plan?.seasons || [];
    const today = new Date();
    const out = {};
    seasons.forEach((_, i) => Object.entries(rowsInSeason(seasons, i)).forEach(([z, r]) => {
      if (r.sow && new Date(r.sow) <= today && (!r.harvest || new Date(r.harvest) >= today)) out[z] = { text: r.name, colour: r.colour };
    }));
    (m?.shares || []).filter((x) => x.loan).forEach((x) => x.zones.forEach((z) => { out[z] = { text: x.crop, colour: x.colour }; }));
    return out;
  }, [m]);
  // Still loading, or only the list kept on this phone while the fresh one loads (a new member is not in it yet,
  // 23 Oct): the skeleton, never "not in your union's list".
  if (members.isLoading || (!found && (members.isFetching || members.isPlaceholderData))) {
    return (
      <MapCard map={<span />} header={{ title: '', onBack: () => goBack('members'), onSettings: () => go('settings') }} style={{ padding: '0 8px', fontFamily: FONT, color: C.text }}>
        <SkeletonRows rows={4} />
      </MapCard>
    );
  }
  const back = () => go('members');
  if (!m) {
    return (
      <MapCard map={<span />} header={{ title: 'Member', onBack: () => goBack('members'), onSettings: () => go('settings') }} style={{ padding: '0 8px', fontFamily: FONT, color: C.text }}>
        <p style={{ color: C.muted, padding: '0 14px' }}>This member is not in your union's list.</p>
      </MapCard>
    );
  }
  if (step === 'count') {
    // Invest (7 Nov): the amount set under Bring cash to the office is invested; the rest of the count is change.
    return <PhotoCount name={`Invest · ${m.label}`} target={bring} verb="Invest" desk={desk.data}
      onBack={() => setStep()} onDone={async (c) => {
        setStep();
        if (!(await recordCash({ tx, leader: s.stellarAddress, cfg, purpose: 'invest', who: m.address, total: c.total, s3Keys: c.s3Keys, amount: bring }))) setNoPhotos(true);
      }} />;
  }
  if (tx.status !== 'idle') return <TxScreens tx={tx} onClose={() => { tx.reset(); setStep(); members.refetch(); }} onRetry={() => tx.retry()} />;
  // Withdraw (26 Oct, A1): with a withdrawal on its way or ready, Pay out cash collects it; otherwise the leader starts
  // one and the member answers the request on their phone.
  const p = inv.data;
  const withdrawing = !!p && (BigInt(p.pending_shares ?? 0) > 0n || BigInt(p.claimable_shares ?? 0) > 0n);
  const free = p ? Math.max(0, n(p.free) - (BigInt(p.locked ?? 0) > 0n ? 1 : 0)) : 0;
  // Help (A2, 26 Oct): the member's help QR starts a 5-minute session in which this leader acts for the member.
  // No generic Help button (26 Oct): an action that needs the member's consent asks for the member's QR itself, then
  // goes on (withdraw, pay out); one scan covers 5 minutes of them.
  // Sync with phone (13 Nov; was an inline white card): a full QR screen like the app's other QRs.
  if (syncing) return <LiteDataQr m={m} inv={inv} onClose={() => setSyncing(false)} />;
  if (recoverScan) return <RecoverScan k={recoverScan} address={m.address} onDone={() => setRecoverScan()} />;
  if (scanning) {
    return <StartHelp member={m.address} label={m.label} title={scanning.what} onBack={() => setScanning(false)}
      onPair={scanning.holder ? (account) => (m.keypadId ? keypadClient(s).smsAccount(m.keypadId, account) : borderApi.pairHolder(m.address, account)) : undefined}
      qrOnly={scanning.what === 'Join the union'}
      onStarted={() => { const then = scanning.then; setScanning(false); then(); }} />;
  }
  const withQr = (what, then) => () => (helpUntil > Date.now() / 1000 + 10 ? then() : setScanning({ what, then }));
  const payOut = () => tx.run({
    label: `Pay out the withdrawal · ${m.label}`, rows: [['Member', m.label]],
    contractName: 'fund_core', fn: 'claim_junior_cash', session: m.address,
    args: [sv.address(cfg.union), sv.address(m.address), sv.address(s.stellarAddress), sv.i128(0n)],
    invalidate: [['stellar', 'investment'], ['stellar', 'unionCash']],
  });
  if (step === 'withdraw') {
    return <WithdrawStart cfg={cfg} member={m.address} label={m.label} free={free} tx={tx} onBack={() => setStep()}
      map={m.record ? <AreaMap record={m.record} /> : <span />} />;
  }
  const now = Date.now() / 1000;
  // The land from its field record, else (record not built yet, 28 Oct) from the title's own fields, as the Assets map.
  const areas = areasOf(m.record);
  const fields = m.record ? m.record.meta?.geometry?.field_features?.features || [] : m.fields || [];
  const acres = (m.record ? areas.reduce((a, z) => a + (z.area_m2 || 0), 0) : fields.reduce((a, f) => a + areaM2(f.geometry), 0)) / 4046.86;
  const hasLand = !!m.record || fields.length > 0;
  // A crop agreement's areas by their field names (13 Nov; "Area 1 + 2 + 3 + 5" said nothing to the leader), each
  // field once, as the crop plan screens; "Area n" only for an area without a name.
  const zoneName = Object.fromEntries((m.record?.zones || []).filter((z) => z.name).map((z) => [z.zone_id, z.name]));
  const fieldsOf = (x) => {
    const nos = String(x.area ?? '').split(' + ');
    return x.zones.length ? areaNames(x.zones.map((z, i) => zoneName[z] || `Area ${nos.length === x.zones.length ? nos[i] : (areas.findIndex((y) => y.zone_id === z) + 1 || '')}`.trim())) : x.area != null ? `Area ${x.area}` : '';   // 12 Dec: a crop agreement the node does not know has no area
  };
  // 17 Nov: what a crop agreement gives to collect: its attested cash (else the plan's) and its vouchers' value (the plan's).
  const collectLine = (x) => {
    const p = m.plan?.plan || {};
    const same = (a, b) => a.length === b.length && a.every((z) => b.includes(z));
    const sh = (p.shares || []).find((s) => s.crop === x.crop_key && same(s.zones || [s.zone], x.zones));
    const rows = !sh ? [] : sh.green_manure === true
      ? (p.soil_cover || []).filter((c) => c.finance && c.sow === sh.from_date && (sh.zones || [sh.zone]).includes(c.zone))
      : (p.seasons || []).flatMap((se) => se.rows).filter((r) => r.crop === sh.crop && r.sow === sh.from_date && (r.zones || [r.zone]).some((z) => (sh.zones || [sh.zone]).includes(z)));
    const cash = x.cash ?? sh?.loan_amount;
    const vouchers = rows.reduce((a, r) => a + (r.finance?.voucher_value || 0), 0);
    if (cash == null) return fieldsOf(x);
    return `${inr(Math.round(cash))} cash${vouchers ? ` + ${inr(Math.round(vouchers))} vouchers` : ''}`;
  };
  const owed = m.loans.reduce((a, x) => a + (x.left || 0), 0);
  const loan = [...m.loans].sort((a, b) => (a.due || 9e12) - (b.due || 9e12))[0];
  const dueLoan = m.loans.find((x) => x.due && x.due < now);
  const invested = inv.data ? n(inv.data.invested) : null;
  const markDefault = () => tx.run({
    label: `Mark as default · ${m.label}`, rows: [['Owed', inr(dueLoan.left)], ['Crop agreement', dueLoan.crop || '—']],
    contractName: 'fund_core', fn: 'mark_default', args: [sv.address(cfg.union), sv.bytes32(dueLoan.token)],
    invalidate: [['stellar', 'unionMembers'], ['stellar', 'unionShares'], ['stellar', 'loans']],
  });
  // Her fields only (23 Oct): until her record is in, no map at all, never the leader's own fields.
  // Map taps (24 Oct rule): her property again → back to the list (only her property is on G2's map).
  // No record yet: the title's fields, as the Assets map (28 Oct).
  // 14 Nov: her title's fields with their names (as on her land title), not the record's areas; the areas only when
  // the title has no fields.
  const titleFields = m.fields?.length ? m.fields : fields;
  // White borders, a faint fill (outline: fill 0.06).
  const jobFields = pendingJob && border.data?.fields?.length ? border.data : null;
  const onUnionMap = titleFields.length > 0 && !!focused.map;
  const map = jobFields && !titleFields.length ? <BorderMap fields={jobFields.fields} plan={jobFields.plan} fitBottom={Math.round(window.innerHeight * 0.55)} />
    : onUnionMap ? focused.map
    : titleFields.length ? <AreaMap record={{ zones: titleFields.map((f, i) => ({ zone_id: f.id || `f${i}`, geometry: f.geometry })) }}
    labels={Object.fromEntries(titleFields.map((f, i) => [f.id || `f${i}`, { text: f.name || `Field ${i + 1}`, colour: '#ffffff', outline: true }]))} onSelect={() => go('members')} />
    : m.record ? <AreaMap record={m.record} labels={labels} onSelect={() => go('members')} />
      // No land (13 Nov: e.g. her title removed): the union's land, as the crop plan's no-title map.
      : <AreaMap record={null} center={unionCentre(members.data)} />;
  // 22 Dec: her water sources, trees and tests on G2's map too (the Resources icons).
  const pins = groundPins(ground.data);   // no hook here: early returns above
  const mapWithPins = pins.length && map?.type === AreaMap ? cloneElement(map, { pins }) : map;
  const myLands = new Set([m.titleId, ...(m.lands || [])].filter((x) => x != null).map(String));
  const titled = myLands.size > 0;   // 20 Nov: a land title in the union (investing needs one)
  const waiting = (pendingPlans.data?.plans || []).find((p) => myLands.has(String(p.land_id)));
  const planBtn = <button type="button" style={{ ...btn(), flex: 'none', width: '100%' }} onClick={() => go(`memberplan/${m.route}`)}>View the crop plan</button>;
  // Invested (13 Nov): above Join the union before the member has joined (the amount only; actions after joining).
  const investedSection = m.address && (
        <Section title="Invested" right={invested == null ? '…' : `${Math.round(invested).toLocaleString('en-IN')} nIN`}>
          {/* Her actions start here only (executive decision 22 Oct: Members → G2 → action; the Cash tab is the union's money).
              Nothing invested: Invest only; else Invest more and Withdraw. Invest opens the count choice. */}
          {/* 20 Nov: only a land title holder may invest (fund_core.deposit_junior, holds_title; "junior = holds a title"):
              without one, no Invest button but what to do first (the contract refused it with error #7). */}
          {m.joined === false ? null : !act && !titled ? (
            <>
              <span style={{ color: C.muted, fontSize: 14 }}>Mint a land title first to invest.</span>
              {/* In a row as below: btn's flex: 1 in the Section's column would squash its height. */}
              {invested > 0 && <div style={{ display: 'flex' }}><button type="button" style={btn(withdrawing || free >= 1)} disabled={!withdrawing && free < 1}
                onClick={withdrawing ? withQr('Pay out the withdrawal', payOut) : withQr('Withdraw', () => setStep('withdraw'))}>{withdrawing ? 'Pay out withdrawal' : 'Withdraw'}</button></div>}
            </>
          ) : !act ? (
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" style={btn()} onClick={() => { setAct('invest'); setNoPhotos(false); }}>{invested > 0 ? 'Invest more' : 'Invest'}</button>
              {invested > 0 && <button type="button" style={btn(withdrawing || free >= 1)} disabled={!withdrawing && free < 1}
                onClick={withdrawing ? withQr('Pay out the withdrawal', payOut) : withQr('Withdraw', () => setStep('withdraw'))}>{withdrawing ? 'Pay out withdrawal' : 'Withdraw'}</button>}
            </div>
          ) : (
            <>
              {/* Invest (7 Nov): the amount first, as on her A7 Invest; the count then needs at least this much. */}
              <span style={{ color: C.muted }}>Bring cash to the office</span>
              <Stepper value={bring} set={setBring} min={0} unit="₹" label="Rupees to invest" />
              {desk.data && bring > desk.data.room && <NoteBar>{overRoom(desk.data, bring)}</NoteBar>}
              {/* 4 Dec: above the room, the count buttons are hidden; the line above says why. */}
              {!(desk.data && bring > desk.data.room) && (
                <div style={{ display: 'flex', gap: 8 }}>
                  <button type="button" style={btn(bring >= 1)} disabled={bring < 1} onClick={() => setStep('count')}>Photo count</button>
                  <button type="button" style={btn(false)} disabled>Cash teller · soon</button>
                </div>
              )}
            </>
          )}
          {act && (
            <button type="button" onClick={() => { setAct(); setBring(0); }} style={{ alignSelf: 'center', border: 0, background: 'transparent', color: C.muted,
              fontFamily: FONT, fontSize: 14, cursor: 'pointer', padding: 4 }}>
              Cancel
            </button>
          )}
          {noPhotos && <span style={{ color: C.coral }}>The photos were not saved, so the cash was not recorded. Count again.</span>}
        </Section>
      );
  // Route to the field (2 Dec, executive decision): from the union office (3 Dec: its nila.geo, useUnionOffice) to the
  // field, then the walk line; only for a member whose fields are on the map.
  // 3 Dec (executive decision): the title's property outline (its metadata), each part on its own; her fields only when
  // the title has no outline.
  const outlineParts = (m.outlines?.length ? m.outlines : polyShape?.outline ? [polyShape.outline] : []).flatMap((g) => (g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : []))
    .map((coordinates) => ({ name: 'Property', geometry: { type: 'Polygon', coordinates } }));
  const routeFields = (outlineParts.length ? outlineParts : titleFields.map((f, i) => ({ name: f.name || f.properties?.name || `Field ${i + 1}`, geometry: f.geometry })))
    .filter((f) => f.geometry);
  if (step === 'route' && routeFields.length) {
    return <RouteToField fields={routeFields} office={office} onBack={() => setStep()} />;
  }
  // 22 Dec: her fields' names and the soil picked with each border (the record's areas carry it per field).
  // Her field names from the title (the route's parts may be the property's outline, named "Property").
  const fieldNames = [...new Set((titleFields.length ? titleFields.map((f, i) => f.name || f.properties?.name || `Field ${i + 1}`)
    : (m.record?.zones || []).map((z) => z.field).filter(Boolean)))];
  const soils = Object.fromEntries((m.record?.zones || []).filter((z) => z.field && z.soil).map((z) => [z.field, z.soil]));
  const landLines = groundLines(ground.data, soils);
  const soilTypes = [...new Set(Object.values(soils).map((n) => SOIL_NAME[n]).filter(Boolean))];
  if (step === 'land' && groundLand != null) {
    // Her fields on the map, where a tap (or her location) sets the point of a well, trees or a test.
    const landRecord = titleFields.length ? { zones: titleFields.map((f, i) => ({ zone_id: f.id || `f${i}`, geometry: f.geometry })) } : m.record;
    // 22 Dec: her fields in their soil's colour (the soil map), with the Soil type legend (MapStage).
    const soilOf = (name) => SOIL_COLOUR[soils[name]];
    const landLabels = titleFields.length
      ? Object.fromEntries(titleFields.map((f, i) => [f.id || `f${i}`, soilOf(f.name) ? { text: f.name || `Field ${i + 1}`, colour: soilOf(f.name) } : { text: f.name || `Field ${i + 1}`, colour: '#ffffff', outline: true }]))
      : Object.fromEntries((m.record?.zones || []).map((z) => [z.zone_id, soilOf(z.field) ? { text: z.name || z.field, colour: soilOf(z.field) } : { text: z.name || z.field, colour: '#ffffff', outline: true }]));
    return <LandFacts landId={groundLand} fields={fieldNames} record={landRecord} labels={landLabels} onBack={() => setStep()} />;
  }
  return (
    <MapCard full={false} map={mapWithPins} tools={onUnionMap ? <LegendChips legend={legend} onChange={setLegend} /> : undefined} toolsEnd={onUnionMap ? <StyleSwitch /> : undefined} header={{ title: (m.address && book.data?.names.get(m.address)?.name) || m.label, onBack: () => goBack('members'), onSettings: () => go('settings'), busy: refreshing,
      onRefresh: refresh }}
      style={{ fontFamily: FONT, color: C.text, fontSize: 14, lineHeight: 1.5 }}>
      {/* The card's 22 px side padding (MapCard takes the sheet's padding back for screens with cards of their own). */}
      <div style={{ padding: '0 14px', display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        {hasLand && groundLand == null && <Row k="Property" v={`${acres.toFixed(1)} acres`} />}
        {/* Fields: the fields her title was minted with (L3/L4), from the title's record (meta.geometry.field_features);
            the record's areas are only for the crops on the map. "—" when the record lists none. */}
        {hasLand && groundLand == null && <Row k="Fields" v={fields.length || '—'} />}
        {routeFields.length > 0 && (
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, minHeight: ROW_H }}>
            <span style={{ color: C.muted }}>Route</span>
            {/* 3 Dec: its text lines up with the other values (the pill reaches into the right margin). */}
            <button type="button" onClick={() => setStep('route')} style={{ height: 28, padding: '0 12px', marginRight: -12, borderRadius: R.round, border: 0,
              background: C.raised, color: C.text, fontFamily: FONT, fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>Show route</button>
          </div>
        )}
        {m.address && <AccountKind address={m.address} />}
        {/* 3 Dec: rented or own land, from the contact book (leaders only); no entry for her yet, no row. */}
        {/* The leaders' contact book (1 Nov): the member's full name, beside the public farm name in the header. */}
        {m.address && <PersonalName address={m.address} phone={m.phone} />}
        {locked && <RecoveryWait at={lockedUntil} />}
        {!locked && (<>
        {/* Moved by the operator (7 Nov): her account holds her title and investment but does not name the union yet; one
            scan of her help QR sends her signed set_union (StartHelp), which also turns on her recovery. */}
        {m.joined === false && !holder && investedSection}
        {/* Sign later (plan 050, 15 Nov): her title and crop plan never wait for this scan. The scan joins her account;
            a new member's account is paired with the holding address her title was minted to (holder: her placeholder). */}
        {/* Plan 054: a title on a placeholder (sign later): the one SMS to the number the leader types, or (a self-mode
            member, no SMS) the scan of the member's QR. An operator-moved account (C…): the steps as before. */}
        {/* 26 Nov: the SMS went already (a keypad row, not joined): one button back to the two choices (QR or code). */}
        {m.keypadId && !/^C/.test(m.address || '') && (
          <Section title={JOIN_TEXTS.title} right="Not joined yet">
            <button type="button" style={{ ...btn(), flex: 'none', width: '100%' }} onClick={() => go(`tasks/member/${m.keypadId}`)}>
              {JOIN_TEXTS.title}</button>
          </Section>
        )}
        {holder && m.keypadId ? null : holder ? (
          <JoinBySms m={m} go={go}
            onScan={() => setScanning({ what: 'Join the union', holder, then: () => { markJoined(m.address); refetchMembers(); window.location.hash = '#/members'; } })} />
        ) : m.joined === false && !(m.keypadId && /^G/.test(m.address || '')) && (
          <JoinSteps
            onScan={() => setScanning({ what: 'Join the union', holder, then: () => { markJoined(m.address); refetchMembers(); window.location.hash = '#/members'; } })} />
        )}
        {/* 20 Nov: joined from her placeholder (sign later): until her account holds the title (seconds; at most the
            attester's 10-minute round), this row says so instead of the Join card or "Pending". */}
        {/^G[A-Z2-7]{55}$/.test(m.address || '') && !m.keypadId && joinedHere(m.address) && (
          <Row k="Status" v="Setting up the account" />
        )}
        {/* A title whose field record is still being built (15 Nov): the crop plan's waiting view (CP1), not a status row. */}
        {!m.record && !pendingJob && !m.note && (m.titleId || m.lands?.length) ? (<>
          <Row k="Status" v="Field record pending" />
          <Bouncing top={24} bottom={24} label="Waiting for the field record" />
          <p style={{ margin: 0, fontSize: 14, color: C.muted, textAlign: 'center' }}>This can take up to an hour.</p>
        </>) : !m.record && <Row k="Status" v={pendingJob ? 'Pending' : m.note || 'No land title yet'} />}
        {/* A member without a land title (13 Nov: e.g. hers was removed): a new one. A keypad member: the leader takes her
            points again; the leader's own row: the leader's own points; a smartphone member: L14, the leader scans her QR. */}
        {/* Fields sent, a border job open (13 Nov): G2 opens that task (L2), not a new title. */}
        {!m.titleId && !m.lands?.length && m.job && (
          <button type="button" style={{ ...btn(), flex: 'none', width: '100%', background: C.accent, color: C.ink, margin: '16px 0' }}
            onClick={() => go(`tasks/border/${m.job}`)}>Finish the land title job</button>
        )}
        {/* 6 Dec: also a joined smartphone member who never had a title (no border job yet): her account to the field points. */}
        {!m.titleId && !m.lands?.length && !m.job && (m.keypadId || m.formerTitle != null || (/^C/.test(m.address || '') && m.address !== s?.stellarAddress)) && (
          <button type="button" style={{ ...btn(), flex: 'none', width: '100%', background: C.accent, color: C.ink }}
            onClick={() => {
              if (m.keypadId) return go(`tasks/member/${m.keypadId}/points`);
              // 17 Nov: the leader's own row (her own title removed) no longer goes to her own registration (the new-member
              // screens, Anand on land 8): like any former member, Verify the record below.
              // 15 Nov: her Polygon address is known (her last border job): no QR scan, straight to her name and number.
              // 15 Nov: name and number from the leaders' contact book, else the ones known for her (the list's name may be
              // the land's). With the contact book's name and a number: no form, straight to the field points.
              if (m.formerPolygon && m.address) {
                const c = book.data?.names.get(m.address) || {};
                const name = c.name || m.name || '';
                const phone = c.phone || m.phone || '';
                formerMember({ ...m, name, phone });
                return go(c.name && phoneOk(phone) ? 'tasks/member/qr/points' : 'tasks/member/qr');
              }
              // 6 Dec: a joined member without a title: as the Add a member scan of her account (name, number, points).
              if (m.formerTitle == null && /^C/.test(m.address || '')) {
                scannedNewMember({ account: m.address, polygon: '', join: null });
                return go('tasks/member/qr');
              }
              return go('tasks/member');
            }}>Make a new land title</button>
        )}
        </>)}
      </div>
      {!locked && (<>
      {waiting && (
        // Her plan waits for a leader's approval (L12): here as in the task list, also for a self-mode member (5 Nov).
        <Section title="Crop plan" right="Waiting for approval">
          <button type="button" style={{ ...btn(), flex: 'none', width: '100%' }} onClick={() => go(`approvals/${waiting.id}`)}>Approve crop plan</button>
        </Section>
      )}
      {!waiting && m.recordHash && !m.shares.length && idChecked.isSuccess && !idChecked.data && (
        // The member's crop plan (26 Oct): made with the member without a session; the member's QR accepts it at the end.
        <Section title="Crop plan" right={helpUntil ? `QR scanned · until ${new Date(helpUntil * 1000).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}` : ''}>
          {planBtn}
          {helpError && <NoteBar>{helpError}</NoteBar>}
        </Section>
      )}
      {groundLand != null && (
        // 22 Dec: the summary; the whole section opens the screen (LandFacts): a chevron after the title, no Open button.
        <div role="button" tabIndex={0} aria-label="Open resources" onClick={() => setStep('land')} onKeyDown={(e) => e.key === 'Enter' && setStep('land')} style={{ cursor: 'pointer' }}>
          <Section title={<span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>Resources
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={C.text} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="m9 6 6 6-6 6" /></svg></span>}>
            {/* One row: "1.2 acres on 2 fields with sandy and gravelly soil" (the soil types each once, "soil" once). */}
            {hasLand && <Row k="Property" v={`${acres.toFixed(1)} acres${fields.length ? ` on ${fields.length} field${fields.length > 1 ? 's' : ''}` : ''}${soilTypes.length ? ` with ${soilTypes.map((t) => t.replace(/ soil$/, '').toLowerCase()).join(' and ')} soil` : ''}`} />}
            {/* A row only for what was added; when nothing was, one muted line says so. */}
            {landLines.water.length > 0 && <Row k="Water" v={`${landLines.water[0]}${landLines.water.length > 1 ? ` +${landLines.water.length - 1}` : ''}`} />}
            {landLines.trees && <Row k="Trees" v={landLines.trees} />}
            {!landLines.water.length && !landLines.trees && <span style={{ color: C.muted, fontSize: 14 }}>No water source or trees yet</span>}
          </Section>
        </div>
      )}
      {m.loans.length > 0 && (
        <Section title="Lending" right={`${inr(owed)} owed now`}>
          {loan?.due ? <Row k="Repay" v={`${inr(loan.left)} · ${month(loan.due * 1000)}`} tone={loan.overdue ? C.coral : undefined} />
            : loan?.dueFailed ? <Row k="Repay" v="Not loaded" /> : null}
          {outlook.ratio != null && <Row k="Expected sales" v={inr(outlook.sales)} tone={outlook.ratio < HARD_TO_REPAY ? C.coral : undefined} />}
        </Section>
      )}
      {m.loans.length > 0 && (
        <Section title="Repay">
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" style={btn(!!m.address)} disabled={!m.address} onClick={() => go(`cash/repay/${m.address}`)}>Photo count</button>
            <button type="button" style={btn(false)} disabled>Cash teller · soon</button>
            {/* 17 Dec: Mark as default as a square icon button (a cracked piggy bank), as Field record and the bin. */}
            <button type="button" aria-label="Mark as default" title="Mark as default" style={square(!!dueLoan && tx.ready)}
              disabled={!tx.ready} onClick={() => (dueLoan ? markDefault() : setDefaultNote((n) => n + 1))}>
              <BrokenPiggyIcon color={C.coral} />
            </button>
          </div>
          {!dueLoan && defaultNote > 0 && <NoteBar key={defaultNote}>Mark as default: only possible once the repay date has passed.</NoteBar>}
        </Section>
      )}
      {m.joined !== false && investedSection}
      {shares.isLoading && <Section title="Crop agreements"><SkeletonRows rows={2} /></Section>}
      {m.shares.length > 0 && (
        <Section title="Crop agreements">
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
            {[...m.shares].sort((a, b) => a.from - b.from).map((x) => {
              const st = stateOf(x, m.loans);
              return (
                <li key={x.token} style={{ display: 'flex', alignItems: 'center', gap: 10, background: C.raised, borderRadius: R.button,
                  padding: '10px 14px', minHeight: 56 }}>
                  <span aria-hidden="true" style={{ width: 10, height: 10, flexShrink: 0, borderRadius: R.round, background: x.colour || C.muted }} />
                  <span style={{ flexGrow: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                    <span style={{ fontWeight: 700 }}>{x.crop}</span>
                    <span style={{ color: C.muted }}>{collectLine(x)}{x.slot ? ` · ${SEASON[x.slot]} ${new Date(x.from * 1000).getFullYear()}` : ''}</span>
                  </span>
                  {st.more && (
                    <button type="button" onClick={() => go(`loan/${x.planId || m.plan?.id}_${x.token}`)} style={{ flexShrink: 0, height: 32, borderRadius: R.button, border: 0, padding: '0 12px',
                      background: C.raised, color: C.text, boxShadow: `inset 0 0 0 1px ${C.muted}`, fontFamily: FONT, fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>Add machine work</button>
                  )}
                  {st.take ? (
                    <button type="button" onClick={() => go(`loan/${x.planId || m.plan?.id}_${x.token}`)} style={{ flexShrink: 0, height: 32, borderRadius: R.button, border: 0, padding: '0 12px',
                      background: C.accent, color: C.ink, fontFamily: FONT, fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>Get the cash</button>
                  ) : (
                    <span style={{ flexShrink: 0, height: 24, borderRadius: R.round, padding: '0 8px', display: 'flex', alignItems: 'center', fontSize: 12,
                      fontWeight: 700, background: st.bg, color: st.fg }}>{st.label}</span>
                  )}
                </li>
              );
            })}
          </ul>
          {/* With crop agreements the plan is reached below them (26 Oct). */}
          {m.recordHash && planBtn}
          {helpError && <NoteBar>{helpError}</NoteBar>}
        </Section>
      )}
      <Account m={m} inv={inv} go={go} onSync={() => setSyncing(true)} onScan={setRecoverScan} />
      </>)}
      </div>
    </MapCard>
  );
}

/** Join the union (plan 054) for a member whose title sits on a placeholder: the leader types the member's number and
 *  the node sends the one SMS (link and code); the join screen (Add a member's progress) offers her QR or the code. A
 *  self-mode member needs no SMS: the leader scans the member's QR (kind 5: account and signed set_union). */
function JoinBySms({ m, go, onScan }) {
  const union = useUnionInfo();
  const send = useInviteLink();
  const [num, setNum] = useState(m.phone || '+91');
  const stepBtn = { ...btn(), flex: 'none', width: '100%', margin: '8px 0' };
  const sms = () => send.mutate({ name: m.name || m.label || 'Member', phone: phoneValue(num), placeholder: m.address,
    unionName: union.name, leaderName: union.rep }, { onSuccess: (k) => go(`tasks/member/${k.id}`) });
  return (
    <Section title={JOIN_TEXTS.title} right="Not joined yet" gap={20}>
      <label htmlFor="g2-join-phone" style={{ color: C.muted }}>{JOIN_TEXTS.number}</label>
      <PhoneField id="g2-join-phone" value={num} onChange={setNum} />
      <button type="button" style={{ ...btn(phoneOk(num) && !send.isPending), flex: 'none', width: '100%' }} disabled={!phoneOk(num) || send.isPending} onClick={sms}>
        {send.isPending ? 'Sending…' : JOIN_TEXTS.send}</button>
      {send.error && <NoteBar>{send.error.message}</NoteBar>}
      <button type="button" style={stepBtn} onClick={onScan}>Scan the QR</button>
    </Section>
  );
}

/** Not joined yet (moved by the operator, 7 Nov): her account holds her title but does not name the union. 27 Nov
 *  (route 1): she logs in with her number on a phone, its QR shows, the leader's scan sends her signed set_union. A
 *  keypad phone or another number comes after joining (Move, Recover). */
function JoinSteps({ onScan }) {
  return (
    <Section title={JOIN_TEXTS.title} right="Not joined yet" gap={20}>
      <span style={{ color: C.muted }}>{JOIN_TEXTS.movedNote}</span>
      <button type="button" style={{ ...btn(), flex: 'none', width: '100%' }} onClick={onScan}>{JOIN_TEXTS.scanQr}</button>
    </Section>
  );
}

/** How the member's account signs (27 Nov), from its signer on chain and the node's row: Privy (self mode), a key on
 *  the member's phone (assist mode: smartphone or keypad, the chain cannot tell them apart), or SMS only (a one-time
 *  key, the member reads out codes). */
function AccountKind({ address }) {
  const { data: cfg } = useStellarConfig();
  const list = useKeypadMembers();
  const k = (list.data || []).find((x) => x.account && x.account === address);
  const signer = useQuery({
    queryKey: ['stellar', 'signerKind', address], enabled: !!cfg && /^C/.test(address || ''), staleTime: 300_000,
    queryFn: async () => { const v = await readContract(cfg, address, 'signer', []).catch(() => null); return Array.isArray(v) ? v[0] : null; },
  });
  // A one-time key (SMS only) is Ed25519 too: the node's row says it, once no recovery is still waiting.
  const sms = k?.phone_type === 'sms' && k?.recovery?.state !== 'pending';
  const v = sms ? 'SMS only' : k?.lite && k?.recovery?.state !== 'pending' ? 'Keypad' : signer.data === 'Ed25519' ? 'Self mode'
    : signer.data === 'P256' ? 'Assist mode (key on the phone)' : null;
  return v ? <Row k="Account" v={v} /> : null;
}


/** Her keypad row and recovery state (2 Nov): `applies` when the node knows her or her account is a smart account. */
function useRecovery(address) {
  const list = useKeypadMembers();
  const k = (list.data || []).find((x) => x.account && x.account === address);
  const r = k?.recovery?.state;
  const l = k?.link || {};
  return { k, r, keypad: k?.phone_type === 'keypad', applies: !!list.data && (!!k || /^C/.test(address || '')),
    waiting: r !== 'needed' && r !== 'pending' && l.live && !l.used };
}

/** 11 Dec: the recovery's wait as a timer (h:mm:ss, on the phone's clock, nothing fetched); at 0 the node finishes it. */
function RecoveryTimer({ at }) {
  const [now, setNow] = useState(() => Date.now() / 1000);
  useEffect(() => { const t = setInterval(() => setNow(Date.now() / 1000), 1000); return () => clearInterval(t); }, []);
  const left = Math.max(0, Math.round(at - now));
  if (!left) return <span style={{ fontWeight: 700 }}>Finishing…</span>;
  const h = Math.floor(left / 3600); const m = Math.floor((left % 3600) / 60); const sec = left % 60;
  const pad = (x) => String(x).padStart(2, '0');
  return <span style={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{`Ready in ${h ? `${h}:${pad(m)}` : m}:${pad(sec)}`}</span>;
}

/** 11 Dec: G2 while her recovery waits: a ring in the primary colour that fills over the wait (open, rounded ends, as
 *  the bridge timer on nila.land /invest), the time left inside, and one sentence (hours and minutes). The ring's span
 *  is the union's wait (roles, read once); the end time comes from the node's recovery state. */
function RecoveryWait({ at }) {
  const { data: cfg } = useStellarConfig();
  const settings = useQuery({ queryKey: ['stellar', 'unionSettings', cfg?.union], enabled: !!cfg?.union, staleTime: 300_000,
    queryFn: async () => readContract(cfg, 'roles', 'union_settings', [sv.address(cfg.union)]) });
  const [now, setNow] = useState(() => Date.now() / 1000);
  useEffect(() => { const t = setInterval(() => setNow(Date.now() / 1000), 1000); return () => clearInterval(t); }, []);
  const left = Math.max(0, Math.round(at - now));
  const span = Math.max(Number(settings.data?.wait || 0), left, 1);
  // The path stops short of closing so its rounded ends stay apart.
  const f = Math.min(0.97, Math.max(0.03, 1 - left / span));
  const D = 220, W = 10, r = (D - W) / 2, c = 2 * Math.PI * r;
  const h = Math.floor(left / 3600); const m = Math.floor((left % 3600) / 60); const sec = left % 60;
  const pad = (x) => String(x).padStart(2, '0');
  const inWords = h ? `${h} h ${m} min` : `${Math.max(1, m)} min`;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, padding: '24px 0 8px' }}>
      <div style={{ position: 'relative', width: D, height: D }}>
        <svg width={D} height={D} viewBox={`0 0 ${D} ${D}`} style={{ position: 'absolute', inset: 0 }} aria-hidden="true">
          <circle cx={D / 2} cy={D / 2} r={r} fill="none" stroke={C.raised} strokeWidth={W} />
          <circle cx={D / 2} cy={D / 2} r={r} fill="none" stroke={C.accent} strokeWidth={W} strokeLinecap="round"
            strokeDasharray={c} strokeDashoffset={c * (1 - f)} transform={`rotate(-90 ${D / 2} ${D / 2})`} style={{ transition: 'stroke-dashoffset 1s linear' }} />
        </svg>
        <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <span style={{ fontSize: 32, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{`${h}:${pad(m)}:${pad(sec)}`}</span>
        </div>
      </div>
      <span style={{ fontSize: 14, color: C.muted, textAlign: 'center' }}>{left ? `You can use this account again in ${inWords}.` : 'Finishing the recovery…'}</span>
    </div>
  );
}

/** What needs attention on G2 itself (executive decision 4 Nov), under her name: a recovery waiting out the union's
 *  wait, an SMS link not opened yet, or a recovery the leader's app must finish (tap: the same call as before). */
function PhoneStatus({ address, onScan, onCancel }) {
  const qc = useQueryClient();
  const { k, r, waiting } = useRecovery(address);
  const rec = useRecoverPhone(k?.id);
  const { data: cfg } = useStellarConfig();
  const signer = useQuery({
    queryKey: ['stellar', 'signerKind', address], enabled: !!cfg && /^C/.test(address || ''), staleTime: 300_000,
    queryFn: async () => { const v = await readContract(cfg, address, 'signer', []).catch(() => null); return Array.isArray(v) ? v[0] : null; },
  });
  const hasPhoneKey = signer.data === 'P256';
  // Recover on this phone (plan 054 §5): this leader's app recovers only after scanning the new phone's QR.
  const scan = r === 'needed' && wantsRecoverScan(k.id) && !!k.signer;
  if (r === 'pending') return <Row k="Recovery" v={<RecoveryTimer at={k.recovery.at} />} />;
  // Plan 054: after Recover on this phone's SMS, the same two buttons as Join: the new phone's QR, or the code.
  if (k && wantsRecoverScan(k.id) && (waiting || r === 'needed')) return <RecoverChoice k={k} account={address} onScan={onScan} onCancel={onCancel} />;
  // 6 Dec: not when her account already has a phone key and no recovery is under way (the link was never needed).
  if (waiting && !(hasPhoneKey && !k?.recovery?.state)) return <Row k="Phone" v="SMS sent · waiting for the new phone" />;
  if (r !== 'needed') return null;
  return (
    <>
      <button type="button" disabled={rec.isPending} onClick={() => (scan ? onScan(k) : rec.mutate(undefined, { onSuccess: () => qc.invalidateQueries({ queryKey: ['oracle', 'keypad', 'members'] }) }))}
        style={{ ...rowStyle, cursor: rec.isPending ? 'default' : 'pointer' }}>
        <WarnIcon color={C.gold} />
        <span style={{ flexGrow: 1, fontWeight: 700 }}>{rec.isPending ? 'Recovering…' : 'Recover the member\'s account'}</span>
        <ChevronIcon color={C.text} />
      </button>
      {rec.error && <NoteBar>{rec.error.message}</NoteBar>}
    </>
  );
}

/** Recover on this phone, plan 054: "Scan QR code" (the new phone opened the link: RecoverScan), or "No phone with
 *  internet": the member reads out the SMS's code; this app makes a one-time key, the node registers its public key as
 *  the recovery's key (only for the right code), the existing recovery runs, and the private key is forgotten (it lives
 *  only in this call). The member is SMS only from then on. */
function RecoverChoice({ k, account, onScan, onCancel }) {
  const qc = useQueryClient();
  const api = useKeypadClient();
  const { data: cfg } = useStellarConfig();
  const rec = useRecoverPhone(k.id);
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState();
  const check = async () => {
    setBusy(true); setError(undefined);
    try {
      // Plan 057: the one-time key also signs the update of her smart account to the new code (the node sends it once
      // the recovery made that key the signer); then the key is forgotten. Nothing to sign while no new code is set.
      const once = Keypair.random();
      const oneSign = async (p) => once.sign(Buffer.from(p));
      const upgrade = await signedUpdate(cfg, k.account || account, oneSign, 'Ed25519');
      // Plan 058: and allows machine work by code (owner + the code Nila texts the member).
      const allow = await signedAllowSmsClaims(cfg, k.account || account, oneSign, 'Ed25519');
      await api.recoverKey(k.id, code, once.publicKey(), upgrade, false, allow);   // the private key is never kept
      await rec.mutateAsync();
      clearRecoverScan(k.id);
      qc.invalidateQueries({ queryKey: ['oracle', 'keypad', 'members'] });
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };
  return (
    <>
      <div style={{ fontWeight: 700 }}>{PHONE_KEY_TEXTS.recoverHere}</div>
      {!open ? (
        <>
          <CardButton onClick={() => onScan(k)}>{JOIN_TEXTS.scanQr}</CardButton>
          <CardButton onClick={() => setOpen(true)}>{JOIN_TEXTS.noInternet}</CardButton>
          {onCancel && <CardButton onClick={() => { clearRecoverScan(k.id); onCancel(); }}>{JOIN_TEXTS.cancel}</CardButton>}
        </>
      ) : (
        <>
          <label htmlFor="g2-recover-code" style={{ color: C.muted }}>{JOIN_TEXTS.code}</label>
          <CodeBoxes id="g2-recover-code" value={code} onChange={setCode} />
          <Primary disabled={busy || code.length !== 6} onClick={check}>{busy ? 'One moment…' : JOIN_TEXTS.check}</Primary>
          <CardButton onClick={busy ? undefined : () => { setOpen(false); setCode(''); setError(undefined); }}>{JOIN_TEXTS.cancel}</CardButton>
          <NoteBar>{error || JOIN_TEXTS.codeNote}</NoteBar>
        </>
      )}
      {/* 11 Dec: messages in the info bar above the bottom bar, not in the card. */}
      {error && !open && <NoteBar>{error}</NoteBar>}
    </>
  );
}

// The app's interactive row (A1's Row): surface-raised, radius-field 12, 18 px gold icon, bold title, chevron.
const rowStyle = { display: 'flex', alignItems: 'center', gap: 10, background: C.raised, borderRadius: R.button, padding: '12px 16px',
  minHeight: 48, width: '100%', border: 0, color: C.text, textAlign: 'left', fontSize: 14, lineHeight: 1.5, fontFamily: FONT, cursor: 'pointer' };

/** G2 ends with "Account" (Carst 4 Nov): one row of Recover and Move (secondary buttons sharing the row) and a square
 *  delete button, each opening the same confirm card as before, then her record. Recover is disabled while a recovery
 *  waits out the union's wait or the app must finish it (its status under her name says which). */
function Account({ m, inv, go, onSync, onScan }) {
  const [card, setCard] = useState();       // 'recover' | 'keypad' | 'remove' | 'delete' | 'record'
  const [, bump] = useState(0);             // Cancel of a recovery's QR/code step: draw again
  const rcv = useRecovery(m.address);
  const titleId = m.titleId || [...(m.lands || [])][0];
  const p = inv.data;
  // 17 Nov: a member with no Stellar account yet (just added, e.g. keypad link not opened) has no investment: her
  // read never starts, and waiting for it left Delete on "Reading the investment…" with only OK for good.
  const investment = !m.address ? 0 : p ? n(p.invested) + n(p.pending_shares) + n(p.claimable_shares) : null;
  // 15 Nov: what holds Delete for good (no longer Remove member): crop agreements still to repay, an investment.
  const why = m.loans.length ? 'The member has crop agreements still to repay.'
    : investment == null ? (inv.isError ? 'The investment could not be read.' : 'Reading the investment…')
      : investment > 0 ? 'The member has an investment: pay it out first.' : null;
  const recoverOk = rcv.r !== 'pending' && rcv.r !== 'needed';
  // Plan 054: an SMS-only member too (the code note: "To use the app later: Recover on this phone").
  // 27 Nov: every account of the union, a Privy one too: the new phone's key goes on the same account (off Privy).
  const here = recoverOk && /^C/.test(m.address || '') && (rcv.k ? (rcv.keypad || rcv.k.phone_type === 'sms') && !!rcv.k.account : true);
  // 27 Nov: Move (a new number) for every member of the union, a keypad phone too; Sync only for a keypad phone.
  const move = rcv.applies && /^C/.test(m.address || '');
  const lite = !!rcv.k?.lite && !!m.address && !!rcv.k?.device;   // her data as a QR for Nila lite (13 Nov, test of the offline refresh)
  // No land title but a keypad row (13 Nov: e.g. hers was removed): the bin deletes her for good.
  const gone = !titleId && (!!m.keypadId || m.formerTitle != null);   // 13 Nov: also a smartphone member whose title was burned
  if (!rcv.applies && !titleId && !m.recordHash && !gone) return null;
  const close = () => setCard();
  // 27 Nov: while a recovery waits for the new phone's QR or code, the Account section shows only that step.
  // 11 Dec: and while the recovery waits (its timer), no account buttons at all.
  const choosing = rcv.r === 'pending' || (!!rcv.k && wantsRecoverScan(rcv.k.id) && (rcv.waiting || rcv.r === 'needed'));
  return (
    <Section title="Account">
      {/* 27 Nov: a recovery under way (Recover on this phone's scan or code, its wait) in the Account group. */}
      {m.address && <PhoneStatus address={m.address} onScan={onScan} onCancel={() => bump((x) => x + 1)} />}
      {!choosing && (rcv.applies || titleId || gone || m.recordHash) && (
        <div style={{ display: 'flex', gap: 8 }}>
          {/* 26 Nov: one Recover button, in place: Recover on this phone (phone key, SMS only, a keypad row), else the old
              Recover to a new number (a Privy member's sign-up). */}
          {here ? <button type="button" style={btn(recoverOk)} disabled={!recoverOk} onClick={() => setCard('here')}>Recover</button>
            : rcv.applies && <button type="button" style={btn(recoverOk)} disabled={!recoverOk} onClick={() => setCard('recover')}>Recover</button>}
          {move && <button type="button" style={btn()} onClick={() => setCard('keypad')}>Move</button>}
          {/* "Sync" (13 Nov "Sync with phone"; 27 Nov "Sync", only for a keypad phone): what it does for her, not how. */}
          {lite && <button type="button" style={btn()} onClick={onSync}>Sync</button>}
          {/* Her record as a square button before the bin (13 Nov; was a "Record" row): the hash is for checking, not
              reading, so it opens in a card with Copy. Disabled without a record. */}
          <button type="button" aria-label="Field record" disabled={!m.recordHash} onClick={() => setCard('record')}
            style={{ ...square(!!m.recordHash), marginLeft: 'auto' }}>
            <FileIcon color={C.text} />
          </button>
          {(titleId || gone) && (
            <button type="button" aria-label={gone ? 'Delete member' : 'Remove member'} onClick={() => setCard(gone ? 'delete' : 'remove')}
              style={square()}>
              <TrashIcon color={C.coral} />
            </button>
          )}
        </div>
      )}

      {card === 'here' && <RecoverHere address={m.address} name={m.name || m.label} k={rcv.k} onClose={close} />}
      {card === 'record' && <RecordCard hash={m.recordHash} onClose={close} />}
      {card === 'recover' && <RecoverCard address={m.address} name={m.name || m.label} rcv={rcv} onClose={close} />}
      {card === 'keypad' && <RecoverHere move address={m.address} name={m.name || m.label} k={rcv.k} onClose={close} />}
      {card === 'remove' && <RemoveMember m={m} why={why} titleId={titleId} go={go} onClose={close} />}
      {card === 'delete' && <DeleteMember m={m} why={why} go={go} onClose={close} />}
    </Section>
  );
}

// Account's square icon buttons (13 Nov): the record and the bin share one size.
const square = (enabled = true) => ({ ...btn(enabled), flex: 'none', width: 44, display: 'flex', alignItems: 'center', justifyContent: 'center' });

/** The field record (13 Nov): the full hash, selectable and wrapping, with Copy; one tap shows "Copied" briefly. */
function RecordCard({ hash, onClose }) {
  const [done, setDone] = useState(false);
  const copy = () => { navigator.clipboard?.writeText(hash).then(() => { setDone(true); setTimeout(() => setDone(false), 1500); }).catch(() => {}); };
  return (
    <ConfirmCard title="Field record" cancel="Close" ok={done ? 'Copied' : 'Copy'} onCancel={onClose} onOk={copy}>
      <span style={{ fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontSize: 13, lineHeight: 1.5, color: C.text,
        wordBreak: 'break-all', userSelect: 'text', WebkitUserSelect: 'text' }}>{hash}</span>
    </ConfirmCard>
  );
}

/* Nila lite data QR, format v2 (13 Nov). Text `NILA:D2:` + base45 (RFC 9285 alphabet: the QR uses alphanumeric mode)
 * of bytes; `v` = unsigned LEB128 varint, fields in this order, no names:
 *   v version (2) · v made at, unix minutes · 6 bytes: last 6 characters of her account, ASCII · v owed ₹ · v invested ₹
 *   · v agreement count · per agreement: v crop family · v state (0 not open yet, 1 ready, 2 financed, 3 overdue,
 *     4 repaid, 5 lapsed) · v left to repay ₹ · v repay by, days since 2020-01-01 (0 none) · v machine vouchers left,
 *     centi tractor acres (0 none).
 * Crop family = the FoodToken crop code ÷ 1000, read from the token id (machinery's shareOfToken), so it matches the
 * crop_calendar contract by construction; the decoder is readLeaderQr in public/lite/lite.js (its LITE_CROPS names). */
const B45 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:';
const DAY0 = 1577836800;   // 2020-01-01 UTC
function varint(out, v) {
  let x = Math.max(0, Math.floor(Number(v) || 0));
  do { const b = x % 128; x = Math.floor(x / 128); out.push(x > 0 ? b + 128 : b); } while (x > 0);
}
function base45(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 2) {
    if (i + 1 < bytes.length) {
      const v = bytes[i] * 256 + bytes[i + 1];
      s += B45[v % 45] + B45[Math.floor(v / 45) % 45] + B45[Math.floor(v / 2025)];
    } else s += B45[bytes[i] % 45] + B45[Math.floor(bytes[i] / 45)];
  }
  return s;
}
/** { at (unix s), account, owed, invested, rows: [{ family, state, left, due (unix s), centi }] } → the QR text. */
export function liteDataText({ at, account, owed, invested, rows }) {
  const out = [];
  varint(out, 2); varint(out, Math.floor(at / 60));
  const tail = String(account || '').slice(-6).padStart(6, ' ');
  for (let i = 0; i < 6; i++) out.push(tail.charCodeAt(i) & 127);
  varint(out, owed); varint(out, invested); varint(out, rows.length);
  rows.forEach((r) => { varint(out, r.family); varint(out, r.state); varint(out, r.left);
    varint(out, r.due > DAY0 ? Math.floor((r.due - DAY0) / 86400) : 0); varint(out, r.centi); });
  return `NILA:D2:${base45(out)}`;
}

/** Her data for Nila lite as a QR (13 Nov, test): a keypad phone without internet scans it from the leader's screen
 *  (Nila lite → Update from your leader) and shows it "as of" now. Only a summary, small enough for a weak camera:
 *  what she owes, invested, and per crop agreement its state, what is left and when, machine work left. Format v2
 *  above; her phone takes only a QR with her account's tail. Read-only on her phone: it changes nothing on-chain. */
function LiteDataQr({ m, inv, onClose }) {
  const [img, setImg] = useState();
  const { data: cfg } = useStellarConfig();
  const invested = inv.data ? Math.round(n(inv.data.invested)) : 0;
  const owed = m.loans.reduce((a, l) => a + Math.max(0, Math.round(l.left || 0)), 0);
  // Machine vouchers left per drawn agreement (machinery.voucher, as useVouchers in her own app), read once here.
  const drawn = m.shares.filter((x) => x.drawn).map((x) => x.token);
  const vouchers = useQuery({ queryKey: ['stellar', 'g2Vouchers', cfg?.union, m.address, drawn.join(',')],
    enabled: !!cfg?.contracts?.machinery && drawn.length > 0, staleTime: 30_000,
    queryFn: async () => Object.fromEntries(await Promise.all(drawn.map(async (t) => {
      const v = await readContract(cfg, 'machinery', 'voucher', [sv.address(cfg.union), sv.bytes32(t)]).catch(() => null);
      return [t, v && !v.void && v.member === m.address ? Math.max(0, Number(v.units) - Number(v.used)) : 0];
    }))) });
  const rows = [...m.shares].sort((a, b) => a.from - b.from).map((x) => {
    const loan = m.loans.find((l) => l.token === x.token);
    const state = loan ? (loan.overdue ? 3 : 2) : x.drawn ? 4 : x.lapsed ? 5 : x.ready ? 1 : 0;
    return { family: shareOfToken(x.token).family, state, left: loan ? Math.max(0, Math.round(loan.left || 0)) : 0,
      due: loan?.due || 0, centi: vouchers.data?.[x.token] || 0 };
  });
  const text = useMemo(() => liteDataText({ at: Date.now() / 1000, account: m.address, owed, invested, rows }),
    [m.address, owed, invested, JSON.stringify(rows)]); // eslint-disable-line react-hooks/exhaustive-deps
  const ready = !vouchers.isLoading;
  useEffect(() => {
    if (!ready) return;
    QRCode.toDataURL(text, { margin: 2, errorCorrectionLevel: 'L', width: 400 }).then(setImg).catch(() => setImg(undefined));
  }, [text, ready]);
  // Laid out as DeskQr (13 Nov): the QR in the white circle in its card, the lines under it, Close at the bottom.
  return (
    <AssetScreen title="Sync with phone" onBack={onClose}>
      <Card label="Sync with phone">
        <QrCircle img={ready ? img : undefined} alt="Sync with phone: QR for Nila lite" />
        <p style={{ margin: 0, fontSize: 14, lineHeight: 1.5, textAlign: 'center' }}>On the member's phone: Nila lite → Update from your leader → scan this.</p>
        <p style={{ margin: 0, fontSize: 14, lineHeight: 1.5, textAlign: 'center', color: C.muted }}>Owed {inr(owed)} · invested {inr(invested)}</p>
        {ready && <p style={{ margin: 0, fontSize: 12, textAlign: 'center', color: C.muted }}>{text.length} characters</p>}
        <Secondary onClick={onClose}>Close</Secondary>
      </Card>
    </AssetScreen>
  );
}

/** A lost phone (2 Nov); one recovery path for every member (executive decision 4 Nov, LOAN_RULES "One
 *  recovery path"): "Recover on another number" sends the SMS link to the number the leader enters (a keypad member's
 *  stored one by default). Keypad: POST /keypad/members/{id}/link {phone}; smartphone: POST /keypad/recoveries from her
 *  account (her row is made then). The new phone opens it and registers its key (a smartphone after signing up with
 *  that number), and this leader's app then recovers the account by itself (KeypadAccounts; no second confirm; the
 *  node's SMS key co-signs); G2's status row does it too if another phone sent the link. The new phone works after the
 *  wait. A smartphone member whose code still reaches her just logs in (Privy restores her key). */
function RecoverCard({ address, name, rcv, onClose }) {
  const qc = useQueryClient();
  const union = useUnionInfo();
  const send = useInviteLink();
  const { k, keypad } = rcv;
  const [num, setNum] = useState(keypad ? k.phone || '+91' : '+91');
  const go = () => send.mutate(keypad ? { again: k.id, phone: phoneValue(num) }
    : { recoverTo: address, phone: phoneValue(num), name: k?.name || name, unionName: union.name, leaderName: union.rep },
  { onSuccess: (m) => { markRecover(m.id); onClose(); qc.invalidateQueries({ queryKey: ['oracle', 'keypad', 'members'] }); } });
  return (
    <ConfirmCard title="Recover on another number" ok={send.isPending ? 'Sending…' : 'Send SMS'} okDisabled={send.isPending || !phoneOk(num)}
      onCancel={onClose} onOk={go}
      warn={`Send a link by SMS to this number? Once the member opens it on the new phone${keypad ? '' : ' and signs up there with this number'}, the member's account is recovered to it after the union's wait.`}>
      <PhoneField id="g2-recover-phone" value={num} onChange={setNum} />
      {send.error && <NoteBar>{send.error.message}</NoteBar>}
    </ConfirmCard>
  );
}

/** Recover on this phone (plan 054 §5): the SMS link goes to the member's number on record (a keypad row's, or for a
 *  member with no row the login number the node keeps: POST /keypad/recoveries without a number); the new phone opens
 *  it, registers its key and shows its QR; G2's status row then asks for the scan (RecoverScan) before recovering. */
function RecoverHere({ address, name, k, onClose, move }) {
  const qc = useQueryClient();
  const union = useUnionInfo();
  const send = useInviteLink();
  // 27 Nov: a member with no row (e.g. a Privy account): the number field, from the contact book when it has the
  // number. A row keeps its own number. Move (27 Nov): the same flow to a new number, the field always shown.
  const book = useContactBook();
  const known = (move && k?.phone) || book.data?.names.get(address)?.phone || '';
  const [num, setNum] = useState();
  const value = num ?? (known || '+91');
  const field = move || !k;
  const go = () => send.mutate(k ? { again: k.id, ...(move ? { phone: phoneValue(value) } : {}) }
    : { recoverTo: address, phone: phoneValue(value), name, unionName: union.name, leaderName: union.rep },
  { onSuccess: (row) => { markRecoverScan(row.id); onClose(); qc.invalidateQueries({ queryKey: ['oracle', 'keypad', 'members'] }); } });
  return (
    <ConfirmCard title={move ? PHONE_KEY_TEXTS.moveTitle : PHONE_KEY_TEXTS.recoverHere} ok={send.isPending ? 'Sending…' : 'Send SMS'}
      okDisabled={send.isPending || (field && !phoneOk(value))}
      onCancel={onClose} onOk={go} warn={move ? PHONE_KEY_TEXTS.moveWarn : PHONE_KEY_TEXTS.recoverHereWarn}>
      {field && <PhoneField id="g2-recover-here-phone" value={value} onChange={setNum} />}
      {send.error && <NoteBar>{send.error.message}</NoteBar>}
    </ConfirmCard>
  );
}

/** The new phone's help QR, scanned: it must be signed by the key that phone registered through the link (k.signer);
 *  then the existing recovery (the leader signs, the node's SMS key co-signs recover_by_sms for that key). */
function RecoverScan({ k: asked, address, onDone }) {
  const qc = useQueryClient();
  // Plan 054: the scan may start before the list shows the key the new phone registered: read the row fresh.
  const list = useKeypadMembers();
  const k = (list.data || []).find((x) => x.id === asked.id) || asked;
  useEffect(() => { qc.invalidateQueries({ queryKey: ['oracle', 'keypad', 'members'] }); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const { data: cfg } = useStellarConfig();
  const rec = useRecoverPhone(k.id);
  const [error, setError] = useState();
  const [tries, setTries] = useState(0);
  const fail = (msg) => { setError(msg); setTries((x) => x + 1); };
  const read = async (t) => {
    let ok;
    try { ok = await qrSignedByKey(cfg, t, address, k.signer); } catch (e) { fail(e.message); return; }
    if (!ok) { fail(PHONE_KEY_TEXTS.recoverHereWrong); return; }
    rec.mutate(undefined, {
      onSuccess: () => { clearRecoverScan(k.id); qc.invalidateQueries({ queryKey: ['oracle', 'keypad', 'members'] }); onDone(); },
      onError: (e) => fail(e.message),
    });
  };
  if (rec.isPending) return <PendingScreen label="Recovering…" />;
  return (
    <DeskCard title={PHONE_KEY_TEXTS.recoverHereScan} onBack={onDone}>
      <CameraView key={tries} mode="qr" onText={read} />
      {error && <NoteBar>{error}</NoteBar>}
    </DeskCard>
  );
}

/** G2 Remove member (executive decision 28 Oct; the look of Settings → Reset account): the node burns the member's land
 *  title on Stellar, which ends the membership. Only with no crop agreement and no investment; nIN, USDC and vouchers stay
 *  in the member's wallet. The confirm says what it does, or why it cannot be done now (`why`). */
/** A member without a land title deleted for good (13 Nov): her row and links on the node; her account stays on-chain. */
function DeleteMember({ m, why, go, onClose }) {
  const s = useNilaSigner();
  const api = usePlanClient();
  const qc = useQueryClient();
  const del = useMutation({
    // A keypad member by her keypad row; a smartphone member (13 Nov) by her account in the node's former members.
    mutationFn: () => (m.keypadId ? keypadClient(s).remove(m.keypadId) : api.removeFormer(m.address)),
    // 18 Dec: off the list on the phone at once (the node's list follows at the next ask).
    onSuccess: () => { onClose(); qc.setQueriesData({ queryKey: ['stellar', 'unionMembers'] }, (l) => (Array.isArray(l) ? l.filter((x) => x.key !== m.key) : l)); go('members'); },
  });
  // 15 Nov: crop agreements still to repay or an investment hold this, not Remove member. A new land title lets her
  // settle them.
  if (why) {
    return <ConfirmCard title="Delete member" ok="OK" onCancel={onClose} onOk={onClose}
      warn={`${why} A member can be deleted only with no crop agreement to repay and no investment. Make the member a new land title to settle them.`} />;
  }
  return (
    <ConfirmCard title="Delete member" ok={del.isPending ? 'Deleting…' : 'Delete'} okStyle={{ background: C.coral }} okDisabled={del.isPending}
      onCancel={onClose} onOk={() => del.mutate()}
      warn={`Delete ${m.label} from the union's list for good? This cannot be undone. The number can be added again as a new member.`}>
      {del.error && <NoteBar>{del.error.message}</NoteBar>}
    </ConfirmCard>
  );
}

function RemoveMember({ m, why, titleId, go, onClose }) {
  const api = usePlanClient();
  const qc = useQueryClient();
  const rm = useMutation({
    mutationFn: () => api.removeMember(titleId),
    // 13 Nov: her titles too, so the leader's own crop plan and assets drop a removed own title at once.
    onSuccess: () => { onClose(); qc.invalidateQueries({ queryKey: ['stellar', 'unionMembers'] }); qc.invalidateQueries({ queryKey: ['polygon', 'titles'] }); qc.invalidateQueries({ queryKey: ['stellar', 'titles'] }); go('members'); },
  });
  // 15 Nov: allowed with crop agreements or an investment; the confirm says what stays open (`why`, while it reads).
  const reading = why === 'Reading the investment…';
  const after = why && !reading ? ` ${why} The crop agreements are still repaid; an investment stays locked until the member has a new land title.` : '';
  return (
    <ConfirmCard title="Remove member" ok={rm.isPending ? 'Removing…' : 'Remove'} okStyle={{ background: C.coral }} okDisabled={rm.isPending || reading}
      onCancel={onClose} onOk={() => rm.mutate()}
      warn={`Remove ${m.label} from the union? The land title ${titleId} is burned; this cannot be undone. The member stays in the members list and can get a new land title. nIN, USDC and vouchers stay in the member's wallet.${after}`}>
      {/* The node's refusal (a 409's detail, 4 Nov) on the card itself. */}
      {rm.error && <NoteBar>{rm.error.message}</NoteBar>}
    </ConfirmCard>
  );
}
