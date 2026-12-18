// DEVIATION from the spec (data/DataHooksRead.md: qk.ipfs.record(hash), never stale per hash, hash from
// useRecordAccess): keyed by land and owner with a 10-minute staleTime, because the hash is read here
// (the old app's useRecordHash.ts did the same through its wallet and paid-read path; removed 1 Dec).
// Her field record (design useFieldRecord): the record hash from her land title (free for the owner),
// then the record bytes — from the node (GET /gis/record-by-hash, exact bytes) or an IPFS gateway —
// accepted only when sha256(bytes) equals the hash. Never stale for a hash.
import { useQuery } from '@tanstack/react-query';
import { ethers } from 'ethers';
import { useProvider } from '../hooks/useWallet.ts';
import { fetchRecordFromIPFS, otherGateways, ownGateway } from '../utils/ipfsCid.ts';
import { absorbScattered } from './scattered';

const API = process.env.REACT_APP_API_BASE_URL;
const TITLE_ABI = ['function getCommitment(uint256) view returns (bytes32)',
  'function getRecordHash(uint256) returns (bytes32)', 'function getRecordHashBatch(uint256[]) returns (bytes32[])'];
// Titles from this id on exist on Stellar only (the demo's 900043 …): no Polygon title to read.
export const STELLAR_ONLY = 900000;

/** 9 Dec (executive decision: Polygon is the place of a title's record hash): the record hashes of `ids` read on
 *  Polygon as `from` (a leader on the title contract's viewer list reads free: setViewerDiscount, discount fee 0), in
 *  one call. {id: hash} (null for no record yet), or null when the read is refused (not on the list) or fails. */
export async function readRecordHashes(provider, ids, from) {
  const list = [...new Set(ids.map(Number).filter((id) => id > 0 && id < STELLAR_ONLY))];
  if (!provider || !from || !list.length) return list.length ? null : {};
  try {
    const c = new ethers.Contract(process.env.REACT_APP_LAND_TITLE_MAIN, TITLE_ABI, provider);
    const hs = await c.getRecordHashBatch.staticCall(list, { from });
    return Object.fromEntries(list.map((id, i) => [id, String(hs[i]).toLowerCase() === ZERO ? null : String(hs[i]).toLowerCase()]));
  } catch (e) {
    console.warn('[record] Polygon record hashes not readable as', from, '—', e.shortMessage || e.message);
    return null;
  }
}
const ZERO = `0x${'0'.repeat(64)}`;

