// Plan 058 (14 Dec): machine work for a member who cannot show a voucher code (an SMS-key member: no app; later an
// assist-mode member). The owner finds the member (her printed paper's QR, or the union's list), picks her crop
// agreement and the acres done, and Nila texts the member a code naming the acres. The member reads it out; the owner
// types it, signs, and the node adds the union's SMS key: nila-account grant_claim lets this owner make this one claim
// (this voucher, at most these units, 10 minutes). Then the owner claims with machinery.claim as with a scanned code,
// signing for the member as Owner(<his account>), and Nila texts the member a receipt.
import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNilaSigner } from '../wallet/signer';
import { useStellarConfig } from '../stellar/hooks';
import { readContract, sv } from '../stellar/soroban';
import { accountOfQr } from '../stellar/session';
import { TxScreens, useSorobanTx } from '../stellar/TxStatus';
import { Choice, Primary, muted } from '../plan/ui';
import { C, R } from '../shell/tokens';
import { Card } from '../loan/AssetParts';
import MapCard from '../shell/MapCard';
import CameraView from '../shell/CameraView';
import CodeBoxes from '../shell/CodeBoxes';
import { InfoFooter } from '../plan/ActivePlan';
import { PickMember } from '../loan/OtpHelp';
import { usePlanClient } from '../plan/hooks';
import { claimMaxCenti } from './claim';
import { TRACTOR, acresText, centi, rateForCrop, readRate, saveJob, shareOfToken, ta, typeName, unitsOf } from './hooks';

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

/** An account number from a scanned QR: the printed paper's (the account itself) or a help QR's. */
const accountOfScan = (text) => {
  const t = (text || '').trim();
  if (/^C[A-Z2-7]{55}$/.test(t)) return t;
  return accountOfQr(t);
};

