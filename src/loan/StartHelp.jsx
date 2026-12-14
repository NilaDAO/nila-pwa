// The leader scans a member's QR: an assist-mode member's help QR (executive decision 26 Oct) starts the
// 5-minute session on the member's account (nila-account start_session, the member's signed QR as its authorization).
// `member`: when the leader is on that member already (G2, L11), a QR of anyone else is refused. `onStarted(member)`.
// `onDesk(text)` (Tasks, 4 Nov): a machine owner's signed nIN cash-out QR (NILA:N) goes there instead.
import { useState } from 'react';
import CameraView from '../shell/CameraView';
import { readSessionQr, setSession } from '../stellar/session';
import { PendingScreen, TxScreens, useSorobanTx } from '../stellar/TxStatus';
import { C } from '../shell/tokens';
import DeskCard from '../shell/DeskCard';
import { muted } from '../plan/ui';
import { InfoFooter } from '../plan/ActivePlan';
import { isDeskCode } from './deskCode';
import { ensureKeypadAccount, useStellarConfig } from '../stellar/hooks';
import { useNilaSigner } from '../wallet/signer';
import OtpHelp, { OtpByPick, useOtpMember } from './OtpHelp';

/** title (13 Nov): the task only ("Join the union"); the land's name is already on the screen behind it. */
/** `onPair(account)` (sign later, plan 050): `member` is a new member's keyless placeholder; her QR carries her new
 *  account, which is made and joined here and then paired with the holding address on the node. */
export default function StartHelp({ member, label, title, onBack, onStarted, onDesk, onPair, qrOnly }) {
  const tx = useSorobanTx();
  const s = useNilaSigner();
  const { data: cfg } = useStellarConfig();
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState();
  const [tries, setTries] = useState(0);
  // Leader OTP (24 Nov): for a known member whose phone is set up, a code instead of the QR.
  // Never for Join the union (qrOnly): set_union needs the member's own key; a session cannot reach the account.
  const otpRow = useOtpMember(onPair || qrOnly ? null : member);
  const [otp, setOtp] = useState(false);
  const read = async (t) => {
    // His signed nIN cash-out QR (NILA:N, executive decision 4 Nov): no session; HandOver (CashOut.jsx) reads it.
    if (onDesk && isDeskCode(t)) { onDesk(t); return; }
    // A self-mode member shows the plain account address (31 Oct): it opens the member (invest, repay: the leader signs
    // alone); a task that needs the member's consent is done on the member's own phone.
    const plain = (t || '').trim().replace(/^.*?([GC][A-Z2-7]{55}).*$/s, '$1');
    if (/^[GC][A-Z2-7]{55}$/.test(plain) && !/^NILA:/i.test((t || '').trim())) {
      if (member && plain !== member) { setError("This is another member's QR."); setTries((x) => x + 1); return; }
      if (member) { setError('This member uses the app in self mode: the member does this on their own phone.'); setTries((x) => x + 1); return; }
      onStarted(plain);
      return;
    }
    let q;
    try { q = readSessionQr(t); } catch (e) { setError(e.message); setTries((x) => x + 1); return; }
    if (member && q.member !== member && !onPair) { setError("This is another member's QR."); setTries((x) => x + 1); return; }
    setError(undefined);
    if (q.join) {
      // A keypad whose account names no union yet (kind 4, 3 Nov), or a smartphone's (kind 5, 4 Nov): this app makes her
      // account and submits her signed set_union from the QR itself (this leader's own XLM pays the fee), so it needs no
      // node.
      setJoining(true);
      try { await ensureKeypadAccount(cfg, s, { account: q.member, first_signer: q.join.signer, set_union: q.join }); }
      catch (e) { console.error('[help] account not made or union not set', e); setError('Could not join her account to the union. Try again.'); setTries((x) => x + 1); return; }
      finally { setJoining(false); }
    }
    if (onPair) {
      setJoining(true);
      try { await onPair(q.member); }
      catch (e) { setError(e.message); setTries((x) => x + 1); return; }
      finally { setJoining(false); }
    }
    const out = await tx.run({ label: `Act for ${label || 'the member'}`, rows: [['For', '5 minutes']], contractName: q.member, fn: 'start_session',
      args: q.args, auth: [q.entry], invalidate: [] });
    if (out) { setSession(q.member, Number(out.result || 0) || Math.floor(Date.now() / 1000) + 300); tx.reset(); onStarted(q.member); }
  };
  if (joining) return <PendingScreen label="Joining the union" rows={label ? [['Member', label]] : []} />;
  if (tx.status !== 'idle') return <TxScreens tx={tx} onClose={() => tx.reset()} onRetry={() => tx.retry()} />;
  // A scanner that does not know the member yet (Tasks, Give back vouchers): the leader picks the member first.
  if (otp && !member) return <OtpByPick onBack={() => setOtp(false)} onStarted={onStarted} />;
  if (otp && otpRow) return <OtpHelp row={otpRow} member={member} onBack={() => setOtp(false)} onStarted={onStarted} />;
  // 11 Dec: an SMS-only member never shows a QR: the code goes out at once, on this screen (no camera).
  if (member && otpRow?.sms) return <OtpHelp row={otpRow} member={member} onBack={onBack} onStarted={onStarted} />;
  if (member && otpRow === undefined) return <DeskCard title={title || "Scan the member's QR"} onBack={onBack}><p style={muted}>…</p></DeskCard>;
  return (
    <DeskCard title={title || "Scan the member's QR"} onBack={onBack}>
      <CameraView key={tries} mode="qr" onText={read} />
      {/* 14 Dec: the hint and any message in the info bar, not in the card. */}
      <InfoFooter tone={error ? 'warn' : undefined} text={error || "Scan the QR on the member's phone. With a help QR you can then act for the member for 5 minutes."} />
      {!member && !onPair && !qrOnly && <button type="button" onClick={() => setOtp(true)} style={{ minHeight: 44, border: 0, background: 'none', color: C.muted, fontSize: 14, width: '100%', textDecoration: 'underline' }}>No QR? Pick the member and send a code</button>}
      {member && otpRow && <button type="button" onClick={() => setOtp(true)} style={{ minHeight: 44, border: 0, background: 'none', color: C.muted, fontSize: 14, width: '100%', textDecoration: 'underline' }}>No QR? Send a code to the member's phone</button>}
    </DeskCard>
  );
}
