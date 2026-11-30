// A9 (board MemberAssetUsdc #leader, #send, #swap): the leader's USDC, opened from A1L's USDC row once her identity is
// checked; an LP's too (31 Oct), from A1's USDC row: Send only (the swap to nIN is a leader's), and one card more, the
// locked USDC of the LP's position. Top card: the USDC logo, her balance and its rupee value. Below: Send | Swap (executive decision 22 Oct).
//  - Send: to any Stellar address she scans or pastes; a plain USDC transfer from her wallet (the node pays the fee
//    once her identity is checked). DESIGN GAP: the board's contact list (union, providers) has no source yet.
//  - Swap: USDC → nIN in her wallet at fx_pool's rate (fx_pool.swap_usdc_to_nin); no fee. The way back is on A7.
// No Receive button (22 Oct). Layout shared with A7 (AssetSwapLayout).
// G2 (executive decision 4 Nov): a member in self mode whose identity is checked and who holds a title in the union
// swaps too; fx_pool takes her smart account as `leader` and the union her account names. An LP without a title: Send only.
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import AssetSwapLayout, { AssetForm, SwapTarget, assetCard, money } from './AssetSwapLayout';
import { useLpStatus, useUsdcTrustline } from '../anchor/hooks';
import { useUsdcOnKey } from '../stellar/receive';
import { useNilaSigner } from '../wallet/signer';
import { useStellarConfig } from '../stellar/hooks';
import { readContract, sv } from '../stellar/soroban';
import { TxScreens, useSorobanTx } from '../stellar/TxStatus';
import CameraView from './CameraView';
import { KV, Stepper } from '../loan/AssetParts';
import { Primary } from '../plan/ui';
import { ScanIcon, UsdcTile } from './icons';
import { C, R } from './tokens';

const UNIT = 10_000_000n;   // USDC and nIN, 7 decimals
const isG = (a) => /^[GC][A-Z2-7]{55}$/.test(a);

/** fx_pool's rupees per USDC, or null when it is stale (a swap is then refused by the contract too). */
export function useFxRate() {
  const { data: cfg } = useStellarConfig();
  return useQuery({
    queryKey: ['stellar', 'fxRate'], enabled: !!cfg?.contracts?.fx_pool, staleTime: 30_000, refetchInterval: 30_000,   // live
    queryFn: async () => {
      const r = await readContract(cfg, 'fx_pool', 'rate', []);
      if (!r || Number(r.valid_until) * 1000 < Date.now()) return null;
      return Number(BigInt(r.inr_per_usd)) / Number(UNIT);
    },
  });
}


