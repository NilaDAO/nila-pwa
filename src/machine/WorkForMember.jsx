// Plan 058 (14 Dec): Start work, machine work for a member who cannot show a voucher code (an SMS-key member: no app;
// an assist-mode member: offline phone). Self-mode members keep Make code / Scan a voucher code. The owner finds the
// member by the phone number on record (the node answers only the account), the printed paper's QR, or the member's
// help QR (its session, signed by her own key, is her consent in assist mode). The crop agreement's acres and the
// vouchers they use are suggested; the owner confirms and Nila texts the member one code naming the acres. The member
// reads it out; the owner types it, signs, and the node adds the union's SMS key: nila-account grant_claim lets this
// owner make this one claim (this voucher, at most these units, 10 minutes). Then machinery.claim, signed for the
// member as Owner(<his account>). One SMS, no receipt.
import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNilaSigner } from '../wallet/signer';
import { useStellarConfig } from '../stellar/hooks';
import { readContract, sv } from '../stellar/soroban';
import { isSessionQr, readSessionQr, setSession } from '../stellar/session';
import { TxScreens, useSorobanTx } from '../stellar/TxStatus';
import { Choice, Primary, muted } from '../plan/ui';
import { C, R } from '../shell/tokens';
import { Card, KV } from '../loan/AssetParts';
import MapCard from '../shell/MapCard';
import CameraView from '../shell/CameraView';
import CodeBoxes from '../shell/CodeBoxes';
import PhoneField, { phoneOk, phoneValue } from '../register/PhoneField';
import { InfoFooter } from '../plan/ActivePlan';
import { usePlanClient } from '../plan/hooks';
import { claimMaxCenti } from './claim';
import Costs from './Costs';
import { TRACTOR, acresText, centi, isPump, rateForCrop, readRate, saveJob, shareOfToken, ta, typeName, unitsOf, useUnionSplit, wateringsText, workText } from './hooks';

const hexBytes = (h) => Uint8Array.from(h.match(/../g), (x) => parseInt(x, 16));
const b64 = (sig) => btoa(String.fromCharCode(...new Uint8Array(sig)));
const hexOf = (id) => Buffer.from(id).toString('hex');

function Page({ title, onBack, children, bar }) {
  return (
    <MapCard header={{ title, onBack }} style={{ padding: '0 8px', display: 'flex', flexDirection: 'column', gap: 24 }}>
      <Card label={title} style={{ gap: 12 }}>{children}</Card>
      {bar}
    </MapCard>
  );
}

/** The member's open crop agreements with machine vouchers left (fund_core.loans_of, machinery.voucher). */
function useMemberVouchers(member) {
  const { data: cfg } = useStellarConfig();
  return useQuery({
    queryKey: ['stellar', 'memberVouchers', cfg?.union, member], enabled: !!cfg?.contracts?.machinery && !!member,
    queryFn: async () => {
      const ids = await readContract(cfg, 'fund_core', 'loans_of', [sv.address(cfg.union), sv.address(member)]);
      const rows = await Promise.all((ids || []).map(async (id) => {
        const token = hexOf(id);
        const v = await readContract(cfg, 'machinery', 'voucher', [sv.address(cfg.union), sv.bytes32(token)]).catch(() => null);
        if (!v || v.void || v.member !== member || Number(v.units) <= Number(v.used)) return null;
        return { token, units: Number(v.units), used: Number(v.used), ...shareOfToken(token) };
      }));
      return rows.filter(Boolean);
    },
  });
}


/** 14 Dec: Start work in the machine card: the member's number (with the country field) and Find, or Scan the
 *  member's QR. `onMember({ address, label })` once the node named the member; `onScan()` opens the scanner. */
export function StartWorkFields({ machine, disabled, onMember, onScan }) {
  const api = usePlanClient();
  const [phone, setPhone] = useState('+91');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState();
  const find = async () => {
    setBusy(true); setMsg(undefined);
    try {
      const { member } = await api.memberByPhone(Number(machine.id), phoneValue(phone));
      onMember({ address: member, label: phoneValue(phone) });
    } catch (e) { setMsg(e.message); } finally { setBusy(false); }
  };
  return (
    <>
      <PhoneField id="start-work-phone" value={phone} onChange={setPhone} label="The member's phone number" />
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
        <button type="button" disabled={disabled || busy || !phoneOk(phone)} onClick={find}
          style={{ ...sec, background: C.accent, color: C.ink, opacity: disabled || busy || !phoneOk(phone) ? 0.5 : 1 }}>{busy ? 'One moment…' : 'Find'}</button>
        <button type="button" disabled={disabled} onClick={onScan} style={{ ...sec, opacity: disabled ? 0.5 : 1 }}>Scan QR</button>
      </div>
      {msg ? <InfoFooter tone="warn" text={msg} onClose={() => setMsg(undefined)} />
        : <InfoFooter text="If the member has a smartphone or the printed membership paper, scan the member's QR. If not, enter the member's phone number and tap Find." />}
    </>
  );
}

