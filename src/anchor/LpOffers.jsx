// An LP's cash offers as cards on A1's slider (executive decision 31 Oct: no Cash offers screen, no confirm sheet, no
// trust page). One card per union offer the LP can answer: what moves, and Accept. Accepting opens the LP's code on the
// standard QR screen (as the help QR), which can be closed and opened again from Tasks; after the leader's scan it says
// so and the wallet's USDC row shows the locked part.
// LP positions: every position is USDC locked until the LP's opposite offer ends it. Take (Collect) first ends a Bring
// position (the union pays its rupees plus the 2% fee; that USDC goes back), the rest locks the LP's own USDC with the
// union. Bring first ends a Collect position (the LP hands over its rupees less the fee and gets that USDC back), the
// rest brings the union's USDC to the LP's wallet, locked. Open ended; past a 5% rate move anyone settles.
// Accept = SEP-38 firm quote → SEP-24 at the trust's anchor, which records it and signs the accept without a page of
// its own → fx_pool.accept, sent by the LP's own account (its own XLM pays the fee, 4 Nov). Never says sell, buy or swap.
// 14 Dec (executive decision): the same offer in nIN, the LP's choice per offer: Collect in USDC | Collect in nIN on a Bring,
// Pay in USDC | Pay in nIN on a Take. In nIN: fx_pool.accept_nin, no anchor, no quote; the LP's nIN position works as a USDC
// position at one rupee a nIN (the opposite offer closes it at 2%).
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import QRCode from 'qrcode';
import { useNilaSigner } from '../wallet/signer';
import { useStellarConfig } from '../stellar/hooks';
import { sv } from '../stellar/soroban';
import { TxScreens, useSorobanTx } from '../stellar/TxStatus';
import { inr } from '../plan/ui';
import { Title, card, small } from '../shell/MessageSlider';
import MapCard from '../shell/MapCard';
import ListRow, { ListSection } from '../shell/ListRow';
import { muted } from '../plan/ui';
import { KV, QrCircle } from '../loan/AssetParts';
import { RupeeIcon } from '../shell/icons';
import { C, FONT, R } from '../shell/tokens';
import { CODE_TTL, saveSwap, signedCode, useAnchorInfo, useLpQuote, useLpStatus, useNinQuote, useSep10Token, useUnionOffers } from './hooks';
import { BRING, firmQuote, openSwap } from './sep';

const by = (ts) => new Date(ts * 1000).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const ends = (ts) => ts < 4e9;   // an offer posted with an end (before 31 Oct); new ones stay open
const hexBytes = (h) => Uint8Array.from(h.match(/../g).map((x) => parseInt(x, 16)));
const button = { height: 44, borderRadius: R.button, border: 0, background: C.accent, color: C.ink, fontWeight: 700, fontFamily: FONT,
  fontSize: 14, cursor: 'pointer' };
// 14 Dec: the two currency buttons are secondary (raised, white text).
const secondary = { ...button, background: C.raised, color: C.text };

/** The LP's code for the leader, made again before it runs out (10 min), so only the LP who accepted can show it. */
function OfferQr({ id }) {
  const s = useNilaSigner();
  const [img, setImg] = useState();
  const code = useQuery({ queryKey: ['anchor', 'code', id], enabled: !!s?.signHash, staleTime: (CODE_TTL - 60) * 1000,
    refetchInterval: (CODE_TTL - 60) * 1000, queryFn: () => signedCode(id, s.signHash) });
  useEffect(() => { if (code.data) QRCode.toDataURL(code.data, { width: 400, margin: 2, errorCorrectionLevel: 'L' }).then(setImg); }, [code.data]);
  // The code also sits on the wrapper (it is the QR's content anyway), for the leader's typed fallback and the demo check.
  return <div data-lp-code={code.data || ''}><QrCircle img={img} alt="Your LP code" /></div>;
}

