// Plan 057 (11 Dec): the mode follows the chain. Whether this phone's key is her smart account's signer
// (account.signer, one read): a Privy key (Ed25519, the sender address) or the phone's own key (P-256). After a
// recovery to an SMS key the old phone's key no longer signs, whatever 'nila.mode' this browser kept: its QR could only
// fail, so the app shows "Your leader helps you." instead.
import { useQuery } from '@tanstack/react-query';
import { StrKey } from '@stellar/stellar-sdk';
import { useNilaSigner } from './signer';
import { useStellarConfig } from '../stellar/hooks';
import { readContract } from '../stellar/soroban';

export const LEADER_HELPS = 'Your leader helps you.';

const hex = (b) => Buffer.from(b).toString('hex');

/** true / false once both keys are known; undefined before (or with no smart account yet): then as before. */
export function useSignsHere() {
  const s = useNilaSigner();
  const { data: cfg } = useStellarConfig();
  const account = s?.stellarAddress;
  let mine;
  try {
    mine = s?.kind === 'P256' ? (s.publicKey && hex(s.publicKey))
      : (s?.senderAddress && hex(StrKey.decodeEd25519PublicKey(s.senderAddress)));
  } catch { mine = undefined; }
  const signer = useQuery({
    queryKey: ['stellar', 'accountSigner', account], enabled: !!cfg && /^C[A-Z2-7]{55}$/.test(account || '') && !!mine,
    staleTime: 5 * 60_000, retry: false,
    queryFn: async () => { const v = await readContract(cfg, account, 'signer', []); return Array.isArray(v) ? hex(v[1]) : null; },
  });
  if (!mine || !signer.data) return undefined;
  return signer.data === mine;
}
