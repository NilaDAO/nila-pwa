// The node's /plan API (oracle O3/O4/O11). Every call is signed with her Stellar wallet (SEP-53):
// "nila-plan\n<METHOD> <path>\n<ts>\n<sha256(body) hex>", headers X-Nila-Account / -Ts / -Sig
// (nila-sensing plan/auth.py). Privy signs a 32-byte hash, so the SEP-53 hash is made here.
import { withEnglish } from './cropNames';

const API = process.env.REACT_APP_API_BASE_URL;
const enc = new TextEncoder();
const hex = (buf) => Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
const sha256 = (bytes) => crypto.subtle.digest('SHA-256', bytes);

/** SEP-53: ed25519 over sha256("Stellar Signed Message:\n" + message). */
export async function signStellarMessage(signHash, message) {
  const h = new Uint8Array(await sha256(enc.encode(`Stellar Signed Message:\n${message}`)));
  return hex(await signHash(h));
}

const b64 = (u8) => btoa(String.fromCharCode(...u8));

// 18 Dec: a GET's signature (empty body) is kept and sent again for the same path for 4 minutes: the node accepts a
// signature for 5 (plan/auth.py MAX_AGE), and a fresh one costs a round trip to Privy on every call (12 a minute on
// the leader's screens). Writes are always signed fresh.
const GET_SIG_S = 240;
const getSigs = new Map();