function OfferCard({ o }) {
  const s = useNilaSigner();
  const { data: cfg } = useStellarConfig();
  const lp = useLpStatus();
  const info = useAnchorInfo();
  const getToken = useSep10Token();
  const tx = useSorobanTx();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState();
  const me = s?.stellarAddress;
  const mine = o.state === 1 && o.lp === me;
  const bring = o.kind === BRING;
  const q = useLpQuote(o.kind, o.inr, !mine).data;
  const short = !bring && q && lp.data && lp.data.free < q.open;
  // 14 Dec: the same offer in nIN (accept_nin): no anchor, no quote; Pay in nIN only with enough nIN in the wallet.
  const n = useNinQuote(o.kind, o.inr, !mine).data;
  const ninShort = !bring && n && n.have < n.nin;
  const acceptNin = async () => {
    setError(undefined);
    const out = await tx.run({
      label: bring ? `Bring ${inr(o.inr)}` : `Take ${inr(o.inr)}`,
      rows: [['nIN', `${n.nin.toLocaleString('en-IN')} nIN`], ...(ends(o.expires) ? [['By', by(o.expires)]] : [])],
      contractName: 'fx_pool', fn: 'accept_nin', args: [sv.address(me), sv.u64(o.id)],
      invalidate: [['stellar', 'offers'], ['stellar', 'ninQuote']],
    });
    if (out) { tx.reset(); window.location.hash = `#/lpcode/${o.id}`; }
  };
  const accept = async () => {
    setBusy(true); setError(undefined);
    try {
      const t = await getToken();
      const quote = await firmQuote(info.data, t, `stellar:${cfg.usdc_asset}`, o.kind, o.inr);
      // SEP-24 names the LP's SEP-10 key (G…); the anchor signs the accept for the account (C…), which accept() names.
      const signed = await openSwap(info.data, t, cfg.usdc_asset, s.senderAddress || me, o.kind, o.id, quote);
      saveSwap({ offer: o.id, sep24: signed.id, quote: quote.id, kind: o.kind, inr: o.inr, expires: o.expires, lp: me });
      const out = await tx.run({
        label: bring ? `Bring ${inr(o.inr)}` : `Take ${inr(o.inr)}`,
        rows: [['USDC', `${(Number(signed.usdc) / 1e7).toFixed(2)} USDC`], ...(ends(o.expires) ? [['By', by(o.expires)]] : [])],
        contractName: 'fx_pool', fn: 'accept',
        args: [sv.address(me), sv.u64(o.id), sv.string(signed.id), sv.string(quote.id), sv.i128(signed.usdc), sv.u64(signed.validUntil), sv.bytes(hexBytes(signed.sig))],
        invalidate: [['stellar', 'offers']],
      });
      if (out) { tx.reset(); window.location.hash = `#/lpcode/${o.id}`; }
    } catch (e) { setError(e.message); }
    setBusy(false);
  };
  // Over the whole app, not inside the card (a fixed screen inside the A1 card showed the map stage's logo above it).
  if (tx.status !== 'idle') return createPortal(<TxScreens tx={tx} onClose={() => tx.reset()} onRetry={() => tx.retry()} />, document.body);
  const title = bring ? `Bring ${inr(o.inr)} to the office` : `Take ${inr(o.inr)} at the office`;
  // A fee only when the offer closes a position (USDC's, else nIN's).
  const fee = q?.fee || n?.fee || 0;
  const offUsdc = busy || !tx.ready || !info.data || !q || short;
  const offNin = busy || !tx.ready || !n || ninShort;
  return (
    <section aria-label="Cash offer" style={card}>
      <Title Icon={RupeeIcon}>{title}</Title>
      <span style={{ ...small, color: C.muted }}>
        {bring ? `Go to the office as quickly as possible and hand over ${inr(o.inr)}.` : `Go to the office as quickly as possible and receive ${inr(o.inr)}.`}
      </span>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {q && <KV k="In USDC" v={`${q.usdc.toFixed(2)} USDC`} />}
        {n && <KV k="In nIN" v={`${n.nin.toLocaleString('en-IN')} nIN`} />}
        {fee > 0 && <KV k={bring ? 'You hand over (less your 2% fee)' : 'Of which your 2% fee'} v={inr(bring ? o.inr - fee : fee)} />}
        {ends(o.expires) && <KV k="By" v={by(o.expires)} />}
      </div>
      {short && <span style={{ ...small, color: C.coral }}>You have {lp.data.free.toFixed(2)} USDC free: not enough.</span>}
      {error && <span style={{ ...small, color: C.coral }}>{error}</span>}
      <div style={{ display: 'flex', gap: 8 }}>
        <button type="button" disabled={offUsdc} onClick={accept} style={{ ...secondary, flex: 1, opacity: offUsdc ? 0.5 : 1 }}>
          {busy ? '…' : bring ? 'Collect in USDC' : 'Pay in USDC'}</button>
        <button type="button" disabled={offNin} onClick={acceptNin} style={{ ...secondary, flex: 1, opacity: offNin ? 0.5 : 1 }}>
          {bring ? 'Collect in nIN' : 'Pay in nIN'}</button>
      </div>
    </section>
  );
}

