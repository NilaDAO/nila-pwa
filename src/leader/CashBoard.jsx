// The leader's Cash tab (P10): C1 (board LeaderCash) with the C2 reconcile chip (LeaderCashOff), the Funds card
// and its Adjust panel (C3, LeaderCashAdjust), the Lending card, the Cash card with "Let an LP take it" (LP positions,
// 31 Oct) and
// the LP cards (C4, LeaderCashSettle #settle). Values: useUnionCash (contracts) and useUnionBook (the node's loan
// list + food_token, O15). Deposit = her own nIN into the treasury (C10); withdraw = to her wallet; both sponsored.
// DESIGN GAPs: "Member contributions" and the fund total have no formula in the design (see useUnionBook); no
// waiting cash-outs list (executive decision 20 Oct: the leader scans her code when she comes); LP names are
// short addresses; "Take a tour" is not built; the cash tasks the board leaves to L1 are listed below the cards.
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNilaSigner } from '../wallet/signer';
import { useStellarConfig } from '../stellar/hooks';
import { readContract, sv } from '../stellar/soroban';
import { TxScreens, useSorobanTx } from '../stellar/TxStatus';
import { useCropCatalogue, usePlanClient } from '../plan/hooks';
import { useBringRoom, useLpStatus, useUnionOffers } from '../anchor/hooks';
import { useFxRate } from '../shell/UsdcAsset';
import { useQuery } from '@tanstack/react-query';
import { usePost } from '../anchor/LeaderLp';
import { BRING, COLLECT } from '../anchor/sep';
import { C, FONT, R, SHADOW } from '../shell/tokens';
import { SkeletonRows } from '../shell/Skeleton';
import MapCard from '../shell/MapCard';
import { useLeaderMap } from './unionMap';
import { LegendChips, StyleSwitch, useMapLegend } from './MapLegend';
import RoundButton, { SettingsButton } from '../shell/RoundButton';
import { HistoryIcon } from '../shell/icons';
import { LeaderTasksButton } from '../shell/A1';
import Segmented from '../shell/Segmented';
import { SEARCH_WINDOWS, useUnionBook, useUnionCash } from './hooks';
import { useUnionMembers } from './unionMembers';
import { timeLeft } from '../shell/timeLeft';
import { InfoFooter } from '../plan/ActivePlan';
import { LANGS, useCropLang } from '../plan/cropNames';
import { useContactBook } from '../union/hooks';
import { ConfirmCard } from '../shell/SettingsParts';

const U = 10_000_000n;
const inr = (v) => `₹${Math.round(v).toLocaleString('en-IN')}`;
const short = (a) => (a ? `${a.slice(0, 4)}…${a.slice(-4)}` : '');
// The board's spacing (LeaderCash, LeaderCashAdjust): cards 24 radius with the card shadow, 22 padding, 16 between their
// blocks; rows 14/1.5 in groups 8 apart; 24 between cards.
const card = { background: C.ink, borderRadius: R.card, boxShadow: SHADOW, padding: 22, boxSizing: 'border-box', display: 'flex', flexDirection: 'column',
  gap: 16, fontFamily: FONT, color: C.text, fontSize: 14, lineHeight: 1.5 };
const rowS = { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, fontSize: 14, lineHeight: 1.5 };
const rows = { display: 'flex', flexDirection: 'column', gap: 8 };
const head = { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 };
const title = { fontSize: 16, fontWeight: 700, lineHeight: 1.3, margin: 0 };
const pill = { flexShrink: 0, height: 36, padding: '0 14px', borderRadius: R.button, background: C.raised, border: 0, color: C.text, fontSize: 14, fontWeight: 700, fontFamily: FONT, cursor: 'pointer' };
const primary = { width: '100%', height: 44, borderRadius: R.button, border: 0, background: C.accent, color: C.ink, fontSize: 14, fontWeight: 700, fontFamily: FONT, cursor: 'pointer' };
const divider = { height: 1, background: C.raised };

/** The N1–N3 screens over the whole tab, not inside a card. */
const Over = ({ children }) => <div style={{ position: 'fixed', inset: 0, zIndex: 50, overflowY: 'auto', background: C.ink }}>{children}</div>;

function Row({ k, v, accent, coral }) {
  return <div style={rowS}><span style={{ color: C.muted }}>{k}</span><span style={{ fontWeight: 700, textAlign: 'right', color: coral ? C.coral : accent ? C.accent : C.text }}>{v}</span></div>;
}

// free (11 Dec): a typed amount is kept as typed (not cut to max); the screen greys its button and says why.
function Stepper({ value, set, max, step = 100, label = 'Amount in rupees', unit = '₹', free = false }) {
  const b = { width: 44, height: 44, flexShrink: 0, borderRadius: R.button, border: 0, background: C.raised, color: C.text, fontFamily: FONT, fontSize: 18, fontWeight: 700, lineHeight: 1, cursor: 'pointer' };
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      <button type="button" aria-label="Less" style={b} onClick={() => set(Math.max(0, value - step))}>−</button>
      <label style={{ flex: 1, minWidth: 0, height: 44, borderRadius: R.button, background: C.raised, display: 'flex', alignItems: 'center', gap: 8, padding: '0 14px', boxSizing: 'border-box' }}>
        <input aria-label={label} inputMode="numeric" value={value.toLocaleString('en-IN')} onChange={(e) => { const v = Number(e.target.value.replace(/\D/g, '')) || 0; set(free ? v : Math.min(max, v)); }}
          style={{ flex: 1, minWidth: 0, width: '100%', border: 0, background: 'transparent', color: C.text, fontFamily: FONT, fontSize: 16, fontWeight: 700, padding: 0, outline: 'none' }} />
        <span style={{ fontSize: 14, color: C.muted }}>{unit}</span>
      </label>
      <button type="button" aria-label="More" style={b} onClick={() => set(Math.min(max, value + step))}>+</button>
      <button type="button" style={{ ...b, width: 'auto', padding: '0 14px', fontSize: 14 }} onClick={() => set(max)}>Max</button>
    </div>
  );
}