export default function UsdcAsset({ onBack, leader = true }) {
  const s = useNilaSigner();
  const { data: cfg } = useStellarConfig();
  const lp = useLpStatus().data;
  const trust = useUsdcTrustline();
  const rate = useFxRate().data;
  // USDC paid to her key from outside Nila, on its way into her account (30 Nov, stellar/receive).
  const arriving = useUsdcOnKey(!!lp?.idChecked).data?.usdc || 0;
  const tx = useSorobanTx();
  const canSwap = leader || (!!lp?.idChecked && !!lp?.member);
  const union = s?.stellarAccount?.union || cfg?.union;
  const [tab, setTab] = useState(leader ? 'swap' : 'send');
  const [amount, setAmount] = useState(0);
  const [to, setTo] = useState('');
  const [scan, setScan] = useState(false);
  // Her balance as before; only the free part can be sent or swapped (USDC locked by a Bring position stays, 31 Oct).
  const total = lp ? lp.usdc || 0 : 0;
  const usdc = lp ? lp.free ?? total : 0;
  // Her identity is checked (K1), so the node sponsors her USDC trustline; until it exists she holds no USDC.
  const noLine = lp && lp.idChecked && !lp.trustline;
  // N4 (executive decision 4 Nov): fx_pool caps a swap at max_scan (nIN, per swap), so USDC → nIN is capped at
  // max_scan / today's rate, in whole USDC; Send is not.
  const maxScan = useQuery({ queryKey: ['stellar', 'maxScan'], enabled: !!cfg && canSwap,
    queryFn: () => readContract(cfg, 'fx_pool', 'max_scan', []) });
  const swapLimit = maxScan.data != null && rate ? Math.floor(Number(BigInt(maxScan.data) / UNIT) / rate) : null;
  const max = tab === 'swap' ? Math.min(Math.floor(usdc), swapLimit ?? 0) : Math.floor(usdc);
  const a = Math.max(0, Math.min(amount, max));
  const left = usdc - a;
  if (tx.status !== 'idle') return <TxScreens tx={tx} onClose={() => { tx.reset(); setAmount(0); }} onRetry={() => tx.retry()} />;
  const swap = () => tx.run({
    label: `Swap ${a} USDC to nIN`, rows: [['You give', `${a} USDC`], ['You get about', `${money(a * rate, 0)} nIN`]],
    contractName: 'fx_pool', fn: 'swap_usdc_to_nin',
    args: [sv.address(s.stellarAddress), sv.address(union), sv.i128(BigInt(a) * UNIT)],
    invalidate: [['stellar', 'account'], ['stellar', 'lp']],
  });
  const send = () => tx.run({
    label: `Send ${a} USDC`, rows: [['To', `${to.slice(0, 4)}…${to.slice(-4)}`], ['Amount', `${a} USDC`]],
    // A Nila account sends with its own send_usdc, which keeps any lien covered (no direct USDC transfer while one stands).
    ...(/^C/.test(s.stellarAddress)
      ? { contractName: s.stellarAddress, fn: 'send_usdc', args: [sv.address(to), sv.i128(BigInt(a) * UNIT)] }
      : { contractName: 'usdc', fn: 'transfer', args: [sv.address(s.stellarAddress), sv.address(to), sv.i128(BigInt(a) * UNIT)] }),
    invalidate: [['stellar', 'lp']],
  });
  const form = (
    <AssetForm
      to={tab === 'swap' ? <SwapTarget title="Nila swap · your nIN" rate={rate ? `1 USDC = ${money(rate)} nIN` : 'Rate not available now'} />
        : scan ? <CameraView mode="qr" onText={(t) => { const g = t.replace(/^.*?([GC][A-Z2-7]{55}).*$/s, '$1'); setTo(g); setScan(false); }} />
          : (
            <div style={{ display: 'flex', gap: 8 }}>
              <input aria-label="Stellar address" placeholder="G… address" value={to} onChange={(e) => setTo(e.target.value.trim().toUpperCase())}
                style={{ flex: 1, minWidth: 0, height: 44, borderRadius: R.button, border: 0, background: C.raised, color: C.text, padding: '0 14px',
                  fontFamily: 'inherit', fontSize: 14, boxSizing: 'border-box' }} />
              <button type="button" aria-label="Scan QR" onClick={() => setScan(true)} style={{ width: 44, height: 44, flexShrink: 0, border: 0, borderRadius: R.button,
                background: C.raised, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}><ScanIcon color={C.text} /></button>
            </div>
          )}
      amount={<Stepper value={a} set={setAmount} step={1} min={0} max={max} unit="USDC" label="USDC amount" />}
      rows={[tab === 'swap' && ['Limit', swapLimit == null ? '…' : `Up to $${money(swapLimit, 0)}`], tab === 'swap' && ['You get about', rate && a ? `${money(a * rate, 0)} nIN` : '—'], ['Fee', 'None'], ['Left after', `${money(left)} USDC`]]}
      button={tab === 'swap'
        ? <Primary disabled={!tx.ready || !rate || a < 1} onClick={swap}>{a < 1 ? 'Enter an amount' : 'Swap to nIN'}</Primary>
        : <Primary disabled={!tx.ready || a < 1 || !isG(to) || to === s?.stellarAddress} onClick={send}>
          {!isG(to) ? 'Enter an address' : a < 1 ? 'Enter an amount' : `Send ${a} USDC`}</Primary>} />
  );
  return (
    <AssetSwapLayout onBack={onBack} icon={<UsdcTile size={72} />} name="USDC" sub={`Digital US dollar${rate ? ` · ₹${money(rate)}` : ''}`}
      amount={lp ? money(total) : '…'} value={rate ? `₹${money(total * rate, 0)}` : null}
      head={(noLine || arriving > 0) && (
        <>
          {arriving > 0 && <p style={{ color: C.muted, fontSize: 14, margin: 0 }}>{`${money(arriving)} USDC arriving…`}</p>}
          {noLine && <Primary disabled={trust.isPending} onClick={() => trust.mutate()}>{trust.isPending ? 'Opening your USDC account…' : 'Open your USDC account'}</Primary>}
          {trust.isError && <p style={{ color: C.coral, fontSize: 14 }}>{trust.error.message}</p>}
        </>
      )}
      below={lp?.position && (
        // LP positions (31 Oct): the locked USDC card.
        <section aria-label="Locked USDC" style={{ ...assetCard, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <span style={{ fontSize: 16, fontWeight: 700 }}>Locked USDC</span>
          <KV k={lp.position.kind === 0 ? 'In your wallet' : 'With the union'} v={`${money(lp.position.usdc)} USDC`} />
          <KV k={lp.position.kind === 0 ? 'For the cash you brought' : 'For the cash you took'} v={`₹${money(lp.position.inr, 0)}`} />
          <KV k="Since" v={new Date(lp.position.opened * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} />
          {/* The live rate against the opening one (the margin is 5% either way), and the 2% fee if it ended now. */}
          <KV k="Rate now" v={rate ? `₹${money(rate)}` : '—'} />
          <KV k="Rate at opening" v={`₹${money(lp.position.inr / lp.position.usdc)}`} />
          <KV k="Your fee if it ends now (2%)" v={rate ? `₹${money(Math.floor(lp.position.usdc * rate * 0.02), 0)}` : '—'} />
          <span style={{ fontSize: 14, color: C.muted }}>{lp.position.kind === 0 ? 'Unlocks when you take the union\'s cash again, or if the rate moves more than 5%.'
            : 'Comes back when you bring cash again; stays with the union if the rate moves more than 5%.'}</span>
        </section>
      )}
      switchLabel={canSwap ? 'Send or swap' : 'Send'} options={canSwap ? [['send', 'Send'], ['swap', 'Swap']] : null} tab={canSwap ? tab : 'send'} onTab={setTab}
      note={canSwap ? 'Worth US dollars, so its rupee value moves with the exchange rate. Swapping to nIN is free.' : 'Worth US dollars, so its rupee value moves with the exchange rate.'}>
      {lp?.trustline ? form : null}
    </AssetSwapLayout>
  );
}