const titleOf = (o) => (o.kind === BRING ? `Bring ${inr(o.inr)} to the office` : `Take ${inr(o.inr)} at the office`);

/** The LP's accepted offers (one at a time, the contract). */
function useMine(on = true) {
  const offers = useUnionOffers({ on }).data;
  const me = useNilaSigner()?.stellarAddress;
  return { offers, mine: (offers || []).filter((o) => o.state === 1 && o.lp === me && o.expires > Date.now() / 1000) };
}

/** A1's slider cards for an LP: the offers it can answer, while it has none accepted (one accepted at a time). The
 *  accepted one is on Tasks and its own QR screen. */
export function useLpSlides({ on = true } = {}) {
  const { offers, mine } = useMine(on);
  const qc = useQueryClient();
  // The leader scanned (the LP's accepted offer is gone): the wallet's USDC and its locked part read again.
  const ids = mine.map((o) => o.id).join(',');
  const [seen, setSeen] = useState(ids);
  useEffect(() => {
    if (seen && seen !== ids) qc.invalidateQueries({ queryKey: ['stellar', 'lp'] });
    setSeen(ids);
  }, [ids]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!on || mine.length) return [];
  const now = Date.now() / 1000;
  return (offers || []).filter((o) => o.state === 0 && o.expires > now + 60).map((o) => <OfferCard key={`lpme-${o.id}`} o={o} />);
}

/** Tasks: the LP's accepted offer, a row that opens its QR screen. */
export function LpTaskRows({ go }) {
  const { mine } = useMine();
  if (!mine.length) return null;
  return <ListSection title="Cash offers"><LpOwnRows go={go} /></ListSection>;
}

/** The same rows without their section, for a leader who is also an LP (8 Nov): on the leader's Tasks, "Your own". */
export function LpOwnRows({ go, first = true, sub = 'Show your code to your leader' }) {
  const { mine } = useMine();
  return mine.map((o, i) => <ListRow key={o.id} first={first && i === 0} icon={RupeeIcon} tone="new" title={titleOf(o)} sub={sub}
    onClick={() => go(`lpcode/${o.id}`)} />);
}

/** The LP's code on the standard QR screen (as the help QR): close it any time, open it again from Tasks. After the
 *  leader's scan it closes by itself and the wallet reads again. */
export function LpCodeScreen({ id, onBack }) {
  const offers = useUnionOffers().data;
  const qc = useQueryClient();
  const o = offers?.find((x) => x.id === Number(id));
  const done = offers && !o;   // scanned (or cancelled / expired): no longer among the union's open offers
  // Scanned: the screen simply closes to Assets (31 Oct), where the wallet reads again.
  useEffect(() => { if (done) { qc.invalidateQueries({ queryKey: ['stellar', 'lp'] }); onBack(); } }, [done]); // eslint-disable-line react-hooks/exhaustive-deps
  const bring = o?.kind === BRING;
  return (
    <MapCard header={{ title: 'Your code', onBack, onSettings: () => { window.location.hash = '#/settings'; } }}
      style={{ padding: '0 8px', fontFamily: FONT, color: C.text, display: 'flex', flexDirection: 'column', gap: 16 }}>
      {done ? null : (
        <>
          <OfferQr id={Number(id)} />
          <p style={{ ...muted, textAlign: 'center', margin: 0 }}>
            {o ? `${titleOf(o)}. ${bring ? 'Hand over the cash, then let your leader scan this.' : 'Let your leader scan this, then take the cash.'}${ends(o.expires) ? ` By ${by(o.expires)}.` : ''}` : '…'}
          </p>
        </>
      )}
    </MapCard>
  );
}