/** C2: one wider search per tap (24 h → week → month → 6 months) until the list and the chain agree. */
// The C1/C2 result as the board's chip: a raised rounded chip with the app's amber icons (as Notice, src/plan/ui.jsx):
// check-circle "Every rupee is accounted for", warning "₹X not accounted for", a spinner while the list loads or a
// search runs. A tap opens the two totals it compares (fund_core's book and the loan list) and Recheck: a refetch, or,
// when they differ, the next wider event search (C2: 24 h, a week, 6 months).
const AMBER = '#D4A634';
const chipS = { marginTop: 10, minHeight: 40, padding: '0 14px', borderRadius: R.button, background: C.raised, border: 0, display: 'flex',
  alignItems: 'center', justifyContent: 'center', gap: 8, fontFamily: FONT, fontSize: 14, fontWeight: 700, lineHeight: 1.5, color: C.text };
const ico = (stroke, children, spin) => (
  <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
    style={{ display: 'block', flexShrink: 0, ...(spin ? { animation: 'chk-spin 900ms linear infinite' } : {}) }}>{children}</svg>
);
const OK = ico(AMBER, <><circle cx="12" cy="12" r="10" /><path d="m9 12 2 2 4-4" /></>);
const OFF = ico(AMBER, <><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" /><path d="M12 9v4" /><path d="M12 17h.01" /></>);
const BUSY = ico(C.muted, <path d="M21 12a9 9 0 1 1-6.2-8.6" />, true);

function Chip({ book, api, onFound }) {
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState();
  const [gapInStore, setGapInStore] = useState(false);
  const spin = <style>{'@keyframes chk-spin{to{transform:rotate(360deg)}}'}</style>;
  // The share list is a part of C1 that loads after the screen: the chip spins, never S1 inside the card (22 Oct).
  if (!book) return <div role="status" style={chipS}>{spin}{BUSY}<span style={{ color: C.muted }}>Checking the agreement list…</span></div>;
  const [win, label] = SEARCH_WINDOWS[Math.min(step, SEARCH_WINDOWS.length - 1)];
  const off = book.gap > 0;
  const done = off && (step >= SEARCH_WINDOWS.length || gapInStore);
  const recheck = async () => {
    setBusy(true);
    try {
      if (!off) { await onFound(); setNote('Checked again'); }
      else {
        const before = book.loans.length;
        const r = await api.unionSearch(win);
        if (r.store_gap) setGapInStore(true);
        const after = (await onFound()).data?.loans.length ?? before;
        const n = Math.max(0, after - before);
        setNote(`Searched ${label} · ${n ? `${n} agreement${n > 1 ? 's' : ''} added` : 'nothing new'}`);
        setStep((x) => x + 1);
      }
    } catch (e) { setNote(e.message); }
    setBusy(false);
  };
  if (busy) return <div role="status" style={chipS}>{spin}{BUSY}<span style={{ color: C.muted }}>{off ? `Searching ${label}…` : 'Checking…'}</span></div>;
  const diff = Math.round(book.chain - book.listed);
  return (
    <>
      <button type="button" aria-expanded={open} onClick={() => setOpen((x) => !x)} style={{ ...chipS, cursor: 'pointer' }}>
        {off ? OFF : OK}{off ? `${inr(book.gap)} not accounted for` : 'Every rupee is accounted for'}
      </button>
      {open && (
        <div style={{ alignSelf: 'stretch', display: 'flex', flexDirection: 'column', gap: 8, marginTop: 12, textAlign: 'left' }}>
          <div style={rows}>
            <Row k="On-chain book" v={inr(book.chain)} />
            <Row k="Loan list" v={inr(book.listed)} />
            {/* 25 Nov: the loan list's two parts; vouchers are lent from junior money too. */}
            <Row k="· Cash" v={inr(book.loans.reduce((t, l) => t + l.outstanding, 0))} />
            <Row k="· Vouchers" v={inr(book.loans.reduce((t, l) => t + (l.voucherOut || 0), 0))} />
            {diff !== 0 && <Row k="Difference" v={inr(Math.abs(diff))} />}
          </div>
          {note && <span style={{ color: C.muted, fontSize: 13 }}>{note}.</span>}
          {done ? <span style={{ color: C.muted, fontSize: 13 }}>Ask Nila support.</span>
            : <button type="button" style={{ ...pill, width: '100%', height: 44 }} onClick={recheck}>{off ? `Recheck · search ${SEARCH_WINDOWS[Math.min(step, SEARCH_WINDOWS.length - 1)][1]}` : 'Recheck'}</button>}
        </div>
      )}
    </>
  );
}

/** C3: Deposit her own nIN into the treasury or Withdraw to her wallet (C10). Deposit also takes her USDC (7 Nov):
 *  fx_pool.deposit_usdc_treasury keeps the USDC as the treasury's backing and books USDC × today's fix in nIN, at most
 *  max_scan (₹10,000) a call. Counted cash never goes in. */
const arrow = (d) => <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>;

function Adjust({ cash, dir, onClose }) {
  const s = useNilaSigner();
  const { data: cfg } = useStellarConfig();
  const tx = useSorobanTx();
  const [rainy, setRainy] = useState(false);
  const [amount, setAmount] = useState(0);
  const [coin, setCoin] = useState('nin');   // deposit: 'nin' or 'usdc' (7 Nov)
  const lp = useLpStatus().data;
  const rate = useFxRate().data;
  const maxScan = useQuery({ queryKey: ['stellar', 'maxScan'], enabled: !!cfg && dir === 'deposit',
    queryFn: () => readContract(cfg, 'fx_pool', 'max_scan', []) });
  const mine = Math.floor(s?.stellarAccount?.nin?.balance ?? 0);
  const myUsdc = Math.floor(lp?.free ?? 0);
  const usdc = dir === 'deposit' && coin === 'usdc';
  const usdcCap = maxScan.data != null && rate ? Math.floor(Number(BigInt(maxScan.data) / U) / rate) : 0;
  const fromRainy = dir === 'withdraw' && rainy;
  const max = usdc ? Math.min(myUsdc, usdcCap) : dir === 'deposit' ? mine : fromRainy ? Math.floor(cash.rainy) : Math.floor(cash.free);
  // 11 Dec: the amount as typed; above what may move the button greys and the info bar says why.
  const a = amount;
  const over = a > max;
  const inrOf = (x) => (usdc ? Math.floor(x * (rate || 0)) : x);
  // 8 Dec: an amount held at 0 says why, in the info panel above the bottom bar (the stepper alone looked unresponsive).
  const [noteShut, setNoteShut] = useState(null);
  const overNote = !over || max <= 0 ? null
    : usdc ? (myUsdc < usdcCap ? `You hold ${myUsdc} USDC.` : `At most ${usdcCap} USDC a deposit.`)
    : dir === 'deposit' ? `You hold ${mine.toLocaleString('en-IN')} nIN. Counted cash never goes into the treasury.`
    : fromRainy ? `The rainy day fund holds ${inr(cash.rainy)}.`
    : `At most ${inr(max)}: the treasury is ${inr(cash.treasury)} and ${inr(cash.atHand)} of it is cash at the office.`;
  const zeroNote = overNote || (max > 0 ? null
    : usdc ? (myUsdc <= 0 ? 'You hold no USDC to deposit.' : null)
    : dir === 'deposit' ? (s?.stellarAccount?.nin?.balanceFailed ? null : 'You hold no nIN to deposit. Counted cash never goes into the treasury.')
    : fromRainy ? 'The rainy day fund is empty.'
    : cash.treasury <= 0 ? 'The union treasury is empty.'
    : `Nothing to withdraw: the cash at the office (${inr(cash.atHand)}) is more than the union treasury (${inr(cash.treasury)}).`);
  if (tx.status !== 'idle') return <Over><TxScreens tx={tx} onClose={() => { tx.reset(); onClose(); }} onRetry={() => tx.retry()} /></Over>;
  const goUsdc = () => tx.run({
    label: `Deposit ${a} USDC`,
    rows: [['Amount', `${a} USDC`], ['Into the treasury about', inr(inrOf(a))], ['Union treasury after about', inr(cash.treasury + inrOf(a))]],
    contractName: 'fx_pool', fn: 'deposit_usdc_treasury',
    args: [sv.address(s.stellarAddress), sv.address(cfg.union), sv.i128(BigInt(a) * U)],
    invalidate: [['stellar', 'unionCash'], ['stellar', 'account'], ['stellar', 'lp']],
  });
  const go = () => usdc ? goUsdc() : tx.run({
    label: dir === 'deposit' ? `Deposit ${inr(a)}` : `Withdraw ${inr(a)}`,
    rows: [['Amount', inr(a)], fromRainy ? ['Rainy day fund after', inr(cash.rainy - a)] : ['Union treasury after', inr(cash.treasury + (dir === 'deposit' ? a : -a))]],
    contractName: 'fund_core', fn: dir === 'deposit' ? 'leader_deposit_treasury' : 'withdraw_union_treasury',
    args: dir === 'deposit'
      ? [sv.address(s.stellarAddress), sv.address(cfg.union), sv.i128(BigInt(a) * U)]
      : [sv.address(s.stellarAddress), sv.address(cfg.union), sv.i128(BigInt(a) * U), sv.bool(fromRainy)],
    invalidate: [['stellar', 'unionCash'], ['stellar', 'account']],
  });
  return (
    <>
      <div style={divider} />
      <span style={{ color: C.muted }}>{dir === 'deposit' ? 'Deposit into the fund' : 'Withdraw from the fund'}</span>
      {dir === 'deposit' && (
        <Segmented label="Deposit nIN or USDC" value={coin} onChange={(v) => { setCoin(v); setAmount(0); }}
          options={[['nin', 'nIN'], ['usdc', 'USDC']]} />
      )}
      {usdc && !rate && <span style={{ color: C.coral }}>No price today: a USDC deposit waits for the day's rate.</span>}
      {usdc && rate && <span style={{ color: C.muted }}>₹{rate.toFixed(2)} per USDC · at most {usdcCap} USDC a deposit</span>}
      {dir === 'withdraw' && (
        <label style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <input type="checkbox" checked={rainy} onChange={(e) => setRainy(e.target.checked)} aria-label="From the rainy day fund" />
          From the rainy day fund ({inr(cash.rainy)})
        </label>
      )}
      {usdc ? <Stepper value={a} set={setAmount} max={max} step={10} label="Amount in USDC" unit="USDC" free /> : <Stepper value={a} set={setAmount} max={max} free />}
      <div style={rows}>
        {usdc ? (
          <>
            <Row k="Union treasury after about" v={inr(cash.treasury + inrOf(a))} />
            <Row k="Your USDC after" v={`${(myUsdc - a).toLocaleString('en-IN')} USDC`} />
          </>
        ) : fromRainy ? <Row k="Rainy day fund after" v={inr(cash.rainy - a)} /> : <Row k="Union treasury after" v={inr(cash.treasury + (dir === 'deposit' ? a : -a))} />}
        {!usdc && <Row k="Your nIN after" v={s?.stellarAccount?.nin?.balanceFailed ? 'Not loaded' : `${(mine + (dir === 'deposit' ? -a : a)).toLocaleString('en-IN')} nIN`} />}
      </div>
      <button type="button" disabled={!a || over || !tx.ready || (usdc && !rate)} style={{ ...primary, opacity: !a || over || !tx.ready || (usdc && !rate) ? 0.5 : 1 }} onClick={go}>
        {usdc ? `Deposit ${a} USDC` : dir === 'deposit' ? `Deposit ${inr(a)}` : `Withdraw ${inr(a)}`}</button>
      {zeroNote && noteShut !== zeroNote && <InfoFooter tone="warn" text={zeroNote} onClose={() => setNoteShut(zeroNote)} />}
    </>
  );
}

// A part of the Cash card (11 Dec): a divider with its name.
// 11 Dec: a full-width line above it, the name under it.
const SubHead = ({ children }) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 14, color: C.muted, fontSize: 14, fontWeight: 700 }}>
    <span style={divider} />
    <span style={{ whiteSpace: 'nowrap' }}>{children}</span>
  </div>
);

