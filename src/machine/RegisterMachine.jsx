// L13 register a machine (board LeaderMachineRegister), executive decision 17 Oct: the leader, at the
// owner's farm, picks the owner (her wallet), the machine type (the union's rate table, machinery.rate),
// takes 8 photos at 45° and the hours a week; the node stores the photos and returns their hash (O13,
// POST /machines/photos); the leader signs machinery.register_machine (fee paid by the node). The machine is
// available from its registration: no owner confirmation (executive decision 3 Nov, N9 removed). The owner must
// hold a land title in the union (the contract checks it).
// 14 Dec (executive decision): the machine agreement before the registration. The leader picks the owner, prints the
// agreement (filled in, with the photos' hash), the owner, driver and leader sign it on paper, the leader photographs
// the signed paper; that photo stays on the phone (saved to it at the registration), only its hash goes to the node,
// and the hash on-chain covers the photos and the agreement (machines/photos.py v2). No agreement, no registration.
// DESIGN GAPs: the owner is her wallet QR or her help QR (NILA:S:, only its account is read; no session
// starts), scanned as the last step (no member names on the node; 22 Oct); no "Show QR to <owner>" step;
// the price rows show the union's rate parts as set on-chain (read-only).
import { useEffect, useMemo, useState } from 'react';
import { useNilaSigner } from '../wallet/signer';
import { useStellarConfig } from '../stellar/hooks';
import { readContract, sv } from '../stellar/soroban';
import { TxScreens, useSorobanTx } from '../stellar/TxStatus';
import { usePlanClient } from '../plan/hooks';
import { Primary, inr, muted } from '../plan/ui';
import { C, FONT, R } from '../shell/tokens';
import { Card, CardTitle } from '../loan/AssetParts';
import CameraView from '../shell/CameraView';
import { PARTS, useRates } from './hooks';
import MapCard from '../shell/MapCard';
import { accountFromQr } from '../leader/unionMembers';
import { accountOfQr } from '../stellar/session';
import { printPaper } from '../print/printPaper';
import { useUnionInfo } from '../shell/SettingsParts';

