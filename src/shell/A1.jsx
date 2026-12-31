// A1 Assets / A1L (nila-design boards/MemberAssets-ley3; A1L = the same board with the leader flag).
// P1 shows what has a hook today: total balance (nIN), wallet chip, land title (Polygon, her titles stay
// there), nIN. Rows whose hooks come later (investment, vouchers, crop agreements, union fund, cash) are
// left out until those hooks exist (design rule 3), not drawn with made-up numbers. P6 adds Machinery (her
// vouchers, A8) and Your machine (owner, A13). P9 adds USDC for an LP (lp-open/2: her USDC row). P10 (A1L): for a
// leader, the cash and LP slides and the Union rows (treasury, cash). P11: a member with no land title registers
// first (src/register/Registration.jsx, from the Shell), so A1 always shows her title row.
import { readFailed } from '../stellar/failed';
import { useEffect, useMemo } from 'react';
import { useIsFetching, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNilaSigner } from '../wallet/signer';
import { useTitleCount } from '../register/titles';
import { useInvestment, useStellarConfig } from '../stellar/hooks';
import { readContract, sv } from '../stellar/soroban';
import { ShareRows, useMyLand, useMyShares } from '../loan/MyShares';
import { loadVoucherCode, ta, typeName, useMyMachine, useVouchers } from '../machine/hooks';
import { useLpStatus } from '../anchor/hooks';
import { useUsdcOnKey } from '../stellar/receive';
import { useFxRate } from './UsdcAsset';
import { UnionRows, useLeaderSlides } from '../leader/UnionCards';
import { useLpSlides } from '../anchor/LpOffers';
import { C, FONT, R, SHADOW } from './tokens';
import { CashTile, ChevronIcon, HistoryIcon, InvestedTile, LandIcon, LockIcon, MachineryTile, MyMachineTile, NinTile, QrIcon, RefreshIcon, TreasuryTile, UsdcTile } from './icons';
import RoundButton, { SettingsButton } from './RoundButton';
import { StickyTop } from './ListRow';
import MessageSlider, { Title, card, memberSlides, small } from './MessageSlider';
import { Sheet } from '../plan/ui';
import { useStage } from './stageCtx';
import { homeTop, useHomeMap } from './MapStage';
import { fieldsMap, useTitleFields } from '../plan/titleFields';
import AreaMap from '../plan/AreaMap';
import { MEMBER_TODO_ROWS, useLeaderTaskCount } from './taskCount';

// Where A1's card was left (map-central trial, 22 Oct): back from any asset screen it returns at the same scroll position
// and raised or lowered as it was. Kept for the session in memory only. A tap on the bottom bar starts it over (22 Oct).
const memory = { y: 0, low: false };
export const resetA1Scroll = () => { memory.y = 0; memory.low = false; window.scrollTo(0, 0); };

const inr = (n) => `₹${Math.floor(n).toLocaleString('en-IN')}`;
// The identity check as this phone last saw it (Shell sets it when it switches her to self mode).
const knownChecked = (me) => { try { return localStorage.getItem(`nila.mode.k1.${me}`) != null; } catch { return false; } };
const short = (a) => (a ? `${a.slice(0, 4)}…${a.slice(-4)}` : '…');

// The board's tile per asset row (MemberAssets-ley3); rows drawn by other modules (UnionRows) get theirs by label.
const TILE = { 'Open union treasury': <TreasuryTile />, 'Open cash': <CashTile /> };