// 11 Dec: Bring and Collect one width, so the dates of both tables line up.
const tableBtn = { width: 84, height: 36, padding: 0, borderRadius: R.round, border: 0, background: C.raised, color: C.text, fontFamily: FONT,
  fontSize: 14, fontWeight: 700, cursor: 'pointer', flexShrink: 0 };

const ahead = (x) => Math.max(Number(x.open || 0), x.sow ? Date.parse(`${String(x.sow).slice(0, 10)}T00:00:00Z`) / 1000 : 0);

// The day a period ends (11 Dec): today, tomorrow or the end of this week (Sunday), at local midnight after it.
const PERIODS = [['today', 'today'], ['tomorrow', 'tomorrow'], ['week', 'end of week']];
function periodEnd(k) {
  const d = new Date(); d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + (k === 'today' ? 1 : k === 'tomorrow' ? 2 : 8 - (d.getDay() || 7)));
  return d.getTime() / 1000;
}
const dayOf = (t) => new Date((t - 1) * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

/** Cash needed by today, tomorrow or the end of the week (11 Dec, executive decision; a tap steps them): the cash part
 *  of every crop agreement not taken up whose draw window opens by then (ready ones included). Brings needed: what is
 *  short of the cash at the office, less what LPs are asked already, at most what the union's USDC can pay LPs; its
 *  Bring asks LPs after a confirm, as a cash count's Collect. */
function CashNeeded({ cash, members, bring }) {
  const [period, setPeriod] = useState('week');
  const offers = useUnionOffers().data || [];
  const room = useBringRoom().data || 0;
  const { tx, post } = usePost();
  const [ask, setAsk] = useState(false);
  const here = useRef(null);
  useEffect(() => { if (bring != null) setTimeout(() => here.current?.scrollIntoView({ block: 'center' }), 450); }, [bring]);
  const now = Date.now() / 1000;
  const end = periodEnd(period);
  const need = (members || []).reduce((t, m) => t + (m.shareList || []).filter((x) => ['ready', 'early'].includes(x.state) && x.cash > 0
    && !(x.final && x.final < now) && ahead(x) < end).reduce((u, x) => u + x.cash, 0), 0);
  const asked = offers.filter((o) => o.kind === BRING && o.state <= 1).reduce((t, o) => t + o.inr, 0);
  const short = Math.max(0, Math.ceil(need - cash.atHand));
  const a = Math.max(0, Math.min(short - asked, Math.floor(room) - asked));
  const name = PERIODS.find(([k]) => k === period)[1];
  if (tx.status !== 'idle') return createPortal(<TxScreens tx={tx} onClose={() => tx.reset()} onRetry={() => tx.retry()} />, document.body);
  return (
    <>
      <div style={rows}>
        <div style={rowS}>
          <button type="button" onClick={() => setPeriod((p) => PERIODS[(PERIODS.findIndex(([k]) => k === p) + 1) % PERIODS.length][0])}
            aria-label={`Cash needed by ${name}; tap for another day`}
            style={{ border: 0, background: 'none', padding: 0, color: C.muted, fontFamily: FONT, fontSize: 'inherit', cursor: 'pointer', textAlign: 'left' }}>
            Cash needed by <span style={{ color: C.text, fontWeight: 700, textDecoration: 'underline' }}>{name}</span>
          </button>
          <span style={{ fontWeight: 700 }}>{members ? inr(need) : '…'}</span>
        </div>
      </div>
      {short > 0 && (
        <>
          <SubHead>Brings needed</SubHead>
          <div ref={here} style={{ display: 'flex', alignItems: 'center', gap: 12, minHeight: 40 }}>
            <span style={{ fontWeight: 700, flex: 1 }}>{a > 0 ? inr(a) : asked > 0 ? `${inr(asked)} asked` : '₹0'}</span>
            <span style={{ color: C.muted }}>{dayOf(end)}</span>
            {a > 0 && (
              <button type="button" disabled={!tx.ready} onClick={() => setAsk(true)} style={tableBtn}>Bring</button>
            )}
          </div>
        </>
      )}
      {ask && (
        <ConfirmCard title={`Ask an LP to bring ${inr(a)}?`} ok="Ask an LP" onCancel={() => setAsk(false)} onOk={() => { setAsk(false); post(BRING, a); }}>
          <span style={{ color: C.muted }}>An LP brings the cash to the office and is paid in USDC.</span>
        </ConfirmCard>
      )}
    </>
  );
}

// Ready to pick up row backgrounds (11 Dec): covered by the cash at the office / by the brings asked / not covered.
// Nila tokens (nila-design tokens.json): accent, gold, coral, as a tint.
const TONE = { ok: `${C.accent}59`, soon: `${C.gold}66`, short: `${C.coral}66` };

// When each member was last messaged from this phone (11 Dec): key → { at, how }, kept on the phone only.
const SENT_KEY = 'nila.readyNotice.sent';
const readSent = () => { try { return JSON.parse(localStorage.getItem(SENT_KEY)) || {}; } catch { return {}; } };

/** Ready to pick up (11 Dec): every crop agreement whose draw window is open and not taken up, one row per member
 *  (her agreements added up), a dot per agreement in its crop's colour; a tap opens the member (G2). The Send SMS chip
 *  gives each row a circle to tick and a Send at the top right: the node texts a member whose number it holds, else
 *  sends a notification to her phone if she has them on (it cannot see whether it shows); a member it can reach
 *  neither way has a grey circle. */
function ReadyList({ members, api, cash }) {
  const book = useContactBook().data;
  const [order, setOrder] = useState('');   // '': as the members list; 'most': small amounts first; 'first': earliest window first
  const offers = useUnionOffers().data || [];
  const asked = offers.filter((o) => o.kind === BRING && o.state <= 1).reduce((t, o) => t + o.inr, 0);
  const catalogue = useCropCatalogue().data?.crops;
  const [picking, setPicking] = useState(false);
  const [picked, setPicked] = useState({});
  const [reach, setReach] = useState(null);   // key → { how: 'sms' | 'push' | '', text }
  const [confirm, setConfirm] = useState(false);
  // The pick-up day and time (11 Dec, executive decision): set on the confirm, tomorrow 10:00 to start.
  const [when, setWhen] = useState(() => { const d = new Date(Date.now() + 86400e3); d.setHours(10, 0, 0, 0);
    return new Date(d.getTime() - d.getTimezoneOffset() * 60e3).toISOString().slice(0, 16); });
  // The message's language (11 Dec): the phone's second language (Settings → Crop names) to start, or English.
  const [cropLang] = useCropLang();
  const second = LANGS.find(([k]) => k === cropLang && k !== 'off');
  const [lang, setLang] = useState(second ? second[0] : 'en');
  const whenText = lang === 'ta' && when ? new Date(when).toLocaleString('en-GB', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : when ? new Date(when).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';
  const [sentAt, setSentAt] = useState(readSent);
  const [sending, setSending] = useState(false);
  const [note, setNote] = useState('');
  const now = Date.now() / 1000;
  const colourOf = (x) => x.colour || catalogue?.find((c) => c.key === x.crop || c.name?.toLowerCase() === String(x.name || x.crop).toLowerCase())?.colour || C.accent;
  const list = (members || []).map((m) => ({ m, xs: (m.shareList || []).filter((x) => x.state === 'ready' && x.cash > 0 && !(x.final && x.final < now)) }))
    .filter((r) => r.xs.length)
    .map((r) => ({ ...r, total: r.xs.reduce((t, x) => t + x.cash, 0), first: Math.min(...r.xs.map(ahead)),
      last: Math.min(...r.xs.map((x) => Number(x.final) || Infinity)) }))
    .sort((p, q) => (order === 'most' ? p.total - q.total : order === 'first' ? p.first - q.first : 0));
  // 11 Dec (executive decision): added up from the top, green while the cash at the office covers it, orange while
  // the brings asked from LPs cover the rest, red beyond.
  let run = 0;
  for (const r of list) { run += r.total; r.tone = run <= cash.atHand ? 'ok' : run <= cash.atHand + asked ? 'soon' : 'short'; }
  // 11 Dec (executive decision): the number in the leader's contact book goes with the request, so a member the node
  // has no number for still gets an SMS; the node uses it for this message only and stores nothing.
  const item = (r) => ({ phone: (r.m.address && book?.names.get(r.m.address)?.phone) || '', account: r.m.address || '', title_id: r.m.titleId != null ? Number(r.m.titleId) : null, amount: Math.floor(r.total),
    by: Number.isFinite(r.last) ? new Date(r.last * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '' });
  const keyOf = (it) => `${it.account}|${it.title_id}`;
  const openPick = async () => {
    setPicking(true); setNote(''); setPicked({});
    try {
      const r = await api.readyNotice(list.map(item));
      setReach(Object.fromEntries(r.items.map((x) => [keyOf(x), x])));
      if (!r.items.some((x) => x.how)) setNote('None of these members can get an SMS or an app notification.');
    } catch { setReach({}); setNote('Could not check who can get a message. Try again.'); }
  };
  const send = async () => {
    const items = list.filter((r) => picked[r.m.key]).map(item);
    setSending(true); setNote('');
    try {
      const r = await api.readyNotice(items, true, whenText, lang);
      const byKey = Object.fromEntries(list.map((x) => [keyOf(item(x)), x.m.key]));
      const next = { ...readSent() };
      for (const x of r.items) if (x.sent && byKey[keyOf(x)]) next[byKey[keyOf(x)]] = { at: Date.now(), how: x.how };
      try { localStorage.setItem(SENT_KEY, JSON.stringify(next)); } catch { /* shown this time only */ }
      setSentAt(next);
      const sms = r.items.filter((x) => x.sent && x.how === 'sms').length;
      const push = r.items.filter((x) => x.sent && x.how === 'push').length;
      const failed = r.items.length - sms - push;
      setNote([sms && `${sms} SMS sent`, push && `${push} notification${push > 1 ? 's' : ''} sent`, failed && `${failed} not sent`].filter(Boolean).join(', ') + '.');
      setPicking(false); setPicked({});
    } catch { setNote('Not sent. Try again.'); }
    setSending(false);
  };
  if (!list.length) return null;
  // The dots, last column (11 Dec): a grid two wide, so four dots show as two over two; one width for every row.
  const dotsW = Math.min(2, Math.max(...list.map((r) => r.xs.length))) * 14 - 4;
  const count = Object.values(picked).filter(Boolean).length;
  const chip = (on) => ({ height: 32, padding: '0 14px', borderRadius: R.round, border: 0, background: on ? C.accent : C.raised, color: on ? C.ink : C.text,
    fontFamily: FONT, fontSize: 14, fontWeight: 700, cursor: 'pointer' });
  return (
    <>
      <span style={divider} />
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 32, marginTop: -2 }}>
        <span style={{ flex: 1, color: C.muted, fontSize: 14, fontWeight: 700 }}>Ready to pick up</span>
        {picking ? (
          <>
            <button type="button" disabled={!count || sending} onClick={() => setConfirm(true)} style={{ ...chip(true), opacity: !count || sending ? 0.5 : 1 }}>{sending ? 'Sending…' : 'Confirm'}</button>
            <button type="button" aria-label="Close" onClick={() => { setPicking(false); setPicked({}); setNote(''); }}
              style={{ ...chip(false), width: 32, padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
            </button>
          </>
        ) : <button type="button" onClick={openPick} style={chip(false)}>Message members</button>}
      </div>
      {picking && !note && <InfoFooter text="Tick who to message. We send an SMS or an app notification to each member you select." />}
      {confirm && (() => {
        const sel = list.filter((r) => picked[r.m.key]).map((r) => reach?.[keyOf(item(r))] || {});
        const sms = sel.filter((x) => x.how === 'sms').length;
        const push = sel.filter((x) => x.how === 'push').length;
        // The example as the node writes it (union_loans._ready_text), for the first member ticked.
        const amt = list.find((r) => picked[r.m.key])?.total || 0;
        const rs = Math.floor(amt).toLocaleString('en-IN');
        const example = lang === 'ta'
          ? `Nila: உங்கள் பயிர் பணம் ₹${rs} மற்றும் வவுச்சர்கள் தயாராக உள்ளன. ${whenText} அன்று சங்க அலுவலகத்தில் பெற்றுக்கொள்ளுங்கள்.`
          : `Nila: your crop cash Rs ${rs} and your vouchers are ready. Pick them up at the union office on ${whenText}.`;
        return (
          <ConfirmCard title={`Message ${sel.length} member${sel.length > 1 ? 's' : ''}?`} ok="Send message" okDisabled={!when} onCancel={() => setConfirm(false)}
            onOk={() => { setConfirm(false); send(); }}>
            {second && (
              <div style={{ display: 'flex', gap: 6 }}>
                {[['en', 'English'], second].map(([k, t]) => (
                  <button key={k} type="button" aria-pressed={lang === k} onClick={() => setLang(k)}
                    style={{ height: 30, padding: '0 12px', borderRadius: R.round, fontFamily: FONT, fontSize: 14, fontWeight: 600, cursor: 'pointer',
                      border: `1px solid ${lang === k ? C.muted : C.raised}`, background: lang === k ? C.raised : 'transparent', color: lang === k ? C.text : C.muted }}>{t}</button>
                ))}
              </div>
            )}
            <label style={{ display: 'flex', flexDirection: 'column', gap: 6, color: C.muted }}>
              <span>Pick up on</span>
              <input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)}
                style={{ height: 44, borderRadius: R.button, border: 0, background: C.raised, color: C.text, colorScheme: 'dark', fontFamily: FONT, fontSize: 16, padding: '0 12px' }} />
            </label>
            <span style={{ color: C.muted }}>{[sms && `${sms} by SMS`, push && `${push} by notification (only shown if the phone has them on)`].filter(Boolean).join(', ')}. For example:</span>
            <span style={{ background: C.raised, borderRadius: 12, padding: '10px 12px', lineHeight: 1.4 }}>{example}</span>
          </ConfirmCard>
        );
      })()}
      {note && <InfoFooter tone={/not|Could/.test(note) ? 'warn' : undefined} text={note} onClose={() => setNote('')} />}
      {/* 11 Dec: a quiet sort line: small outlined chips, the chosen one filled grey. */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: C.muted, fontSize: 13 }}>
        <span style={{ marginRight: 4 }}>Sort by</span>
        {[['most', 'Most members'], ['first', 'Soonest']].map(([k, t]) => (
          <button key={k} type="button" aria-pressed={order === k} onClick={() => setOrder((o) => (o === k ? '' : k))}
            style={{ height: 26, padding: '0 10px', borderRadius: R.round, fontFamily: FONT, fontSize: 13, fontWeight: 600, cursor: 'pointer',
              border: `1px solid ${order === k ? C.muted : C.raised}`, background: order === k ? C.raised : 'transparent', color: order === k ? C.text : C.muted }}>{t}</button>
        ))}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        {list.map((r) => {
          const { m, xs, total } = r;
          const how = reach?.[keyOf(item(r))]?.how;
          const can = !!how;
          const on = !!picked[m.key];
          const dots = (
            <span aria-label={xs.map((x) => x.name || x.crop).join(', ')} style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 10px)', gap: 4, width: dotsW, flexShrink: 0, justifyContent: 'end' }}>
              {xs.map((x) => <span key={x.token} aria-hidden="true" style={{ width: 10, height: 10, borderRadius: R.round, background: colourOf(x), flexShrink: 0 }} />)}
            </span>
          );
          const last = sentAt[m.key];
          const name = (
            <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{m.label}</span>
              {last && <span style={{ color: C.muted, fontSize: 13 }}>{last.how === 'sms' ? 'SMS' : 'Notification'} sent {new Date(last.at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>}
            </span>
          );
          const rowSt = { display: 'flex', alignItems: 'center', gap: 10, minHeight: 44, color: C.text, textDecoration: 'none',
            background: (order ? TONE[r.tone] : 'none'), borderRadius: R.button, padding: '0 10px', margin: '0 -10px 4px' };
          if (picking) {
            return (
              <button key={m.key} type="button" disabled={!can} onClick={() => setPicked((p) => ({ ...p, [m.key]: !p[m.key] }))}
                aria-pressed={on} aria-label={`${m.label}${can ? '' : ': no number and no notifications'}`}
                style={{ ...rowS, ...rowSt, border: 0, background: (order ? TONE[r.tone] : 'none'), padding: '0 10px', fontFamily: FONT, fontSize: 'inherit', cursor: can ? 'pointer' : 'default', textAlign: 'left', width: '100%' }}>
                <span aria-hidden="true" style={{ width: 20, height: 20, borderRadius: R.round, flexShrink: 0, boxSizing: 'border-box',
                  border: `2px solid ${!reach ? C.raised : can ? (on ? C.accent : C.text) : C.raised}`, background: on ? C.accent : 'transparent' }} />
                {name}
                <span style={{ fontWeight: 700, whiteSpace: 'nowrap' }}>{inr(total)}</span>
                {dots}
              </button>
            );
          }
          return (
            <a key={m.key} href={m.route ? `#/members/${m.route}` : undefined} style={rowSt}>
              {name}
              <span style={{ fontWeight: 700, whiteSpace: 'nowrap' }}>{inr(total)}</span>
              {dots}
            </a>
          );
        })}
      </div>
    </>
  );
}

/** 11 Dec (executive decision): under Cash at the office, each cash count the office holds: its amount, its settle day
 *  (in hours on its last day) and Collect, which asks an LP to collect it after a confirm, then shows the request on
 *  Assets (its slide). */
function CashCounts({ cash }) {
  const { tx, post } = usePost();
  const [ask, setAsk] = useState(null);   // the count to collect, while its confirm shows
  const open = cash.escrows.filter((e) => e.remaining > 0);
  if (tx.status !== 'idle') {
    return createPortal(<TxScreens tx={tx} onRetry={() => tx.retry()}
      onClose={() => { const ok = tx.status === 'success'; tx.reset(); if (ok) window.location.hash = '#/assets'; }} />, document.body);
  }
  if (!open.length) return null;
  const now = Date.now() / 1000;
  const when = (t) => (t - now < 86400 ? `in ${Math.max(1, Math.ceil((t - now) / 3600))} h`
    : new Date(t * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }));
  return (
    <>
      <SubHead>Collects pending</SubHead>
      <div style={rows}>
        {open.map((e) => (
          <div key={e.id} style={{ display: 'flex', alignItems: 'center', gap: 12, minHeight: 40 }}>
            <span style={{ fontWeight: 700, flex: 1 }}>{inr(e.remaining)}</span>
            <span style={{ color: e.expires - now < 86400 ? C.coral : C.muted }}>{e.expires > now ? when(e.expires) : 'Treasury covers it'}</span>
            {e.expires > now && (
              <button type="button" onClick={() => setAsk(e)} style={tableBtn}>Collect</button>
            )}
          </div>
        ))}
      </div>
      {ask && (
        <ConfirmCard title={`Ask an LP to collect ${inr(ask.remaining)}?`} ok="Ask an LP" onCancel={() => setAsk(null)}
          onOk={() => { const a = ask.remaining; setAsk(null); post(COLLECT, Math.floor(a)); }}>
          <span style={{ color: C.muted }}>An LP collects the cash at the office and pays the union in USDC.</span>
        </ConfirmCard>
      )}
    </>
  );
}