// A moved member's title (8 Nov) carries her Polygon record hash, which the mainnet node no longer keeps (404):
// then the same bytes from IPFS (Pinata pins each record by that hash), checked against the hash the same way.
export async function fromNode(hash) {
  const h = `0x${String(hash).toLowerCase().replace(/^0x/, '')}`;
  // Plan 062 (18 Dec): Nila's own IPFS server first (the bytes are checked against the hash), then the node, then
  // Pinata's gateway.
  if (ownGateway()) {
    try { return await fetchRecordFromIPFS(h, [ownGateway()]); } catch (e) { console.warn('[record] own IPFS:', e.message); }
  }
  try {
    const r = await fetch(`${API}/gis/record-by-hash/${h}`);
    if (!r.ok) throw new Error(`record ${r.status}`);
    const bytes = new Uint8Array(await r.arrayBuffer());
    const sha = `0x${Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), (b) => b.toString(16).padStart(2, '0')).join('')}`;
    if (sha !== h) throw new Error('record does not match its hash');
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch (e) {
    return fetchRecordFromIPFS(h, otherGateways()).catch(() => { throw e; });
  }
}

// Field records kept on the leader's phone (map-centred lane, 23 Oct): a record never changes for its hash, so each
// is fetched once and kept in IndexedDB, keyed by the hash (full outlines, no simplification). Any IndexedDB failure
// (private mode, no space) falls back to the node.
const IDB = { db: 'nila-records', store: 'records' };
function idb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') { reject(new Error('no IndexedDB')); return; }
    const req = indexedDB.open(IDB.db, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(IDB.store);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
const idbGet = (db, k) => new Promise((resolve) => {
  try { const r = db.transaction(IDB.store).objectStore(IDB.store).get(k); r.onsuccess = () => resolve(r.result); r.onerror = () => resolve(undefined); } catch { resolve(undefined); }
});
const idbPut = (db, k, v) => { try { db.transaction(IDB.store, 'readwrite').objectStore(IDB.store).put(v, k); } catch { /* full */ } };
let dbp;
const failed = new Map();
/** fromNode, kept on this phone by record hash. */
export async function fromNodeCached(hash) {
  const k = String(hash).toLowerCase();
  const db = await (dbp ||= idb().catch(() => null));
  const kept = db ? await idbGet(db, k) : undefined;
  if (kept) return kept;
  // 18 Dec: a record that could not be fetched (or did not match its hash) is not asked again for 10 minutes.
  if (failed.get(k) > Date.now()) throw new Error('record not available');
  const rec = await fromNode(hash).catch((e) => { failed.set(k, Date.now() + 10 * 60_000); throw e; });
  if (db) idbPut(db, k, rec);
  return rec;
}

/** { hash, record } once published; { hash: null } while the oracle is still making it (CP1).
 *  stellarHash: for a title that exists on Stellar only (the demo, 21 Oct) the record hash comes from the Stellar title
 *  (node GET /stellar/titles) instead of Polygon; '' / null while it is being made. */
export function useFieldRecord(landId, owner, stellarHash) {
  const { provider } = useProvider();
  // 9 Dec (executive decision): Polygon holds a title's record hash; the Stellar copy is read only for a title that
  // exists on Stellar alone (the demo's 900… titles) or while her Polygon key is not known.
  const onStellar = stellarHash !== undefined && !(Number(landId) < STELLAR_ONLY && owner);
  return useQuery({
    queryKey: ['ipfs', 'record', landId, owner, onStellar ? stellarHash || '' : null],
    enabled: landId != null && (onStellar || (!!provider && !!owner)),
    staleTime: 10 * 60_000,
    // While it is being made, or after a failed fetch: look again every minute.
    // Asked again soon while the record is on its way (a new title gets its record hash seconds after the title).
    refetchInterval: (q) => ((q.state.data && !q.state.data.hash) || q.state.error ? 5_000 : false),
    queryFn: async () => {
      if (onStellar) {
        if (!stellarHash) return { hash: null };
        return { hash: stellarHash.toLowerCase(), record: await fromNodeCached(stellarHash.toLowerCase()) };   // 18 Dec: the phone's copy first
      }
      const c = new ethers.Contract(process.env.REACT_APP_LAND_TITLE_MAIN, TITLE_ABI, provider);
      let hash;
      try {
        if ((await c.getCommitment(landId)) === ZERO) return { hash: null };
        hash = (await c.getRecordHash.staticCall(landId, { from: owner })).toLowerCase();
      } catch (e) {
        // 9 Dec: her key is not the title's owner on Polygon (the read asks a fee): the Stellar copy, when there is one.
        if (!stellarHash) throw e;
        console.warn('[record] Polygon read refused —', e.shortMessage || e.message, '— using the Stellar copy');
        hash = stellarHash.toLowerCase();
      }
      if (hash === ZERO) return { hash: null };
      const record = await fromNodeCached(hash).catch((e) => {
        console.warn('[record] node:', e.message, '— trying IPFS');
        return fetchRecordFromIPFS(hash);
      });
      return { hash, record };
    },
  });
}

/** The property outline of a field record (meta.geometry.out). 6 Dec: a record built by the node's scene monitor holds
 *  the outline itself as meta.geometry (no `out`), so a bare Polygon / MultiPolygon there counts too. */
export function recordOutline(record) {
  const g = record?.meta?.geometry;
  return g?.out || (['Polygon', 'MultiPolygon'].includes(g?.type) ? g : null);
}

/** Areas in a fixed order: "Area n" is the n-th zone by zone id (z0 → Area 1). 14 Nov: a scattered "unknown" area of
 *  an older record is shared out among the areas its pieces touch (./scattered.js, as the node's plan does). */
const areasCache = new WeakMap();
export const areasOf = (record) => {
  if (record && areasCache.has(record)) return areasCache.get(record);
  const out = absorbScattered([...(record?.zones || [])]
    .sort((a, b) => String(a.zone_id).localeCompare(String(b.zone_id), undefined, { numeric: true })));
  if (record && typeof record === 'object') areasCache.set(record, out);
  return out;
};

/** CP2 summary: period, cultivations, areas. */
export function summarize(record) {
  const cycles = Array.isArray(record?.cycles) ? record.cycles : Object.values(record?.cycles || {});
  const starts = cycles.map((c) => c.sos).filter(Boolean).sort();
  const ends = cycles.map((c) => c.eos).filter(Boolean).sort();
  const last = record?.meta?.last_scene_date || ends[ends.length - 1];
  const fmt = (d) => d && new Date(d).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' });
  return { from: fmt(starts[0]), to: fmt(last), cultivations: cycles.length, areas: areasOf(record).length };
}