/** The work after Start work: `start` = { member } (found by number) or {} (the scanner first).
 *  `onVoucherCode(text)`: a self-mode member's own voucher code was scanned; the owner's claim takes it from there. */
export default function WorkForMember({ machine, start = {}, onBack, onVoucherCode }) {
  const s = useNilaSigner();
  const { data: cfg } = useStellarConfig();
  const api = usePlanClient();
  const tx = useSorobanTx();
  const [member, setMember] = useState(start.member);   // { address, label }
  const [voucher, setVoucher] = useState();
  const [price, setPrice] = useState();            // { price, tractor, max }
  const [acres, setAcres] = useState(0);
  const [sent, setSent] = useState();              // { last4 }
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState();
  const vouchers = useMemberVouchers(member?.address);
  const split = useUnionSplit().data;
  // One crop agreement: picked at once.
  useEffect(() => { if (!voucher && vouchers.data?.length === 1) setVoucher(vouchers.data[0]); }, [vouchers.data]); // eslint-disable-line react-hooks/exhaustive-deps
  const run = async (f) => { setBusy(true); setMsg(undefined); try { await f(); } catch (e) { setMsg({ tone: 'warn', text: e.message }); } finally { setBusy(false); } };

  // The pump (17 Dec): acres watered, no area cap, steps of one watering of the crop agreement's area.
  const pump = isPump(machine.machine_type);
  const area = voucher?.centiAcres > 0 ? voucher.centiAcres / 100 : 0;
  const step = pump ? (area || 1) : 0.1;
  // The price of an acre of this machine on her crop against the tractor's, read when a crop agreement is picked.
  useEffect(() => {
    if (!voucher || !cfg) return;
    let live = true;
    run(async () => {
      const [p, tr] = await Promise.all([rateForCrop(cfg, machine.machine_type, voucher.family), readRate(cfg, TRACTOR)]);
      const maxCenti = claimMaxCenti({ signed: voucher.units - voucher.used, units: voucher.units, used: voucher.used, price: p?.total,
        tractor: tr?.total, centiAcres: pump ? 0 : voucher.centiAcres, acresPerWeek: machine.acres_per_week, usedCenti: Math.round(machine.usedThisWeek * 100) });
      if (maxCenti == null) throw new Error('Could not read the union\'s machine prices. Check the internet and try again.');
      // A pump starts at one watering of the area (17 Dec); other machines at the area.
      if (live) { setPrice({ price: p, tractor: tr.total, max: maxCenti / 100 }); setAcres(pump ? Math.min(maxCenti / 100, step) : maxCenti / 100); }
    });
    return () => { live = false; };
  }, [voucher?.token, cfg]); // eslint-disable-line react-hooks/exhaustive-deps

  const units = price ? unitsOf(acres, price.price.total, price.tractor) : 0;
  const body = () => ({ member: member.address, machine_id: Number(machine.id), token: voucher.token, max_units: units, acres: centi(acres) });
  // The printed paper's QR (the account itself) or the member's help QR: its session is sent (this phone's XLM pays),
  // which is the member's consent for the code in assist mode.
  const scanned = (t) => run(async () => {
    const text = (t || '').trim();
    // 14 Dec: one scanner. A self-mode member's voucher code goes to the claim as it is (no SMS).
    if (/^NILA:V:/i.test(text)) { onVoucherCode(text); return; }
    if (/^G[A-Z2-7]{55}$/.test(text)) throw new Error('This member uses the app: ask the member for a code under Machine vouchers.');
    if (/^C[A-Z2-7]{55}$/.test(text)) { setMember({ address: text }); return; }
    if (!isSessionQr(text)) throw new Error('This QR is not a member\'s account.');
    const q = readSessionQr(text);
    const out = await tx.run({ label: 'Open the member\'s account', rows: [['For', '5 minutes']], contractName: q.member, fn: 'start_session',
      args: q.args, auth: [q.entry], invalidate: [] });
    if (!out) return;
    setSession(q.member, Number(out.result || 0) || Math.floor(Date.now() / 1000) + 300);
    tx.reset();
    setMember({ address: q.member });
  });
  const sendCode = () => run(async () => {
    const out = await api.claimCode(body());
    setSent(out); setCode('');
    setMsg({ tone: 'ok', text: `Code sent to the member's phone ending ${out.last4}.` });
  });
  const claim = () => run(async () => {
    const { hash } = await api.claimCheck(member.address, code);
    await api.claimSign(member.address, b64(await s.signHash(hexBytes(hash))));
    const out = await tx.run({
      label: `Claim ${workText(machine.machine_type, acres)}`, rows: [['Member', member.label || member.address.slice(0, 6)], [pump ? 'Acres watered' : 'Acres worked', acresText(acres)],
        ['Machine', typeName(machine.machine_type)], ['Uses', `${ta(units)} tractor acres`]],
      contractName: 'machinery', fn: 'claim', session: member.address, sessionKind: 'Owner',
      args: [sv.address(s.stellarAddress), sv.u64(machine.id), sv.address(cfg.union), sv.bytes32(voucher.token), sv.u32(units), sv.u32(centi(acres))],
      invalidate: [['stellar', 'machine'], ['stellar', 'dues'], ['stellar', 'account'], ['stellar', 'memberVouchers']],
    });
    if (!out) return;
    const [prepay, pending] = Array.isArray(out.result) ? out.result.map((x) => Number(BigInt(x)) / 1e7) : [0, 0];
    saveJob({ owner: s.stellarAddress, token: voucher.token, acres, prepay, pending, ts: Math.floor(Date.now() / 1000) });
  });

  if (tx.status !== 'idle') return <TxScreens tx={tx} onClose={() => { tx.reset(); onBack(); }} onRetry={() => tx.retry()} />;
  const bar = msg ? <InfoFooter tone={msg.tone} text={msg.text} onClose={() => setMsg(undefined)} /> : null;

  if (!member) {
    return (
      <Page title="Scan the member's QR" onBack={onBack} bar={bar}>
        <CameraView key={msg?.text || ''} mode="qr" onText={scanned} />
      </Page>
    );
  }
  if (!voucher) {
    return (
      <Page title="Crop agreement" onBack={onBack} bar={bar}>
        {vouchers.isLoading && <p style={muted}>…</p>}
        {vouchers.data?.length === 0 && <p style={muted}>This member has no machine vouchers left.</p>}
        {vouchers.data?.map((v) => (
          <Choice key={v.token} sub={`${ta(v.units - v.used)} vouchers left`} onClick={() => setVoucher(v)}>
            {v.centiAcres > 0 ? `Crop agreement, ${acresText(v.centiAcres / 100)}` : 'Crop agreement'}
          </Choice>
        ))}
      </Page>
    );
  }
  if (!sent) {
    const b = { width: 44, height: 44, borderRadius: R.button, border: 0, background: C.raised, color: C.text, fontSize: 20, fontWeight: 700 };
    return (
      <Page title="Confirm the work" onBack={() => { if (vouchers.data?.length === 1) onBack(); else { setVoucher(undefined); setPrice(undefined); } }} bar={bar}>
        {!price ? <p style={muted}>…</p> : (
          <>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 12, margin: '12px 0' }}>
              <button type="button" aria-label="Less" style={b} onClick={() => setAcres(Math.max(Math.min(pump ? step : 0.01, price.max), Math.round((acres - step) * 100) / 100))}>−</button>
              <span style={{ minWidth: 96, textAlign: 'center', fontWeight: 700, fontSize: 20 }}>{acreWord(acres)}{pump ? ' watered' : ''}</span>
              <button type="button" aria-label="More" style={b} onClick={() => setAcres(Math.min(price.max, Math.round((acres + step) * 100) / 100))}>+</button>
            </div>
            {pump && area > 0 && <p style={{ ...muted, textAlign: 'center', margin: 0 }}>{wateringsText(acres, area)}</p>}
            {/* 14 Dec: the work as a table, then the cost list with the owner's prepaid / postpaid parts and total. */}
            <KV k="Crop agreement" v={acreWord(voucher.centiAcres / 100)} />
            <KV k="Machine" v={pump ? typeName(machine.machine_type) : `${typeName(machine.machine_type)}, one pass`} />
            <KV k="Vouchers used" v={`${ta(units)} tractor acres`} />
            <div style={{ height: 1, background: C.raised }} />
            {price.price?.parts && <Costs parts={price.price.parts} acres={acres} split={split} />}
            <Primary disabled={busy || price.max <= 0 || acres <= 0} onClick={sendCode}>{busy ? 'One moment…' : 'Send the code'}</Primary>
          </>
        )}
      </Page>
    );
  }
  return (
    <Page title="Code from the member" onBack={() => setSent(undefined)} bar={bar}>
      <CodeBoxes value={code} onChange={setCode} />
      <Primary disabled={busy || code.length !== 6 || !tx.ready} onClick={claim}>{busy ? 'One moment…' : 'Claim'}</Primary>
      <button type="button" disabled={busy} onClick={sendCode} style={link}>Send a new code</button>
    </Page>
  );
}

const acreWord = (a) => { const n = Math.round(Number(a || 0) * 100) / 100; return `${n} ${n === 1 ? 'acre' : 'acres'}`; };
const sec = { height: 44, borderRadius: R.button, border: 0, background: C.raised, color: C.text, fontFamily: 'inherit', fontSize: 14, fontWeight: 700, cursor: 'pointer' };
const link = { minHeight: 44, border: 0, background: 'none', color: C.muted, fontSize: 14, width: '100%', textDecoration: 'underline' };