function Row({ icon, title, sub, value, valueSub, onClick, label, warn }) {
  icon = TILE[label] || icon;
  return (
    <button type="button" aria-label={label} onClick={onClick} disabled={!!warn} style={{
      display: 'flex', alignItems: 'center', gap: 10, background: C.raised, borderRadius: 12,
      padding: '12px 16px', minHeight: 48, width: '100%', border: 0, color: C.text, textAlign: 'left',
      fontSize: 14, lineHeight: 1.5, fontFamily: FONT, cursor: onClick ? 'pointer' : 'default',
    }}>
      {icon}
      <span style={{ flexGrow: 1, display: 'flex', flexDirection: 'column' }}>
        <span style={{ fontWeight: 700 }}>{title}</span>
        {sub && <span style={{ color: C.muted }}>{sub}</span>}
        {warn && (
          <span style={{ display: 'flex', alignItems: 'center', gap: 6, color: C.gold }}>
            <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={C.gold} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
              <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" /><path d="M12 9v4" /><path d="M12 17h.01" />
            </svg>
            {warn}
          </span>
        )}
      </span>
      {warn ? null : value !== undefined
        ? <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
          <span style={{ fontWeight: 700 }}>{value}</span>
          {valueSub !== undefined && <span style={{ color: C.muted }}>{valueSub}</span>}
        </span>
        : <ChevronIcon color={C.text} />}
    </button>
  );
}

// Section labels in the Assets card (board: 14 px, bold, muted).
const label = { fontSize: 14, fontWeight: 700, lineHeight: 1.5, color: C.muted };

// The "All tasks" pill with its count (board: 196 px wide, the white badge inside on the right; hidden at 0).
export function TasksButton({ n, onClick }) {
  return (
    <button type="button" onClick={onClick} aria-label={n ? `All tasks, ${n} to do` : 'All tasks'} style={{
      position: 'relative', width: 196, height: 40, padding: '0 40px', borderRadius: R.round, background: C.raised, border: 0, boxSizing: 'border-box',
      color: C.text, fontWeight: 700, fontSize: 14, fontFamily: FONT, cursor: 'pointer', whiteSpace: 'nowrap',
    }}>
      All tasks
      {n > 0 && <span style={{ position: 'absolute', right: 8, top: 8, minWidth: 24, height: 24, padding: '0 6px', boxSizing: 'border-box', borderRadius: R.round,
        background: C.text, color: C.ink, fontSize: 14, lineHeight: '24px', textAlign: 'center' }}>{n}</span>}
    </button>
  );
}
export function LeaderTasksButton({ onClick }) { return <TasksButton n={useLeaderTaskCount()} onClick={onClick} />; }

const NinIcon = () => (
  <span aria-hidden="true" style={{
    width: 32, height: 32, flexShrink: 0, borderRadius: R.round, background: C.accent, color: C.ink,
    display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700,
  }}>₹</span>
);

