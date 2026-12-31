// Leader OTP (executive decision 24 Nov): instead of the member's help QR, Nila texts a 6-digit code to the member's
// number on record (the number the member's own phone confirmed); the member reads it out, the leader types it, signs,
// and the node adds the union's SMS key: nila-account start_session_by_sms opens the same 5-minute session as the QR.
// The node is needed for this path; the help QR stays the path without it.
import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import DeskCard from '../shell/DeskCard';
import { C } from '../shell/tokens';
import { muted } from '../plan/ui';
import { useKeypadClient, useKeypadMembers } from '../keypad/hooks';
import { useNilaSigner } from '../wallet/signer';
import { setSession } from '../stellar/session';
import { useUnionInfo } from '../shell/SettingsParts';
import { usePlanClient } from '../plan/hooks';
import { useUnionMembers } from '../leader/unionMembers';
import CodeBoxes from '../shell/CodeBoxes';
import { InfoFooter } from '../plan/ActivePlan';

const hex = (h) => Uint8Array.from(h.match(/../g), (x) => parseInt(x, 16));
const b64 = (sig) => btoa(String.fromCharCode(...new Uint8Array(sig)));

/** Where a code can go: a keypad member whose phone is set up (number confirmed by the SMS link), else (24 Nov) a
 *  smartphone member whose own login kept its number. { id, last4 }, null (then only the QR) or undefined (asking). */
export function useOtpMember(member) {
  const list = useKeypadMembers();
  const api = useKeypadClient();
  const row = member ? (list.data || []).find((m) => m.account === member && m.device) : null;
  const byAccount = useQuery({ queryKey: ['oracle', 'otpTarget', member], enabled: !!api && !!member && list.isFetched && !row,
    queryFn: () => api.otpTarget(member).catch(() => null), staleTime: 60_000 });
  if (!member) return null;
  // 11 Dec: an SMS-only member has no QR at all: her code is the only way (`sms`).
  if (row) return { id: row.id, last4: String(row.phone || '').slice(-4), sms: row.phone_type === 'sms' };
  if (!list.isFetched || byAccount.isLoading) return undefined;   // still asking
  return byAccount.data ? { id: member, last4: byAccount.data.last4 } : null;
}

/** The union's members to pick from when the scanner does not know the member (24 Nov), searched by name or land. */
export function PickMember({ onBack, onPick }) {
  const api = usePlanClient();
  const members = useUnionMembers(api);
  const [q, setQ] = useState('');
  const list = (members.data || []).filter((m) => m.address && (!q || m.label.toLowerCase().includes(q.toLowerCase())));
  return (
    <DeskCard title="Pick the member" onBack={onBack}>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name or land" aria-label="Name or land" style={search} />
      {members.isLoading && <p style={muted}>…</p>}
      {list.map((m) => (
        <button key={m.key} type="button" onClick={() => onPick(m)} style={{ ...link, textDecoration: 'none', color: C.text, textAlign: 'left', fontSize: 16 }}>{m.label}</button>
      ))}
    </DeskCard>
  );
}

/** No QR and the member not known yet (24 Nov): pick the member, then the code. `onStarted(account)`. */
export function OtpByPick({ onBack, onStarted }) {
  const [picked, setPicked] = useState();
  const row = useOtpMember(picked?.address);
  if (!picked) return <PickMember onBack={onBack} onPick={setPicked} />;
  if (row === undefined) return <DeskCard title="Code from the member" onBack={() => setPicked(undefined)}><p style={muted}>…</p></DeskCard>;
  return <OtpHelp row={row} member={picked.address} onBack={() => setPicked(undefined)} onStarted={onStarted} />;
}

// 25 Nov: the code goes out as soon as the leader taps "No QR? Send a code…" under the camera; this screen is the
// SMS-only member's code screen (Add a member): the line, the code, the button, Send a new code.
const sentFor = new Map();   // member id → time of the automatic send (React may mount twice; one SMS a tap)

export default function OtpHelp({ row, member, onBack, onStarted }) {
  if (!row) return <DeskCard title="Code from the member" onBack={onBack}><p style={{ color: C.coral }}>The member's phone is not set up yet: use the member's QR.</p></DeskCard>;
  return <DeskCard title="Code from the member" onBack={onBack}><OtpFields row={row} member={member} onStarted={onStarted} /></DeskCard>;
}

/** The code's line, field and button, without a card (11 Dec: also inline on the crop agreement screen). The code goes
 *  out when it shows. */
// 11 Dec: its messages (wrong code, expired) go to the info bar above the bottom bar, never into the card: `onError`
// hands them to the screen's own bar (the crop agreement screen's notes); without it this shows its own bar.
export function OtpFields({ row, member, onStarted, action = 'Act for the member', onError }) {
  const api = useKeypadClient();
  const leaderName = useUnionInfo()?.rep;
  const s = useNilaSigner();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState();
  // Plan 057: the node writes a time as <t:unix>; shown in this phone's clock.
  const local = (m) => (typeof m === 'string' ? m.replace(/<t:(\d+)>/g, (_x, t) => new Date(Number(t) * 1000)
    .toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })) : m);
  const say = (m) => (onError ? onError(local(m)) : setError(local(m)));
  const run = async (f) => { setBusy(true); say(undefined); try { await f(); } catch (e) { say(e.message); } finally { setBusy(false); } };
  const send = () => run(async () => { await api.otpSend(row.id, leaderName); setCode(''); });
  useEffect(() => {
    if (!row || !api) return;
    if (Date.now() - (sentFor.get(row.id) || 0) < 60_000) return;
    sentFor.set(row.id, Date.now());
    send();
  }, [row?.id, api]); // eslint-disable-line react-hooks/exhaustive-deps
  const open = () => run(async () => {
    // 29 Dec: the node did not answer (or failed) while checking a right code: the code is still "sent" on the node,
    // so the same code works; the raw "Failed to fetch" / "…: 504" made the leader send a new one.
    const { hash } = await api.otpCheck(row.id, code).catch((e) => {
      if (!e.status || e.status >= 500) throw new Error(`Nila did not answer. Tap "${action}" again: the same code still works.`);
      throw e;
    });
    await api.otpSign(row.id, b64(await s.signHash(hex(hash))));
    setSession(member, Math.floor(Date.now() / 1000) + 300);
    onStarted(member);
  });
  const { last4 } = row;
  return (
    <>
      <p style={muted}>Nila sent a 6-digit code to the number ending {last4}.</p>
      <CodeBoxes value={code} onChange={setCode} />
      <button type="button" disabled={busy || code.length !== 6} onClick={open} style={{ ...btn, ...(busy || code.length !== 6 ? off : {}) }}>{busy ? 'One moment…' : action}</button>
      <button type="button" disabled={busy} onClick={send} style={link}>Send a new code</button>
      {error && <InfoFooter tone="warn" text={error} onClose={() => setError(undefined)} />}
    </>
  );
}

const btn = { minHeight: 48, borderRadius: 9999, border: 0, background: C.accent, color: C.ink, fontWeight: 700, fontSize: 16, width: '100%' };
// 11 Dec: the button looks off until the 6 digits are in (it was disabled, but looked the same).
const off = { background: C.raised, color: C.muted, cursor: 'default' };
// The design book's text input (Comp11): 44 high, radius 12, raised, no border.
const search = { height: 44, borderRadius: 12, border: 0, background: C.raised, color: C.text, fontSize: 16, padding: '0 14px',
  width: '100%', boxSizing: 'border-box', outline: 'none' };
const link = { minHeight: 44, border: 0, background: 'none', color: C.muted, fontSize: 14, width: '100%', textDecoration: 'underline' };