/** A signed fetch to the node, for /plan and the other signed APIs (border O16 …). */
export function signedCall({ stellarAddress, senderAddress, signHash, kind, signMessage }) {
  // A phone-key member (plan 053): her account (C…) and the phone key's raw r|s over the message (base64); the node
  // checks it against the account's signer on chain.
  const phoneKey = kind === 'P256';
  // The key that signs (her Privy wallet, G…); the node maps it to her smart account (26 Oct).
  const signer = phoneKey ? stellarAddress : senderAddress || stellarAddress;
  // opts.etag: sent as If-None-Match; a 304 returns { notModified: true } and the reply's ETag is kept in out.etag.
  return async function call(method, path, body, opts = {}) {
    const raw = body === undefined ? '' : JSON.stringify(body);
    const now = Math.floor(Date.now() / 1000);
    const key = method === 'GET' && !raw ? `${signer} ${path.split('?')[0]}` : null;
    const kept = key && getSigs.get(key);
    let ts = now;
    let sig;
    const reused = !!kept && now - kept.ts < GET_SIG_S;
    if (reused) ({ ts, sig } = kept);
    else {
      const msg = `nila-plan\n${method} ${path.split('?')[0]}\n${ts}\n${hex(await sha256(enc.encode(raw)))}`;
      sig = phoneKey ? b64(await signMessage(enc.encode(msg))) : await signStellarMessage(signHash, msg);
      if (key) getSigs.set(key, { ts, sig });
    }
    const r = await fetch(`${API}${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', 'X-Nila-Account': signer, 'X-Nila-Ts': String(ts), 'X-Nila-Sig': sig,
        ...(opts.etag ? { 'If-None-Match': opts.etag } : {}) },
      body: body === undefined ? undefined : raw,
      ...(opts.etag ? { cache: 'no-store' } : {}),
    });
    // A kept signature the node no longer takes (the phone's clock off): once more, freshly signed.
    if (r.status === 401 && reused) { getSigs.delete(key); return call(method, path, body, opts); }
    if (r.status === 304) return { notModified: true };
    const out = await r.json().catch(() => ({}));
    if (r.headers.get('ETag')) Object.defineProperty(out, 'etag', { value: r.headers.get('ETag'), enumerable: false });
    if (!r.ok) {
      // The node's detail in plain text (a 409's reason); an object detail gives its message.
      const d = typeof out.detail === 'string' ? out.detail : out.detail?.message || out.detail?.msg;
      const e = new Error(d || `${path}: ${r.status}`);
      e.status = r.status;
      throw e;
    }
    return out;
  };
}

/** G4 Burn my land title (executive decision 4 Nov), the node's two calls: `burnGas` tops up just enough POL on her
 *  Polygon wallet for the transfer to 0x…dEaD (if short); `burn` removes the title on Stellar, with the Polygon
 *  transfer's hash (`polygon_tx`) when her title was on Polygon. ids: { title_id } (nila-sensing b66daaa). */
export function titleBurnClient(signer) {
  const call = signedCall(signer);
  return {
    burnGas: (ids) => call('POST', '/stellar/titles/burn/gas', ids),
    burn: (ids, polygonTx) => call('POST', '/stellar/titles/burn', polygonTx ? { ...ids, polygon_tx: polygonTx } : ids),
  };
}

export function planClient(signer) {
  const call = signedCall(signer);
  return {
    makePlan: (landId, intake, extra = {}) => call('POST', '/plan/jobs', { land_id: landId, intake, ...extra }),
    // 8 Dec: Empty on areas the satellite may see growing: {zones: {zone: {verdict, reason, last}}} (Haiku on the node).
    emptyCheck: (landId, zones) => call('POST', '/plan/empty-check', { land_id: landId, zones }),
    job: (jobId) => call('GET', `/plan/jobs/${jobId}`),
    latest: (landId) => call('GET', `/plan/land/${landId}`),
    // Extend, not update (25 Oct): the land's approved plans in order, a waiting extension, the cycles to add.
    chain: (landId) => call('GET', `/plan/land/${landId}/chain`),
    // 22 Dec: water sources, soil tests and trees the leader records for a land (into its field record at the next save).
    ground: (landId) => call('GET', `/plan/land/${landId}/ground`),
    addGround: (landId, kind, entry) => call('POST', `/plan/land/${landId}/ground`, { kind, entry }),
    groundPhoto: (landId, kind, image, contentType = 'image/jpeg') => call('POST', `/plan/land/${landId}/ground/photo`, { kind, image, content_type: contentType }),
    groundNear: (landId, lat, lng, km, everyone, kind) => call('GET', `/plan/land/${landId}/ground/near?lat=${lat.toFixed(5)}&lng=${lng.toFixed(5)}${km ? `&km=${km}` : ''}${everyone ? '&everyone=true' : ''}${kind ? `&kind=${kind}` : ''}`),
    canopy: (landId, outlines) => call('POST', `/plan/land/${landId}/canopy`, { outlines }),
    extend: (planId) => call('POST', `/plan/${planId}/extend`, {}),
    plan: (planId) => call('GET', `/plan/${planId}`),
    // conditions (16 Nov): the ids of an edited plan's conditions the user ticked; the node refuses the accept without all.
    accept: (planId, zone, conditions = []) => call('POST', `/plan/${planId}/accept`, { zone, conditions }),
    pendingApprovals: () => call('GET', '/plan/approvals/pending'),
    approvedPlans: () => call('GET', '/plan/approvals/approved'),
    discard: (planId) => call('POST', `/plan/${planId}/discard`, {}),
    revise: (planId, note, changes = {}, remove = []) => call('POST', `/plan/${planId}/revise`, { note, changes, remove }),
    approve: (planId, decision, reason, note) => call('POST', `/plan/${planId}/approve`, { decision, reason, note }),
    mintList: (planId) => call('GET', `/plan/${planId}/mint`),
    // 8 Dec: the approved plan's first agreements with their Polygon mint blocks (checked on chain by the app).
    window: (planId) => call('GET', `/plan/${planId}/window`),
    gas: (planId) => call('POST', `/plan/${planId}/gas`, {}),
    // P6 / O13: the 8 machine photos of L13 → their hash for machinery.register_machine.
    // Plan 058: machine work by code (the owner's side): the member by number, the code SMS, the code back, his signature.
    claimCode: (body) => call('POST', '/machines/claim-code', body),
    claimCheck: (member, code) => call('POST', '/machines/claim-check', { member, code }),
    claimSign: (member, signature) => call('POST', '/machines/claim-sign', { member, signature }),
    memberByPhone: (machineId, phone) => call('POST', '/machines/member-by-phone', { machine_id: machineId, phone }),
    machinePhotos: (photos, agreementHash = '') => call('POST', '/machines/photos', { photos, agreement_hash: agreementHash }),
    // P10 / O15: the union's loan list (the async list) and C2's event search, one window per tap.
    unionLoans: () => call('GET', '/stellar/union/loans'),
    unionTitles: () => call('GET', '/stellar/union/titles'),
    readyNotice: (items, send = false, at = '', lang = 'en', text = '') => call('POST', '/stellar/union/ready-notice', { items, send, at, lang, text }),
    // G2 Remove member (28 Oct): the node burns the member's Stellar title (no crop agreements, no investment).
    removeMember: (titleId) => call('POST', '/stellar/union/remove', { title_id: Number(titleId) }),
    // 13 Nov: a member whose title was burned (smartphone or keypad) leaves the members list for good.
    removeFormer: (holder) => call('DELETE', `/stellar/union/former/${encodeURIComponent(holder)}`),
    // The compact members list (map-centred lane, 23 Oct): one row per member; 404 until the node has it.
    // since (25 Oct): the change counter of the list kept on the phone; only the rows changed after it come back.
    unionMembers: (since) => call('GET', since ? `/stellar/union/members?since=${since}` : '/stellar/union/members'),
    unionSearch: (window) => call('POST', '/stellar/union/search', { window }),
  };
}

/** H1 (25 Oct): each crop's Polygon family and the union's standing batch for it (public, kept an hour on the node). */
// 18 Dec: both are public reference data; a copy ships with the app (written by the release script) and is used when
// the node does not answer.
async function nodeOrShipped(path, file) {
  try {
    const r = await fetch(`${API}${path}`);
    if (r.ok) return r.json();
    throw new Error(`${path} ${r.status}`);
  } catch (e) {
    const s = await fetch(`${process.env.PUBLIC_URL || ''}/${file}`, { cache: 'no-cache' }).catch(() => null);
    if (s?.ok && /json/.test(s.headers.get('content-type') || '')) return s.json();
    throw e;
  }
}

export async function getCropBatches() {
  return nodeOrShipped('/plan/batches', 'plan-batches.json');
}

export async function getCatalogue() {
  return withEnglish(await nodeOrShipped('/plan/catalogue', 'plan-catalogue.json'));   // 6 Dec: standard English names (cropNames.jsx)
}