export default function A1({ leader, onTasks, onSettings, onHistory, onWalletQr, onLand, onNin, onInvested, onShare, onMachinery, onMachine, onOffers, onUsdc, onTreasury, onSettle, onScanLp, onRegisterMachine }) {
  const s = useNilaSigner();
  const qc = useQueryClient();
  const ninHeld = s?.stellarAccount?.nin?.balance ?? 0;
  const titleCount = useTitleCount(s?.evmAddress, s?.stellarAddress);   // Polygon or Stellar (src/register/titles.js)
  const titles = titleCount.count;
  const inv = useInvestment(s?.stellarAddress);
  const invested = inv.data ? Number(inv.data.invested) / 1e7 : undefined;
  // The value of a withdrawal on its way (its shares at the fund's index), only while there is one.
  const { data: scfg } = useStellarConfig();
  const out = inv.data && (BigInt(inv.data.pending_shares ?? 0) > 0n || BigInt(inv.data.claimable_shares ?? 0) > 0n);
  const juniorIndex = useQuery({ queryKey: ['stellar', 'fund', scfg?.union], enabled: !!scfg && !!out,
    queryFn: () => readContract(scfg, 'fund_core', 'get_junior_market', [sv.address(scfg.union)]), select: (m) => BigInt(m?.index ?? 0) });
  const vouchers = useVouchers(s?.stellarAddress);
  // Her voucher code is kept on her phone (A8a, 23 Oct): open while unused and not expired.
  const vCode = loadVoucherCode();
  const vOpen = vCode && vCode.until > Date.now() / 1000 && (vouchers.data || []).some((v) => v.token === vCode.token && v.used === vCode.used) ? vCode : null;
  const machine = useMyMachine(s?.stellarAddress).data;
  const lpQ = useLpStatus();
  // USDC paid to her key from outside Nila, on its way into her account (30 Nov, stellar/receive).
  const arriving = useUsdcOnKey(!!lpQ.data?.idChecked).data?.usdc || 0;
  const lp = lpQ.data;
  // The QR button shows the address its QR shows: an ID-checked account's key (G, "Your account", WalletQr).
  const shownAddr = lp?.idChecked && s?.senderAddress && s.senderAddress !== s.stellarAddress ? s.senderAddress : s?.stellarAddress;
  // A member handles nIN (and USDC) only once the anchor has checked their identity (K1, executive decision 24 Oct); a
  // leader always. Without the check the nIN row and its value in the total stay hidden.
  const nin = leader || lp?.idChecked ? ninHeld : 0;
  // USDC in rupees at fx_pool's current rate (22 Oct; an expired rate leaves it out of the total). 31 Oct: members' too,
  // all of it: the wallet's (its locked part included) and a Collect position's USDC locked with the union.
  const rateQ = useFxRate();
  const rate = rateQ.data;
  const withUnion = lp?.position?.kind === 1 ? lp.position.usdc : 0;
  const usdcInr = (leader || lp?.idChecked) && rate ? ((lp?.usdc || 0) + withUnion) * rate : 0;
  // 9 Dec: the row's USDC is all of it, as its rupees (a Collect position's USDC with the union included), with a
  // padlock when part of it is locked, and the locked part named under the title.
  const usdcAll = (lp?.usdc || 0) + withUnion;
  const usdcValue = (withUnion > 0 || lp?.locked > 0)
    ? <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}><LockIcon size={14} color={C.muted} />{usdcAll.toFixed(2)}</span>
    : usdcAll.toFixed(2);
  const usdcSub = (fallback) => (arriving ? `${arriving.toFixed(2)} USDC arriving…` : !lp?.position ? fallback
    : lp.position.kind === 0 ? `Locked for the ${inr(lp.position.inr)} you brought`
      : `${lp.position.usdc.toFixed(2)} locked with the union for ${inr(lp.position.inr)}`);
  // One balance across the chains (SCF T2 rows 25–26, 19 Nov): a part that failed to load is never counted as 0.
  // The total is not shown then; the line under it names what is missing and the refresh button tries again.
  // Texts approved 19 Nov; nIN and USDC are named only where she can have them (identity check).
  const counted = leader || lp?.idChecked;
  const usdcHeld = (lp?.usdc || 0) + withUnion;
  const missing = [
    !!s?.stellarAddress && readFailed(inv) && !inv.data && 'your investment',
    (leader || lp?.idChecked) && s?.stellarAccountFailed && 'nIN',
    // nIN and USDC exist only after the identity check (assist-mode members never have them, 19 Nov): when that read
    // failed they are named only for a leader or a member this phone knows is checked (Shell's self-mode switch flag).
    !!s?.stellarAddress && readFailed(lpQ) && !lp && (leader || knownChecked(s.stellarAddress)) && 'nIN and USDC',
    counted && (lp?.usdcFailed || lp?.positionFailed) && 'USDC',
    counted && usdcHeld > 0 && !rate && (readFailed(rateQ) || rateQ.data === null) && 'the dollar rate',
  ].filter(Boolean);
  // Rows 25–26 (24 Nov): while a counted part is still loading the total is not shown either (a slow chain read gave a
  // partial number or ₹0): "…", as the land title row.
  // 8 Dec: no Stellar account yet (the wallet still connecting) is "…" too, never ₹0; a failed part is named, not "…".
  const loadingPart = !s?.stellarAddress
    || (inv.isLoading && !readFailed(inv))
    || (counted && !s?.stellarAccount && !s?.stellarAccountFailed)
    || (lpQ.isLoading && !readFailed(lpQ))
    || (counted && usdcHeld > 0 && rateQ.isLoading && !readFailed(rateQ));
  const sharesQ = useMyShares();
  const shares = sharesQ.data || [];
  const refresh = () => { qc.invalidateQueries({ queryKey: ['stellar'] }); qc.invalidateQueries({ queryKey: ['polygon'] }); qc.invalidateQueries({ queryKey: ['oracle', 'myShares'] }); };
  const fetching = useIsFetching({ queryKey: ['stellar'] }) > 0;
  // The open loans for the repay card (fund_core food_token loans, 7 decimals). A closed loan is skipped (24 Oct: a
  // repaid loan showed "₹1 left"); what is left is counted as the desk counts it: principal and interest still owed.
  const loans = shares.filter((x) => x.drawn && x.ft?.loan && !(Number(x.ft.loan.flags ?? 0) & 4)).map((x) => {
    const n = (v) => Number(v || 0) / 1e7;
    const l = x.ft.loan;
    return { id: x.token_id, label: x.crop, principal: n(l.principal), interest: n(l.interest_accrued),
      paid: n(l.principal_paid) + n(l.interest_paid), due: Number(l.maturity_ts || 0) ? Number(l.maturity_ts) + 21 * 86400 : null };
  });
  // One slider for member and leader (22 Oct): the leader's cash and LP cards first, then her own.
  const leaderSlides = useLeaderSlides({ on: !!leader, onSettle, onScanLp, onMachine: onRegisterMachine });
  const stage = useStage();
  // In the card the sections lose their own card look (they sit on the card).
  const card = stage ? { background: 'transparent', boxShadow: 'none', padding: 0, borderRadius: 0 } : {};
  // The LP offers come first in the slider (25 Oct): an LP may be on the way; then her machine, the union's cards, hers.
  // An LP's own cards (31 Oct): accept an offer on its card, then the same card shows the QR; first in the slider.
  // A leader may be an LP too (8 Nov): any accepted LP sees the offers it can answer (another leader scans its code).
  const mySlides = useLpSlides({ on: !!lp?.lp });
  const lpSlides = [...mySlides, ...leaderSlides.filter((el) => String(el.key).startsWith('lp-'))];
  const slides = [...lpSlides, ...leaderSlides.filter((el) => !lpSlides.includes(el)), ...memberSlides({ position: inv.data, positionKnown: !!s?.stellarAddress && (inv.isSuccess || inv.isError), loans, onRepayQr: (t) => onShare(`${t}/qr`),
    index: juniorIndex.data, onWithdrawal: onInvested, leader: !!leader })];

  // DEVIATION (executive decision 21 Oct, map-central trial): in the map-central shell A1 is a card over the map of her
  // land (drag line, rounded top), opening high with a strip of map; History, All tasks and Settings are the card's
  // sticky header under the drag line.
  const top = homeTop();
  useEffect(() => {
    if (!stage) return undefined;
    const back = memory.y;
    // Her rows come in as their data loads: the position is set again once the page is long enough.
    const put = () => { if (!memory.low && back > 0) window.scrollTo(0, back); };
    put(); const t1 = setTimeout(put, 300); const t2 = setTimeout(put, 900);
    const on = () => { memory.y = window.scrollY; };
    const arm = setTimeout(() => window.addEventListener('scroll', on, { passive: true }), 950);
    return () => { clearTimeout(t1); clearTimeout(t2); clearTimeout(arm); window.removeEventListener('scroll', on); };
  }, [stage]);
  const home = useHomeMap(onShare, window.innerHeight - top + 32);
  // The Assets tab shows her own land as on her land title (A5, 24 Oct), the leader's too (3 Dec, executive decision:
  // back from the union's Ready-to-use map, which moves to Cash): the title's fields from the NFT's metadata
  // (else the record's), no crop labels; a tap opens A5. Trees, water and other improvements are not on the map yet:
  // their hooks (useWaterSources, useImprovements) are not built (design gap).
  const land = useMyLand();
  const tf = useTitleFields(land.landId, land.onPolygon, land.stellarTitle, home.record);
  const titleShape = useMemo(() => fieldsMap(tf), [tf]);
  const titleMap = titleShape.record ? <AreaMap record={titleShape.record} labels={titleShape.labels} onSelect={(z) => z && onLand()}
    fitBottom={window.innerHeight - top + 32} /> : null;
  const buttons = (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
      <RoundButton label="History" onClick={onHistory}><HistoryIcon color={C.text} /></RoundButton>
      {leader ? <LeaderTasksButton onClick={onTasks} /> : <TasksButton n={MEMBER_TODO_ROWS} onClick={onTasks} />}
      <SettingsButton onClick={onSettings} />
    </div>
  );
  const content = (
    <>
      <section aria-label="Total balance" style={{ textAlign: 'center', margin: '12px 0 16px', padding: '18px 22px', background: C.ink, borderRadius: R.card, boxShadow: SHADOW, ...card, ...(stage ? { margin: '0 0 16px' } : {}) }}>
        <div style={{ color: C.muted, fontSize: 14, display: 'flex', justifyContent: 'center', gap: 8, alignItems: 'center' }}>
          Total balance
          {/* The board: a 44 px hit area around the 16 px icon; it turns while the balances load. */}
          <button type="button" aria-label="Refresh balance" onClick={refresh} aria-busy={fetching}
            style={{ width: 44, height: 44, margin: -14, background: 'none', border: 0, padding: 0, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <span style={{ display: 'flex', animation: fetching ? 'nila-spin 900ms linear infinite' : 'none' }}><RefreshIcon color={C.muted} /></span>
          </button>
          <style>{'@keyframes nila-spin{to{transform:rotate(360deg)}}'}</style>
        </div>
        <div style={{ fontSize: 32, fontWeight: 700, margin: '4px 0 12px' }} data-testid="total-balance">{missing.length ? '—' : loadingPart ? '…' : `${inr(nin + (invested || 0) + usdcInr)}/-`}</div>
        {(missing.length > 0 || sharesQ.isError) && <div role="status" data-testid="total-missing" style={{ color: C.gold, fontSize: 14, margin: '-4px 0 12px' }}>
          Not loaded: {[...missing, ...(sharesQ.isError && !sharesQ.data ? ['your crop agreements'] : [])].join(', ')}. Tap ↻ to try again.</div>}
        <button type="button" aria-label="Show wallet QR code" onClick={onWalletQr} style={{
          display: 'inline-flex', alignItems: 'center', gap: 8, height: 40, padding: '0 16px',
          borderRadius: R.button, background: C.raised, border: 0, color: C.text, fontWeight: 700,
          fontSize: 14, fontFamily: FONT, cursor: 'pointer',
        }}><QrIcon color={C.text} />{leader || lp?.idChecked ? short(shownAddr) : 'Scan address' /* 30 Dec: no address for a member not ID-checked */}</button>
      </section>

      <MessageSlider slides={slides} />

      <section aria-label="Assets" style={{ background: C.ink, borderRadius: R.card, boxShadow: SHADOW, padding: 22, display: 'flex', flexDirection: 'column', gap: 12, fontSize: 14, lineHeight: 1.5, ...card, ...(stage ? { marginTop: 16 } : {}) }}>
        <h2 style={{ textAlign: 'center', fontSize: 16, fontWeight: 700, lineHeight: 1.3, margin: 0, padding: '8px 0' }}>Assets</h2>
        {leader && <UnionRows Row={Row} Icon={NinIcon} onTreasury={onTreasury} onSettle={onSettle} />}
        {leader && <span style={label}>Yours</span>}
        <Row label="Open land title" icon={<LandIcon />} title="Land title" sub="Digital twin of your farm"
          value={titles ?? (titleCount.failed?.length ? 'Not loaded' : '…')} valueSub="—" onClick={onLand} />
        {/* A member sees nIN only when she holds some: a machine owner's income, collected in cash (24 Oct). */}
        {/* 13 Nov: nIN opens only after the identity check too, as USDC: a leader without it sees the row locked. */}
        {leader && !lp?.idChecked
          ? <Row label="nIN, identity check needed" icon={<NinTile />} title="nIN" warn="Identity check (KYC) needed" />
          : (leader || (lp?.idChecked && nin >= 1)) && <Row label="Open nIN" icon={<NinTile />} title="nIN" value={s?.stellarAccountFailed ? 'Not loaded' : Math.floor(nin)} valueSub={s?.stellarAccountFailed ? '—' : inr(nin)} onClick={onNin} />}
        {invested !== undefined && (
          <Row label="Open union investment" icon={<InvestedTile />} title="Union investment"
            sub={inv.data.locked > 0 ? `Locked ${inr(Number(inv.data.locked) / 1e7)} · what you owe` : leader ? 'Union investment' : 'In your union'}
            value={leader ? Math.floor(invested) : inr(invested)} valueSub={leader ? inr(invested) : ''} onClick={onInvested} />
        )}
        {/* One row per machine she owns (23 Oct), named by its type. */}
        {machine?.all.map((x) => (
          <Row key={x.id} label={`Open ${typeName(x.machine_type)}`} icon={<MyMachineTile />} title={typeName(x.machine_type)}
            sub={x.on_hold ? 'On hold' : 'Available'} onClick={() => onMachine(x.id)} />
        ))}
        {/* A9 (22 Oct): every leader sees the USDC row; it opens only once the anchor marked her identity checked
            (fx_pool.id_checked, K1 #leader from LS) and is locked with a warning until then. A member LP keeps her row
            to the cash offers. */}
        {leader ? (
          lp?.idChecked
            ? <Row label="Open USDC" icon={<UsdcTile />} title="USDC" sub={usdcSub('Digital US dollar')} value={usdcValue} valueSub={rate ? `≈ ${inr(usdcInr)}` : ""} onClick={onUsdc} />
            : <Row label="USDC, identity check needed" icon={<UsdcTile />} title="USDC" warn="Identity check (KYC) needed" />
        ) : lp?.idChecked && lp?.trustline && (
          // Only after the identity check (24 Oct rule; 3 Nov fix): a smart account always "has a trustline", so the row
          // showed for every member, assist mode included.
          // LP positions (31 Oct), the only change on her wallet: a Bring position's USDC is locked in her wallet; a
          // Collect position's USDC is hers, locked with the union.
          <Row label="Open USDC" icon={<UsdcTile />} title="USDC"
            sub={usdcSub('For cash offers as an LP')}
            value={usdcValue} valueSub={lp.locked ? `${lp.locked.toFixed(2)} locked` : ''} onClick={onUsdc} />
        )}
        {/* Vouchers under their own label (any voucher kind; machine work today): one row for her machine vouchers,
            all her crop agreements' work left together, in tractor acres (27 Oct); no crop named. */}
        {vouchers.data?.length > 0 && (
          <>
            <span style={label}>Vouchers</span>
            <Row label="Open machine vouchers" icon={<MachineryTile />} title="Machine vouchers"
              sub={vOpen ? `Open code · ${Math.max(0, Math.floor((vOpen.until - Date.now() / 1000) / 3600))} h left` : 'In tractor acres'}
              value={`${ta(vouchers.data.reduce((a, v) => a + v.left, 0))} ac`} valueSub="" onClick={onMachinery} />
          </>
        )}
        {/* Her crop agreements last, under their own label (23 Oct): her other assets, machines and USDC stay under 'Yours'. */}
        <ShareRows onOpen={onShare} />
      </section>
    </>
  );
  if (stage) {
    // Her map comes with the card; before her record is read the card stands on the map stage alone.
    return <Sheet map={titleMap || home.map || <span />} head={buttons} top={top} startLow={memory.low} onLowered={(v) => { memory.low = v; }}>{content}</Sheet>;
  }
  return (
    <div style={{ fontFamily: FONT, color: C.text, padding: '8px 8px 0' }}>
      <StickyTop>{buttons}</StickyTop>
      {content}
    </div>
  );
}
