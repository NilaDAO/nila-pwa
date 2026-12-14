// "I farm land myself" (12 Dec, executive decision): a leader without a land title can switch it off in Settings →
// Account; the Crop plan tab then goes and the app never opens on it. Kept on this phone per account; switching it
// off deletes her pending border job on the node, so she leaves every leader's Joining list.
import { useEffect, useState } from 'react';

const key = (acct) => `nila.ownLand.off.${acct || ''}`;
const EVT = 'nila-ownland';
export const ownLandOff = (acct) => { try { return localStorage.getItem(key(acct)) === '1'; } catch { return false; } };
export function setOwnLandOff(acct, off) {
  try { if (off) localStorage.setItem(key(acct), '1'); else localStorage.removeItem(key(acct)); } catch { /* this session only */ }
  window.dispatchEvent(new Event(EVT));
}
export function useOwnLandOff(acct) {
  const [off, setOff] = useState(() => ownLandOff(acct));
  useEffect(() => {
    const on = () => setOff(ownLandOff(acct));
    on();
    window.addEventListener(EVT, on);
    return () => window.removeEventListener(EVT, on);
  }, [acct]);
  return off;
}
