// 18 Dec (executive decision, decentralized first): the app keeps its last answers on the phone, so a screen shows what
// it last loaded when the node (or a chain RPC) does not answer, and the app starts faster. React Query's cache in
// IndexedDB (structured clone keeps BigInt, Map, Set), 7 days, cleared by a new app version.
// Not kept: field records (their own store, plan/record.js), the member list (its own copy, leader/unionMembers.js),
// anything about keys or sessions, and any answer the browser cannot copy (one that holds functions).
const DB = 'nila-query-cache';
const STORE = 'cache';
const KEY = 'client';

function open() {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
const tx = (mode, fn) => open().then((db) => new Promise((resolve, reject) => {
  const t = db.transaction(STORE, mode);
  const req = fn(t.objectStore(STORE));
  t.oncomplete = () => resolve(req?.result);
  t.onerror = () => reject(t.error);
}));

// 30 Dec: 'roles' too: a kept 'not a leader' showed a new leader the member's app for up to 7 days (the leader check
// keeps its own copy for when the chain does not answer, shell/leader.js).
const SKIP_ROOTS = new Set(['ipfs', 'local', 'phonekey', 'wallet', 'roles']);
const SKIP_WORDS = /key|secret|session|otp|privy|signer|sign/i;
export function keepQuery(query) {
  if (query.state.status !== 'success') return false;
  const k = query.queryKey || [];
  if (SKIP_ROOTS.has(k[0]) || (k[0] === 'stellar' && k[1] === 'unionMembers')) return false;
  // Only the key's words: an address or a hash (G…, C…, 0x…) is never read as one (a G address may hold "KEY").
  return !k.some((p) => typeof p === 'string' && !/^([GC][A-Z2-7]{55}|0x[0-9a-fA-F]+)$/.test(p) && SKIP_WORDS.test(p));
}

/** A persister for PersistQueryClientProvider: answers the browser cannot copy are left out, not the whole cache. */
export const idbPersister = {
  persistClient: async (client) => {
    const queries = client.clientState.queries.filter((q) => {
      try { structuredClone(q.state.data); return true; } catch { return false; }
    });
    try { await tx('readwrite', (s) => s.put({ ...client, clientState: { ...client.clientState, queries } }, KEY)); } catch { /* private mode, full */ }
  },
  restoreClient: async () => { try { return await tx('readonly', (s) => s.get(KEY)); } catch { return undefined; } },
  removeClient: async () => { try { await tx('readwrite', (s) => s.delete(KEY)); } catch { /* none */ } },
};

export const persistOptions = {
  persister: idbPersister,
  maxAge: 7 * 24 * 3600_000,
  buster: process.env.REACT_APP_VERSION || '',
  dehydrateOptions: { shouldDehydrateQuery: keepQuery },
};