// Walk order (machines/photos.py LABELS): Front first, then round. Grid: 3×3 with the machine in the middle.
const WALK = ['Front', 'Front right', 'Right', 'Back right', 'Back', 'Back left', 'Left', 'Front left'];
const GRID = ['Front left', 'Front', 'Front right', 'Left', null, 'Right', 'Back left', 'Back', 'Back right'];
// A member's account (26 Oct: smart accounts are C…; plain keys G…).
const isAccount = (a) => /^[GC][A-Z2-7]{55}$/.test(a || '');
const MAX_SIDE = 1280;
const svg = (d, color, size = 20) => <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{d}</svg>;
const CheckMark = ({ color = C.accent }) => svg(<path d="M20 6 9 17l-5-5" />, color);
const CameraMark = () => svg(<><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3z" /><circle cx="12" cy="13" r="3" /></>, C.muted);
const TractorMark = () => svg(<path d="M4 17a3 3 0 1 0 6 0a3 3 0 1 0-6 0M16 18a2 2 0 1 0 4 0a2 2 0 1 0-4 0M10 17h6M4 14V7h7l2 5h6v4M8 7V4" />, C.ink, 28);

const hex = (buf) => Array.from(new Uint8Array(buf), (x) => x.toString(16).padStart(2, '0')).join('');
const bytesOf = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
const sha = async (bytes) => new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
/** The photo set's hash as the node makes it (machines/photos.py: sha256("nila-machine-photos-v1" || sha256 each)). */
async function setHash(shots) {
  const parts = [new TextEncoder().encode('nila-machine-photos-v1'), ...(await Promise.all(shots.map((p) => sha(bytesOf(p.data_b64)))))];
  const all = new Uint8Array(parts.reduce((n, x) => n + x.length, 0));
  let at = 0; for (const x of parts) { all.set(x, at); at += x.length; }
  return hex(await sha(all));
}

/** A photo shrunk to at most 1280 px, as JPEG bytes (base64 for the upload). */
async function shrink(file) {
  const img = await createImageBitmap(file);
  const k = Math.min(1, MAX_SIDE / Math.max(img.width, img.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(img.width * k); canvas.height = Math.round(img.height * k);
  canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise((res) => canvas.toBlob(res, 'image/jpeg', 0.8));
  const buf = new Uint8Array(await blob.arrayBuffer());
  let bin = ''; for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return { content_type: 'image/jpeg', data_b64: btoa(bin), url: URL.createObjectURL(blob) };
}

export default function RegisterMachine({ onBack, initialOwner = '' }) {
  const s = useNilaSigner();
  const api = usePlanClient();
  const { data: cfg } = useStellarConfig();
  const rates = useRates();
  const tx = useSorobanTx();
  const [scanning, setScanning] = useState(false);
  const [type, setType] = useState();
  const [picking, setPicking] = useState(false);
  const [photos, setPhotos] = useState({});
  const [hours, setHours] = useState(20);   // acres a week (27 Oct)
  const [error, setError] = useState();
  const [busy, setBusy] = useState(false);
  const [shooting, setShooting] = useState();
  const [to, setTo] = useState();
  const [owner, setOwner] = useState(initialOwner);   // 14 Dec: picked before the agreement, not at the registration
  const [printed, setPrinted] = useState('');   // the photo set's hash the printed agreement carries
  const [paper, setPaper] = useState();   // the photo of the signed agreement: { content_type, data_b64, url }
  const [shootingPaper, setShootingPaper] = useState(false);
  const unionInfo = useUnionInfo();
  const rate = useMemo(() => rates.data?.find((r) => r.type === type) || rates.data?.[0], [rates.data, type]);
  const taken = WALK.filter((l) => photos[l]).length;

  // A tap on a cell shows the camera over the grid, the shutter under it (as C6); the shot fills the cell (22 Oct).
  const onPhoto = async (blob) => {
    const label = shooting; setShooting(undefined);
    try { const p = await shrink(blob); setPhotos((x) => ({ ...x, [label]: p })); } catch { setError('That photo could not be read. Take it again.'); }
  };
  // The owner is the last step (executive decision 22 Oct): her wallet QR is scanned at the end and registers at once.
  // The owner first (14 Dec): checked, then the agreement is printed with the owner on it.
  const checkOwner = async (own) => {
      if (!isAccount(own)) throw new Error('That QR is not a member\'s QR. Scan the owner\'s QR.');
      // A machine owner is paid in nIN (prepay and dues), so the owner needs the anchor's identity check first (K1,
      // executive decision 24 Oct), a union machine's leader included.
      if (!(await readContract(cfg, 'fx_pool', 'id_checked', [sv.address(own)]).catch(() => false))) {
        // A keypad member cannot do the identity check (Nila lite has none), so she cannot own a machine (executive
        // decision 4 Nov, G10): her account's signer is a P-256 device key.
        const signer = await readContract(cfg, own, 'signer', []).catch(() => null);
        if (Array.isArray(signer) && String(signer[0]).toUpperCase() === 'P256') {
          throw new Error('A keypad phone cannot own a machine: an owner needs the identity check, which Nila lite does not have. Register it to a smartphone member who passed the identity check, or to yourself as a union machine.');
        }
        throw new Error('The owner\'s identity is not checked yet. A machine owner does the identity check (KYC) first; then register the machine.');
      }
  };
  const pickOwner = async (own) => {
    setError(undefined); setBusy(true);
    try { await checkOwner(own); setBusy(false); setOwner(own); setPrinted(''); setPaper(undefined); } catch (e) { setBusy(false); setError(e.message); }
  };
  const shots = () => WALK.map((l) => ({ content_type: photos[l].content_type, data_b64: photos[l].data_b64 }));
  const printAgreement = async () => {
    const h = await setHash(shots());
    setPrinted(h); setPaper(undefined);
    await printPaper({ title: 'Machine agreement (draft)', subtitle: `${unionInfo.name || 'The union'} and the machine owner`,
      rows: [['Union', unionInfo.name || '—'], ['Machine', rate?.name || '—'], ['Owner account', owner], ['Acres a week', `${hours} ac`],
        ...(rate ? [['Price an acre', inr(rate.total)]] : []), ['Photos (hash)', h]],
      text: ['DRAFT, NOT FOR USE. The agreement text follows once the insurer and counsel have given it.',
        'The owner operates the machine with a licensed driver, keeps it insured, and is responsible for the machine and its driver while working on members\' fields.'],
      signatures: ['Machine owner', 'Driver', 'Union leader', 'Witness'] });
  };
  const onPaper = async (blob) => {
    setShootingPaper(false);
    try { setPaper(await shrink(blob)); } catch { setError('That photo could not be read. Take it again.'); }
  };
  const register = async () => {
    const own = owner;
    setTo(own);
    setError(undefined); setBusy(true);
    try {
      // The printed paper must be for these photos: a retaken photo means a new print.
      await checkOwner(own);
      if ((await setHash(shots())) !== printed) throw new Error('A photo changed after the print. Print the agreement again and sign the new paper.');
      const agreement = hex(await sha(bytesOf(paper.data_b64)));
      const { photos_hash: ph } = await api.machinePhotos(shots(), agreement);
      // The photo of the signed paper stays on this phone: saved to it, named by the machine's hash.
      const a = document.createElement('a'); a.href = paper.url; a.download = `machine-agreement-${ph.slice(0, 12)}.jpg`; a.click();
      setBusy(false);
      await tx.run({
        label: 'Register a machine', rows: [['Machine', rate.name], ['Acres a week', `${hours} ac`], ['Owner', `${own.slice(0, 4)}…${own.slice(-4)}`]],
        contractName: 'machinery', fn: 'register_machine',
        args: [sv.address(s.stellarAddress), sv.address(cfg.union), sv.address(own), sv.u32(rate.type), sv.u32(hours), sv.bytes32(ph)],
        invalidate: [['stellar', 'machines']],
      });
    } catch (e) { setBusy(false); setError(e.message); }
  };
  // Registered: straight back to Assets (executive decision 23 Oct), no success page; registered to herself → Your machine.
  useEffect(() => { if (tx.status === 'success') { tx.reset(); window.location.hash = to === s?.stellarAddress ? '#/machine' : '#/assets'; } }, [tx.status]); // eslint-disable-line react-hooks/exhaustive-deps
  // A map card on the leader's own property (map-centred lane, 23 Oct; was a full page, 22 Oct): header, then the
  // board's cards.
  const page = (title, back, body) => (
    <MapCard header={{ title, onBack: back }} style={{ padding: '0 8px', fontFamily: FONT, color: C.text, display: 'flex', flexDirection: 'column', gap: 24 }}>
      {body}
    </MapCard>
  );
  if (tx.status !== 'idle') return <TxScreens tx={tx} onClose={() => tx.reset()} onRetry={() => tx.retry()} />;
  if (scanning) {
    return page('Register a machine', () => setScanning(false), (
      <Card label="Scan the owner's wallet QR">
        {/* Her wallet QR or her help QR (NILA:S:, 3 Nov): the scan only names the owner, so no session starts. */}
        <CameraView mode="qr" title="Scan the owner's QR" onText={async (t) => {
          setScanning(false);
          const a = accountOfQr(t) || await accountFromQr(cfg, t);
          if (a === null) setError('This is not a Nila account.'); else pickOwner(a);
        }} />
      </Card>
    ));
  }
  const b = { width: 44, height: 44, borderRadius: R.button, border: 0, background: C.raised, color: C.text, fontSize: 20, fontWeight: 700, cursor: 'pointer' };
  const field = { height: 44, borderRadius: R.button, border: 0, background: C.raised, color: C.text, boxSizing: 'border-box', fontFamily: 'inherit', fontSize: 14 };
  const sub = { fontSize: 14, lineHeight: 1.5, color: C.muted };
  return page('Register a machine', onBack, (
    <>
      <Card label="Machine">
        <CardTitle>Machine</CardTitle>
        {rates.isLoading && <span style={sub}>…</span>}
        {rates.data && !rates.data.length && <span style={{ ...sub, color: C.coral }}>The union has set no machine rates yet (union account, set_rate).</span>}
        {/* The machine list opens inside the card under the row (22 Oct), no screen of its own. */}
        {rate && (
          <div style={{ background: C.raised, borderRadius: R.button, overflow: 'hidden' }}>
            <button type="button" aria-expanded={picking} onClick={() => setPicking(!picking)} style={{ ...field, width: '100%', display: 'flex', alignItems: 'center', gap: 8, padding: '0 16px', cursor: 'pointer', textAlign: 'left' }}>
              <span style={{ flexGrow: 1, fontWeight: 700 }}>{rate.name}</span>
              <span style={{ color: C.muted }}>{inr(rate.total)} an acre</span>
              <span style={{ display: 'flex', transform: picking ? 'rotate(180deg)' : 'none' }}>{svg(<path d="m6 9 6 6 6-6" />, C.muted)}</span>
            </button>
            {picking && (rates.data || []).filter((r) => r.type !== rate.type).map((r) => (
              <button key={r.type} type="button" onClick={() => { setType(r.type); setPicking(false); }}
                style={{ ...field, width: '100%', display: 'flex', alignItems: 'center', gap: 8, padding: '0 16px', cursor: 'pointer', textAlign: 'left', borderTop: `1px solid ${C.ink}`, borderRadius: 0 }}>
                <span style={{ flexGrow: 1 }}>{r.name}</span><span style={{ color: C.muted }}>{inr(r.total)} an acre</span>
              </button>
            ))}
          </div>
        )}
      </Card>
      <Card label="Photos" style={{ gap: 12 }}>
        <CardTitle right={<span style={{ fontSize: 14, fontWeight: 700, color: C.gold }}>{taken} of 8</span>}>Photos</CardTitle>
        <span style={sub}>Walk around the machine: one photo every 45°.</span>
        {shooting ? (
          <>
            <CameraView mode="photo" title={shooting} onPhoto={onPhoto} />
            <button type="button" onClick={() => setShooting(undefined)} style={{ border: 0, background: 'none', color: C.muted, fontFamily: 'inherit', fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>Cancel</button>
          </>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
            {GRID.map((l, i) => (l ? (
              <button key={l} type="button" aria-label={`${l}, ${photos[l] ? 'photo taken' : 'take photo'}`} onClick={() => setShooting(l)}
                style={{ aspectRatio: '1.1', borderRadius: R.button, cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6,
                  fontFamily: 'inherit', fontSize: 12, fontWeight: 700,
                  ...(photos[l]
                    ? { border: 0, background: `linear-gradient(rgba(18,18,18,.45), rgba(18,18,18,.45)), center / cover url(${photos[l].url})`, color: C.accent }
                    : { border: `1px dashed ${C.muted}66`, background: 'transparent', color: C.muted }) }}>
                {photos[l] ? <CheckMark /> : <CameraMark />}{l}
              </button>
            ) : (
              <div key={i} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <span style={{ width: 56, height: 56, borderRadius: R.round, background: C.gold, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><TractorMark /></span>
              </div>
            )))}
          </div>
        )}
      </Card>
      {rate && (
        <Card label="Price an acre" style={{ gap: 12 }}>
          <CardTitle right={<span style={{ fontSize: 16, fontWeight: 700 }}>{inr(rate.total)}</span>}>Price an acre</CardTitle>
          <span style={sub}>The current voucher rate</span>
          {PARTS.map(([k, label]) => (
            <div key={k} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, lineHeight: 1.5, fontWeight: 700 }}><span>{label}</span><span>{inr(rate.parts[k])}</span></div>
          ))}
        </Card>
      )}
      <Card label="Acres a week" style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <span style={{ display: 'flex', flexDirection: 'column' }}>
          <span style={{ fontSize: 16, fontWeight: 700, lineHeight: 1.3 }}>Acres a week</span>
          <span style={sub}>Available for jobs</span>
        </span>
        <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button type="button" aria-label="Fewer acres" style={b} onClick={() => setHours(Math.max(1, hours - 1))}>−</button>
          <span style={{ ...field, width: 92, display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 16px', fontSize: 16, fontWeight: 700 }}>{hours}<span style={{ color: C.muted, fontWeight: 400, fontSize: 14 }}>ac</span></span>
          <button type="button" aria-label="More acres" style={b} onClick={() => setHours(Math.min(500, hours + 1))}>+</button>
        </span>
      </Card>
      <Card label="Owner's duties" style={{ gap: 12 }}>
        <CardTitle>Owner's duties</CardTitle>
        {['Drives the machine.', 'Keeps it working and pays the repairs.', 'Puts it on hold when it cannot work.'].map((t) => (
          <span key={t} style={{ display: 'flex', alignItems: 'center', gap: 12, fontSize: 14, lineHeight: 1.5 }}><CheckMark color={C.gold} />{t}</span>
        ))}
        {error && <span style={{ ...sub, color: C.coral }}>{error}</span>}
        {/* The owner (executive decision 22 Oct): a union machine is registered to the leader herself (her app holds
            and collects; she deposits the dues into the treasury); a member's machine to her scanned wallet. */}
        {taken < 8 ? <Primary disabled>Take all 8 photos</Primary>
          : !owner ? (
            <>
              <Primary disabled={!rate || busy || !s?.stellarAddress} onClick={() => pickOwner(s.stellarAddress)}>Union machine: register to me</Primary>
              <button type="button" disabled={!rate || busy} onClick={() => setScanning(true)}
                style={{ height: 44, borderRadius: R.button, border: 0, background: C.raised, color: C.text, fontFamily: 'inherit', fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>A member's machine: scan their QR</button>
            </>
          ) : null}
      </Card>
      {taken === 8 && owner && (
        <Card label="Machine agreement" style={{ gap: 12 }}>
          <CardTitle right={!initialOwner && <button type="button" onClick={() => { setOwner(''); setPrinted(''); setPaper(undefined); }}
            style={{ border: 0, background: 'none', color: C.muted, fontFamily: 'inherit', fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>Change owner</button>}>Machine agreement</CardTitle>
          <span style={sub}>{`Owner ${owner.slice(0, 4)}…${owner.slice(-4)}. Print the agreement; the owner, the driver and you sign it. Then photograph the signed paper: the photo stays on this phone, only its fingerprint is registered with the machine.`}</span>
          <button type="button" onClick={printAgreement} style={{ height: 44, borderRadius: R.button, border: 0, background: C.raised, color: C.text, fontFamily: 'inherit', fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>{printed ? 'Print again' : 'Print agreement'}</button>
          {printed && (shootingPaper ? (
            <>
              <CameraView mode="photo" title="The signed agreement" onPhoto={onPaper} />
              <button type="button" onClick={() => setShootingPaper(false)} style={{ border: 0, background: 'none', color: C.muted, fontFamily: 'inherit', fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>Cancel</button>
            </>
          ) : (
            <button type="button" onClick={() => setShootingPaper(true)}
              style={{ ...{ height: 44, borderRadius: R.button, border: 0, background: C.raised, color: C.text, fontFamily: 'inherit', fontSize: 14, fontWeight: 700, cursor: 'pointer' }, ...(paper ? { height: 120, background: `linear-gradient(rgba(18,18,18,.45), rgba(18,18,18,.45)), center / cover url(${paper.url})`, color: C.accent } : {}) }}>
              {paper ? 'Signed agreement photographed · retake' : 'Photograph the signed agreement'}</button>
          ))}
          <Primary disabled={!rate || !paper || busy || !tx.ready || !api} onClick={register}>{busy ? 'Sending the photos…' : 'Register the machine'}</Primary>
        </Card>
      )}
    </>
  ));
}