export default function CashBoard({ settle, bring, onScanLp, tasks }) {
  const api = usePlanClient();
  const cashQ = useUnionCash();
  const bookQ = useUnionBook(api);
  const [adjust, setAdjust] = useState(null);   // null (closed), 'deposit' or 'withdraw'
  const cash = cashQ.data;
  const book = bookQ.data;
  // Members from the members list kept on the phone (25 Oct), not the titles read on chain one by one.
  const members = useUnionMembers(api);
  const dot = (on) => <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: R.round, background: on ? C.coral : C.accent, display: 'inline-block', marginRight: 8 }} />;
  // A map card on the union map, Cash filter (map-centred lane, 23 Oct): the properties with an active loan, by repayment.
  const [legend, setLegend] = useMapLegend('cash');   // 3 Dec: the Cash preset (agreements); the chips change it
  const { map } = useLeaderMap(legend, undefined, true, null, setLegend);
  const tools = <LegendChips legend={legend} onChange={setLegend} />;
  const toolsEnd = <StyleSwitch />;
  if (cashQ.isError) return <div style={{ ...card, margin: 16 }}>Could not read the union. Try again.</div>;
  // The header as on A1L (22 Oct): History, All tasks, Settings.
  const buttons = (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
      <RoundButton label="History" onClick={() => { window.location.hash = '#/history'; }}><HistoryIcon color={C.text} /></RoundButton>
      <LeaderTasksButton onClick={() => { window.location.hash = '#/tasks'; }} />
      <SettingsButton onClick={() => { window.location.hash = '#/settings'; }} />
    </div>
  );
  // No S1 inside the app (22 Oct): the header at once and grey rows until the union is read.
  if (!cash) return <MapCard head={buttons} map={map} tools={tools} toolsEnd={toolsEnd} style={{ padding: '0 8px', fontFamily: FONT, color: C.text }}><section style={card}><SkeletonRows rows={4} /></section></MapCard>;
  return (
    <MapCard head={buttons} map={map} tools={tools} toolsEnd={toolsEnd} style={{ padding: '0 8px', fontFamily: FONT, color: C.text }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
        <section style={{ ...card, padding: '18px 22px', gap: 4, alignItems: 'center', textAlign: 'center' }} aria-label="Union treasury">
          <div style={{ color: C.muted }}>Union treasury</div>
          <div style={{ fontSize: 32, lineHeight: 1.2, fontWeight: 700 }}>{inr(cash.treasury)}</div>
          {/* The union's cut of open loans' interest (treasury + rainy-day fee, 1.77% on the demo union): small, so in paise. */}
          <div style={{ color: C.muted }}>+ {book ? (book.earningsPending < 10 ? `₹${book.earningsPending.toFixed(2)}` : inr(book.earningsPending)) : '…'} earnings pending</div>
          <Chip book={book} api={api} onFound={() => bookQ.refetch()} />
          {bookQ.isError && <p style={{ color: C.coral, fontSize: 13, margin: 0 }}>The agreement list could not be read: {bookQ.error.message}</p>}
        </section>
        <section style={card} aria-label="Funds">
          {/* C3 (22 Oct): the ↓ deposit / ↑ withdraw pair is the card's control; none selected = closed, tapping the selected
              one again closes it, and it closes after the transaction. */}
          <div style={head}>
            <h2 style={title}>Funds</h2>
            <Segmented icon width="hug" label="Deposit or withdraw" value={adjust} onChange={(v) => setAdjust((x) => (x === v ? null : v))}
              options={[['deposit', arrow('M12 5v14M19 12l-7 7-7-7'), 'Deposit'], ['withdraw', arrow('M12 19V5M5 12l7-7 7 7'), 'Withdraw']]} />
          </div>
          {/* Total funds; members, cash working and vouchers (machine hours) from the union sync lists: titles (members)
              and the active-loan list (cash out on loans, voucher hours). */}
          <div style={rows}>
            <Row k="Total funds" v={book ? inr(book.fundTotal) : '…'} />
            {/* Members, not titles (23 Oct): one member can hold several land titles; G1 counts the same way. */}
            <Row k="Members" v={members.data ? members.data.filter((m) => m.lands.length).length : '—'} />
            <Row k="Cash working (on loans)" v={book ? inr(book.loans.reduce((t, l) => t + l.outstanding, 0)) : '…'} />
            {/* 11 Dec: the vouchers' open value, as cash shows its value (machines, inputs, storage: one unit fits none). */}
            <Row k="Vouchers" v={book ? inr(book.loans.reduce((t, l) => t + (l.voucherOut || 0), 0)) : '…'} />
            <Row k="Rainy day fund" v={inr(cash.rainy)} />
          </div>
          {adjust && <Adjust key={adjust} cash={cash} dir={adjust} onClose={() => setAdjust(null)} />}
        </section>
        {/* 11 Dec (executive decision): one Cash card for Lending, Cash ahead and Cash. */}
        <section style={card} aria-label="Lending">
          <div style={head}>
            <h2 style={title}>Lending</h2>
            <span style={{ fontWeight: 700, display: 'flex', alignItems: 'center' }}>{dot(cash.overdue > 0)}{cash.overdue ? 'On hold' : 'Open'}</span>
          </div>
          <div style={rows}>
            {cash.overdue > 0 && (
              <a href="#/tasks" style={{ ...rowS, color: C.text, textDecoration: 'none', minHeight: 44, margin: '-10px 0' }}>
                <span style={{ color: C.coral }}>{cash.overdue} agreement{cash.overdue > 1 ? 's' : ''} overdue</span>
                <span style={{ fontWeight: 700 }}>In Tasks ›</span>
              </a>
            )}
            <Row k="Member contributions" v={book ? inr(book.contributions) : '…'} />
          </div>
        </section>
        <section style={card} aria-label="Cash">
          <h2 style={title}>Cash</h2>
          <div style={rows}>
            <Row k="Cash at the office" v={inr(cash.atHand)} />
          </div>
          <CashNeeded cash={cash} members={members.data} bring={bring} />
          <CashCounts cash={cash} />
          <ReadyList members={members.data} api={api} cash={cash} />
        </section>
        {tasks}
      </div>
    </MapCard>
  );
}