export default function WorkForMember({ machine, onBack }) {
  const s = useNilaSigner();
  const { data: cfg } = useStellarConfig();
  const api = usePlanClient();
  const tx = useSorobanTx();
  const [member, setMember] = useState();          // { address, label }
  const [picking, setPicking] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [voucher, setVoucher] = useState();
  const [price, setPrice] = useState();            // { price, tractor, max }
  const [acres, setAcres] = useState(0);
  const [sent, setSent] = useState();              // { last4 }
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState();
  const vouchers = useMemberVouchers(member?.address);
  const run = async (f) => { setBusy(true); setMsg(undefined); try { await f(); } catch (e) { setMsg({ tone: 'warn', text: e.message }); } finally { setBusy(false); } };

  // The price of an acre of this machine on her crop against the tractor's, read when a crop agreement is picked.
  useEffect(() => {
    if (!voucher || !cfg) return;
    let live = true;
    run(async () => {
      const [p, tr] = await Promise.all([rateForCrop(cfg, machine.machine_type, voucher.family), readRate(cfg, TRACTOR)]);
      const maxCenti = claimMaxCenti({ signed: voucher.units - voucher.used, units: voucher.units, used: voucher.used, price: p?.total,
        tractor: tr?.total, centiAcres: voucher.centiAcres, acresPerWeek: machine.acres_per_week, usedCenti: Math.round(machine.usedThisWeek * 100) });
      if (maxCenti == null) throw new Error('Could not read the union\'s machine prices. Check the internet and try again.');
      if (live) { setPrice({ price: p, tractor: tr.total, max: maxCenti / 100 }); setAcres(maxCenti / 100); }
    });
    return () => { live = false; };
  }, [voucher?.token, cfg]); // eslint-disable-line react-hooks/exhaustive-deps

  const units = price ? unitsOf(acres, price.price.total, price.tractor) : 0;
  const body = () => ({ member: member.address, machine_id: Number(machine.id), token: voucher.token, max_units: units, acres: centi(acres) });
  const sendCode = () => run(async () => {
    const out = await api.claimCode(body());
    setSent(out); setCode('');
    setMsg({ tone: 'ok', text: `Code sent to the member's phone ending ${out.last4}.` });
  });
  const claim = () => run(async () => {
    const { hash } = await api.claimCheck(member.address, code);
    await api.claimSign(member.address, b64(await s.signHash(hexBytes(hash))));
    const out = await tx.run({
      label: `Claim ${acresText(acres)}`, rows: [['Member', member.label || member.address.slice(0, 6)], ['Acres worked', acresText(acres)],
        ['Machine', typeName(machine.machine_type)], ['Uses', `${ta(units)} tractor acres`]],
      contractName: 'machinery', fn: 'claim', session: member.address, sessionKind: 'Owner',
      args: [sv.address(s.stellarAddress), sv.u64(machine.id), sv.address(cfg.union), sv.bytes32(voucher.token), sv.u32(units), sv.u32(centi(acres))],
      invalidate: [['stellar', 'machine'], ['stellar', 'dues'], ['stellar', 'account'], ['stellar', 'memberVouchers']],
    });
    if (!out) return;
    const [prepay, pending] = Array.isArray(out.result) ? out.result.map((x) => Number(BigInt(x)) / 1e7) : [0, 0];
    saveJob({ owner: s.stellarAddress, token: voucher.token, acres, prepay, pending, ts: Math.floor(Date.now() / 1000) });
    api.claimDone(member.address, out.hash).catch(() => {});   // the receipt SMS; the claim stands without it
  });

  if (tx.status !== 'idle') return <TxScreens tx={tx} onClose={() => { tx.reset(); onBack(); }} onRetry={() => tx.retry()} />;
  const bar = msg ? <InfoFooter tone={msg.tone} text={msg.text} onClose={() => setMsg(undefined)} /> : null;

  if (picking) return <PickMember onBack={() => setPicking(false)} onPick={(m) => { setPicking(false); setMember({ address: m.address, label: m.label }); }} />;
  if (!member) {
    return (
      <Page title="Find the member" onBack={onBack} bar={bar}>
        {scanning ? (
          <>
            <CameraView mode="qr" onText={(t) => {
              const a = accountOfScan(t);
              if (!a) { setMsg({ tone: 'warn', text: 'This QR is not a member\'s account.' }); return; }
              setScanning(false); setMember({ address: a });
            }} />
            <button type="button" onClick={() => setScanning(false)} style={link}>Cancel</button>
          </>
        ) : (
          <>
            <Primary onClick={() => setScanning(true)}>Scan the member's paper</Primary>
            <button type="button" onClick={() => setPicking(true)} style={sec}>Search the members</button>
          </>
        )}
      </Page>
    );
  }
  if (!voucher) {
    return (
      <Page title="Crop agreement" onBack={() => setMember(undefined)} bar={bar}>
        {vouchers.isLoading && <p style={muted}>…</p>}
        {vouchers.data?.length === 0 && <p style={muted}>This member has no machine vouchers left.</p>}
        {vouchers.data?.map((v) => (
          <Choice key={v.token} sub={`${ta(v.units - v.used)} tractor acres left`} onClick={() => setVoucher(v)}>
            {v.centiAcres > 0 ? `Crop agreement, ${acresText(v.centiAcres / 100)}` : 'Crop agreement'}
          </Choice>
        ))}
      </Page>
    );
  }
  if (!sent) {
    const b = { width: 44, height: 44, borderRadius: R.button, border: 0, background: C.raised, color: C.text, fontSize: 20, fontWeight: 700 };
    return (
      <Page title="Acres done" onBack={() => { setVoucher(undefined); setPrice(undefined); }} bar={bar}>
        {!price ? <p style={muted}>…</p> : (
          <>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 12, margin: '12px 0' }}>
              <button type="button" aria-label="Less" style={b} onClick={() => setAcres(Math.max(Math.min(0.01, price.max), Math.round((acres - 0.1) * 100) / 100))}>−</button>
              <span style={{ minWidth: 96, textAlign: 'center', fontWeight: 700, fontSize: 20 }}>{acresText(acres)}</span>
              <button type="button" aria-label="More" style={b} onClick={() => setAcres(Math.min(price.max, Math.round((acres + 0.1) * 100) / 100))}>+</button>
            </div>
            <p style={{ ...muted, textAlign: 'center', margin: 0 }}>Up to {acresText(price.max)}</p>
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

const sec = { height: 44, borderRadius: R.button, border: 0, background: C.raised, color: C.text, fontFamily: 'inherit', fontSize: 14, fontWeight: 700, cursor: 'pointer' };
const link = { minHeight: 44, border: 0, background: 'none', color: C.muted, fontSize: 14, width: '100%', textDecoration: 'underline' };
