// A1a (board MemberWalletQR): her Stellar wallet as a QR in a white circle, for the leader to scan (invest, cash),
// the short address with Copy, and the info note above the tab bar. Always the plain address (4 Nov: the signed collect
// NILA:W is gone, nothing scanned it; the leader pays a withdrawal out from her G2).
import MapCard from './MapCard';
import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { useQuery } from '@tanstack/react-query';
import { useNilaSigner } from '../wallet/signer';
import { readAccountUnion, useStellarConfig } from '../stellar/hooks';
import { isDeployed } from '../stellar/soroban';
import { C, FONT, R, TAB_BAR_HEIGHT } from './tokens';
import HelpQr from '../loan/HelpQr';
import { NoteBar } from '../loan/AssetParts';
import { useLpStatus } from '../anchor/hooks';
import { useAddUsdcLine, useUsdcOnKey } from '../stellar/receive';

const SHADOW = 'rgba(0,0,0,0.15) 0 12px 10px 0, rgba(0,0,0,0.06) 0 5px 12px 2px';
const short = (a) => (a ? `${a.slice(0, 4)}…${a.slice(-4)}` : '…');

// As HelpQr's assisted(): the member's mode on this phone (every member starts in assist mode).
const assisted = () => { try { return localStorage.getItem('nila.mode') !== 'self'; } catch { return true; } };

/** A member in assist mode shows the help QR (executive decision 26 Oct); a member in self mode and a leader show the
 *  plain account number (revised 31 Oct, executive decision). */
/** `note` (G9, 4 Nov): what the leader does with it at the office (invest, repay). */
/** Plan 054: a self-mode member whose account is not joined yet shows the help QR (kind 5: the account and its signed
 *  set_union) for the leader's Join the union; once joined, the plain account number again. */
export default function WalletQr({ onBack, leader, note }) {
  const s = useNilaSigner();
  const { data: cfg } = useStellarConfig();
  const self = !leader && !assisted();
  const joined = useQuery({
    queryKey: ['stellar', 'wallet-qr-joined', s?.stellarAddress], enabled: self && !!cfg?.union && !!s?.stellarAddress,
    queryFn: async () => (await isDeployed(cfg, s.stellarAddress)) && !!(await readAccountUnion(cfg, s.stellarAddress).catch(() => null)),
  });
  if (self && joined.data === false) return <HelpQr onBack={onBack} note={note} />;
  return leader || !assisted() ? <AccountQr onBack={onBack} note={note} leader={leader} /> : <HelpQr onBack={onBack} note={note} />;
}

function AccountQr({ onBack, note, leader }) {
  const s = useNilaSigner();
  // Receive from outside Nila (30 Nov): an ID-checked account shows her key's own G, the one any wallet or exchange
  // can pay USDC to; the app moves it into her account (stellar/receive). Named "your account" only: she need not know
  // the account from its key. Scans inside Nila take the G for the account behind it.
  const checked = !!useLpStatus().data?.idChecked && !!s?.senderAddress && s.senderAddress !== s.stellarAddress;
  const onKey = useUsdcOnKey(checked);
  const addLine = useAddUsdcLine();
  const needsLine = checked && onKey.data && !onKey.data.line;
  useEffect(() => { if (needsLine && addLine.isIdle) addLine.mutate(); }, [needsLine, addLine]);
  const addr = checked ? s.senderAddress : s?.stellarAddress;
  const [img, setImg] = useState();
  useEffect(() => { if (addr) QRCode.toDataURL(addr, { width: 400, margin: 0, errorCorrectionLevel: 'L' }).then(setImg); }, [addr]);
  return (
    <MapCard style={{ padding: '0 8px', fontFamily: FONT, color: C.text, minHeight: `calc(100dvh - ${TAB_BAR_HEIGHT + 16}px)`, display: 'flex', flexDirection: 'column' }}
      header={{ title: checked ? 'Your account' : 'Your account number', onBack, onSettings: () => { window.location.hash = '#/settings'; } }}>
      <section aria-label="Wallet QR code" style={{ background: C.ink, borderRadius: 24, boxShadow: SHADOW, padding: 22, boxSizing: 'border-box',
        display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16, marginBottom: 140 }}>
        <div style={{ width: '100%', aspectRatio: '1', borderRadius: 9999, background: '#FFFFFF', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          {img && <img src={img} alt="Wallet address QR code" style={{ width: '62%', height: '62%', imageRendering: 'pixelated' }} />}
        </div>
        {/* 30 Dec: a member not ID-checked only shows the QR to scan; the address is not shown or copied. */}
        {(leader || checked) && <AddressCopy addr={addr} />}
        {needsLine && !addLine.isError && <p style={{ margin: 0, color: C.muted, fontSize: 14 }}>Getting your account ready…</p>}
        {needsLine && addLine.isError && (
          <p style={{ margin: 0, color: C.coral, fontSize: 14 }}>Your account cannot take USDC yet. Ask your union to top up your XLM, then open this again.</p>
        )}
      </section>
      <NoteBar>{note || (checked
        ? 'Your account. Anyone can send you USDC here, from any wallet or exchange on Stellar. Your union scans it to give you nIN and vouchers.'
        : 'Your wallet address. The union uses it to give you nIN and vouchers.')}</NoteBar>
    </MapCard>
  );
}

/** The short address with Copy (A1a), under the QR in its card; also on the help QR. */
export function AddressCopy({ addr }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(addr); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* no clipboard */ }
  };
  return (
    <button type="button" onClick={copy} disabled={!addr} style={{ width: '100%', height: 44, border: 0, borderRadius: R.button, background: C.raised, color: C.text,
      fontFamily: 'inherit', fontSize: 14, fontWeight: 700, padding: '0 24px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer' }}>
      <span style={{ fontWeight: 400, color: C.muted }}>{short(addr)}</span>
      <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={C.text} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="9" width="12" height="12" rx="2" /><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1" /></svg>
        {copied ? 'Copied' : 'Copy'}
      </span>
    </button>
  );
}

export const qrCard = { background: C.ink, borderRadius: 24, boxShadow: SHADOW, padding: 22, boxSizing: 'border-box',
  display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 };
