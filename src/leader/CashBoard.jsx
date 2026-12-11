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
import { usePlanClient } from '../plan/hooks';
import { useBringRoom, useLpStatus, useOfferQuote, useUnionOffers, usdcOf } from '../anchor/hooks';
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
import CashAhead from './CashAhead';
import { useUnionMembers } from './unionMembers';
import { timeLeft } from '../shell/timeLeft';
import { InfoFooter } from '../plan/ActivePlan';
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

function useCountdown(ts) {
  const [now, setNow] = useState(() => Date.now() / 1000);
  useEffect(() => { const t = setInterval(() => setNow(Date.now() / 1000), 1000); return () => clearInterval(t); }, []);
  if (!ts) return null;
  return timeLeft(ts - now);
}

/** Ask LPs to bring cash (31 Oct): a union that sees it will be short posts a Bring itself, at most what the union's USDC
 *  can serve (less the Bring already open), merged into an open Bring by the contract. */
function AskBring({ initial }) {
  const offers = useUnionOffers().data || [];
  const room = useBringRoom().data || 0;
  const { tx, post } = usePost();
  const asked = offers.filter((o) => o.kind === BRING && o.state <= 1).reduce((t, o) => t + o.inr, 0);
  const max = Math.max(0, Math.floor(room) - asked);
  const [amount, setAmount] = useState(initial || 0);
  const a = Math.min(amount, max);
  // 11 Dec: opened with an amount (#/cash/bring/<rupees>): scrolled into view.
  // Once the room is read (the amount shows) and after the card's rise (320 ms), so the scroll is not undone.
  const here = useRef(null);
  const moved = useRef(false);
  useEffect(() => {
    if (!initial || moved.current || max <= 0) return undefined;
    moved.current = true;
    const t = setTimeout(() => here.current?.scrollIntoView({ block: 'center' }), 450);
    return () => clearTimeout(t);
  }, [initial, max]);
  // Over the whole app (a fixed screen inside the map card stays inside it).
  if (tx.status !== 'idle') return createPortal(<TxScreens tx={tx} onClose={() => { tx.reset(); setAmount(0); }} onRetry={() => tx.retry()} />, document.body);
  return (
    <>
      <span ref={here} style={{ fontWeight: 700 }}>Ask LPs to bring cash</span>
      <Stepper value={a} set={setAmount} max={max} />
      {asked > 0 && <span style={{ color: C.muted }}>{inr(asked)} is asked from LPs already.</span>}
      <button type="button" disabled={!a || !tx.ready} style={{ ...primary, opacity: !a || !tx.ready ? 0.5 : 1 }} onClick={() => post(BRING, a)}>Ask LPs to bring {inr(a)}</button>
    </>
  );
}

/** 11 Dec (executive decision): under Cash at the office, each cash count the office holds: its amount, its settle day
 *  (in hours on its last day) and Collect, which asks an LP to collect it after a confirm, then shows the request on
 *  Assets (its slide, with Remove while no LP has accepted it). */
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
      <div style={divider} />
      <div style={rows}>
        {open.map((e) => (
          <div key={e.id} style={{ display: 'flex', alignItems: 'center', gap: 12, minHeight: 40 }}>
            <span style={{ fontWeight: 700, flex: 1 }}>{inr(e.remaining)}</span>
            <span style={{ color: e.expires - now < 86400 ? C.coral : C.muted }}>{e.expires > now ? when(e.expires) : 'Treasury covers it'}</span>
            {e.expires > now && (
              <button type="button" onClick={() => setAsk(e)} style={{ height: 36, padding: '0 14px', borderRadius: R.round, border: 0, background: C.raised,
                color: C.text, fontFamily: FONT, fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>Collect</button>
            )}
          </div>
        ))}
      </div>
      {ask && (
        <ConfirmCard title={`Ask an LP to collect ${inr(ask.remaining)}?`} ok="Ask an LP" onCancel={() => setAsk(null)}
          onOk={() => { const a = ask.remaining; setAsk(null); post(COLLECT, Math.floor(a)); }}>
          <span style={{ color: C.muted }}>An LP collects the cash at the office and pays the union in USDC. You can remove the request on Assets until an LP accepts it.</span>
        </ConfirmCard>
      )}
    </>
  );
}

/** C4: the Cash card (time left, let an LP take it). No LP offer cards (31 Oct): an accepted offer is a task to scan
 *  (Tasks and A1's slider). */
function CashCard({ cash }) {
  const offers = useUnionOffers().data || [];
  const { tx, post } = usePost();
  const promised = offers.filter((o) => o.kind === COLLECT && o.state <= 1).reduce((t, o) => t + o.inr, 0);
  const max = Math.max(0, Math.floor(cash.atHand) - promised);
  const [amount, setAmount] = useState(0);
  const a = Math.min(amount, max);
  const first = cash.escrows.find((e) => e.remaining > 0);
  const left = useCountdown(first?.expires);
  const q = useOfferQuote(COLLECT, a);
  if (tx.status !== 'idle') return createPortal(<TxScreens tx={tx} onClose={() => tx.reset()} onRetry={() => tx.retry()} />, document.body);
  const now = Date.now() / 1000;
  return (
    <>
      {/* C4 (22 Oct): the amount beside the title; the details and the primary action only while there is cash at hand. */}
      <section style={card} aria-label="Cash">
        <div style={head}>
          <h2 style={title}>Cash</h2>
          <span style={{ fontSize: 16, fontWeight: 700 }}>{inr(cash.atHand)}</span>
        </div>
        {cash.atHand > 0 && (
          <>
            <div style={rows}>
              {left && <Row k="Time left" v={left} coral={first.expires - now < 86400} />}
              <Row k="After the deadline" v="Treasury covers it" />
            </div>
            <span id="lp-take" style={{ fontWeight: 700 }}>Cash for an LP to take</span>
            <Stepper value={a} set={setAmount} max={max} />
            <div style={rows}>
              <Row k="At today's rate" v={a && q.data ? `${usdcOf(q.data.usdc)} USDC` : '—'} />
            </div>
            {promised > 0 && <span style={{ color: C.muted }}>{inr(promised)} is offered to LPs already.</span>}
            <button type="button" disabled={!a || !tx.ready} style={{ ...primary, opacity: !a || !tx.ready ? 0.5 : 1 }} onClick={() => post(COLLECT, a)}>Let an LP take {inr(a)}</button>
          </>
        )}
      </section>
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
  const dot = (on) => <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: R.round, background: on ? C.coral : C.accent, display: 'inline-block', marginRight: 8 }} />;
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
            <Row k="Cash at the office" v={inr(cash.atHand)} />
          </div>
          <CashCounts cash={cash} />
        </section>
        <CashAhead api={api} cash={cash} style={card}><AskBring initial={bring} /></CashAhead>
        <CashCard cash={cash} />
        {tasks}
      </div>
    </MapCard>
  );
}
