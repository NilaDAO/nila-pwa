// 18 Dec: whether the node answers, from the app's own calls to it (no extra calls): a failed connection or a gateway
// error (502–504, 520–524) marks it down, any answer from it marks it up. NodeDownNote says so in the info bar.
import { useSyncExternalStore } from 'react';

const API = process.env.REACT_APP_API_BASE_URL || '';
let down = false;
const subs = new Set();
const set = (v) => { if (v !== down) { down = v; subs.forEach((f) => f()); } };

export function watchNode() {
  if (!API || typeof window === 'undefined' || window.fetch.__nila) return;
  const orig = window.fetch.bind(window);
  const wrapped = async (input, init) => {
    const url = typeof input === 'string' ? input : input?.url || '';
    if (!url.startsWith(API)) return orig(input, init);
    try {
      const r = await orig(input, init);
      set([502, 503, 504, 520, 521, 522, 523, 524].includes(r.status));
      return r;
    } catch (e) {
      if (e?.name !== 'AbortError') set(true);   // a call the app cancelled itself says nothing about the node
      throw e;
    }
  };
  wrapped.__nila = true;
  window.fetch = wrapped;
}

export const useNodeDown = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => down);
