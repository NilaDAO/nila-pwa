// 18 Dec (executive decision): her land titles on Stellar from the chain, not the node. land_title has no "titles of a
// holder" view, so the event indexer (our own chain history) gives the title_set events that named her smart account,
// and each title is read on chain (holder still her, its record hash). The node only adds what is not on chain: the
// land's name and shape (from the title's metadata, which only its hash is on chain). The last list is kept on the
// phone across app updates; it is used when neither the indexer nor the node answers.

const KEEP = (account) => `nila.titles.${account}`;
export const keptTitles = (account) => { try { return JSON.parse(localStorage.getItem(KEEP(account)) || 'null'); } catch { return null; } };
const keep = (account, list) => { try { localStorage.setItem(KEEP(account), JSON.stringify(list)); } catch { /* full */ } };

const hex = (b) => (b ? Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('') : '');
const str = (a) => (a == null ? '' : typeof a === 'string' ? a : a.toString());

/** Every title_set event from the indexer, oldest first (all pages): {id, union, holder}. */
export async function titleSetEvents(base, fetchFn = fetch) {
  const out = [];
  let after;
  for (let page = 0; page < 40; page++) {
    const r = await fetchFn(`${base}/events?contract=land_title&name=title_set&limit=500${after ? `&after=${encodeURIComponent(after)}` : ''}`);
    if (!r.ok) throw new Error(`indexer ${r.status}`);
    const got = await r.json();
    for (const e of got.events || []) out.push({ id: Number(e.topics?.[1]), union: str(e.topics?.[2]), holder: str(e.value?.holder) });
    if (!got.next) break;
    after = got.next;
  }
  return out.filter((e) => Number.isFinite(e.id));
}

/** The ids of the titles ever set to this account. */
export async function titleIdsFromIndexer(base, account, fetchFn = fetch) {
  return [...new Set((await titleSetEvents(base, fetchFn)).filter((e) => e.holder === account).map((e) => e.id))];
}

const race = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('no answer')), ms))]);

/** A title as the app uses it ({title_id, union, record_hash}), read on chain; null when it is not hers any more. */
export function titleFromChain(id, v, account) {
  if (!v || str(v.holder) !== account) return null;
  const rh = hex(v.record_hash);
  return { title_id: id, union: str(v.union), record_hash: !rh || /^0+$/.test(rh) ? null : `0x${rh}`, farm: null, shape: null };
}

/** Her titles: indexer + chain first, the node's name and shape added when it answers; the node's own list when there
 *  is no indexer; the kept list when nothing answers. */
export async function loadTitles({ account, indexer, readTitles, fromNode }) {
  let list;
  if (indexer) {
    try {
      const ids = await titleIdsFromIndexer(indexer, account);
      const v = ids.length ? await readTitles(ids) : {};
      list = ids.map((id) => titleFromChain(id, v[id], account)).filter(Boolean);
    } catch (e) { console.warn('[titles] indexer/chain:', e.message); }
  }
  // The node does not hold up the list: 6 s when the chain gave it (only name and shape wait on it), else 20 s.
  let node;
  try {
    node = await race(fromNode(), list ? 6000 : 20000);
  } catch (e) { console.warn('[titles] node:', e.message); }
  const named = new Map([...(keptTitles(account) || []), ...(node || [])].map((t) => [t.title_id, t]));
  if (!list) list = node;
  if (!list) {
    const kept = keptTitles(account);
    if (kept) return kept;
    throw new Error('the land titles could not be read (indexer, chain and node)');
  }
  list = list.map((t) => ({ ...t, farm: t.farm ?? named.get(t.title_id)?.farm ?? null, shape: t.shape ?? named.get(t.title_id)?.shape ?? null }));
  keep(account, list);
  return list;
}

/** G1 (18 Dec): the union's titles ({title_id, holder, farm, record_hash, shape}): the indexer's latest title_set per
 *  title for this union, each read on chain (same holder, same union); name and shape from the node when it answers
 *  (6 s), else from the kept list. No indexer: the node's list; nothing answers: the kept list. */
export async function loadUnionTitles({ union, indexer, readTitles, fromNode }) {
  const KEY = `union.${union}`;
  let list;
  if (indexer) {
    try {
      const last = new Map();
      for (const e of await titleSetEvents(indexer)) if (e.union === union) last.set(e.id, e.holder);
      const v = last.size ? await readTitles([...last.keys()]) : {};
      list = [...last].map(([id, holder]) => {
        const t = titleFromChain(id, v[id], holder);
        return t && t.union === union ? { title_id: id, holder, farm: null, record_hash: t.record_hash, shape: null } : null;
      }).filter(Boolean);
    } catch (e) { console.warn('[union titles] indexer/chain:', e.message); }
  }
  let node;
  try { node = await race(fromNode(), list ? 6000 : 20000); } catch (e) { console.warn('[union titles] node:', e.message); }
  const named = new Map([...(keptTitles(KEY) || []), ...(node || [])].map((t) => [t.title_id, t]));
  if (!list) list = node;
  if (!list) {
    const kept = keptTitles(KEY);
    if (kept) return kept;
    throw new Error('the union titles could not be read (indexer, chain and node)');
  }
  list = list.map((t) => ({ ...t, farm: t.farm ?? named.get(t.title_id)?.farm ?? null, shape: t.shape ?? named.get(t.title_id)?.shape ?? null }));
  keep(KEY, list);
  return list;
}

/** The union account's signers from Horizon (no node): {signers: [{key, weight}], threshold, high}, as the node gave. */
export async function unionSignersFromHorizon(horizon, union, fetchFn = fetch) {
  const r = await fetchFn(`${horizon.replace(/\/$/, '')}/accounts/${union}`);
  if (!r.ok) throw new Error(`horizon ${r.status}`);
  const a = await r.json();
  return {
    union,
    signers: (a.signers || []).filter((s) => s.type === 'ed25519_public_key' && Number(s.weight) > 0).map((s) => ({ key: s.key, weight: Number(s.weight) })),
    threshold: Math.max(Number(a.thresholds?.med_threshold || 0), 1),
    high: Math.max(Number(a.thresholds?.high_threshold || 0), 1),
  };
}
