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

/** The ids of the titles ever set to this account, from the indexer's title_set events (all pages). */
export async function titleIdsFromIndexer(base, account, fetchFn = fetch) {
  const ids = new Set();
  let after;
  for (let page = 0; page < 40; page++) {
    const r = await fetchFn(`${base}/events?contract=land_title&name=title_set&limit=500${after ? `&after=${encodeURIComponent(after)}` : ''}`);
    if (!r.ok) throw new Error(`indexer ${r.status}`);
    const out = await r.json();
    for (const e of out.events || []) if (str(e.value?.holder) === account) ids.add(Number(e.topics?.[1]));
    if (!out.next) break;
    after = out.next;
  }
  return [...ids].filter(Number.isFinite);
}

/** A title as the app uses it ({title_id, union, record_hash}), read on chain; null when it is not hers any more. */
export function titleFromChain(id, v, account) {
  if (!v || str(v.holder) !== account) return null;
  const rh = hex(v.record_hash);
  return { title_id: id, union: str(v.union), record_hash: !rh || /^0+$/.test(rh) ? null : `0x${rh}`, farm: null, shape: null };
}

/** Her titles: indexer + chain first, the node's name and shape added when it answers; the node's own list when there
 *  is no indexer; the kept list when nothing answers. */
export async function loadTitles({ account, indexer, readTitle, fromNode }) {
  let list;
  if (indexer) {
    try {
      const ids = await titleIdsFromIndexer(indexer, account);
      list = (await Promise.all(ids.map(async (id) => titleFromChain(id, await readTitle(id), account)))).filter(Boolean);
    } catch (e) { console.warn('[titles] indexer/chain:', e.message); }
  }
  // The node does not hold up the list: 6 s when the chain gave it (only name and shape wait on it), else 20 s.
  let node;
  try {
    node = await Promise.race([fromNode(), new Promise((_, no) => setTimeout(() => no(new Error('no answer')), list ? 6000 : 20000))]);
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
