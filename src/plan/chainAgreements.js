// No crop agreements on chain = no plan (executive decision 9 Dec). Whether a land has crop agreements is read from the
// chain, never from the node: FoodToken.getLandTitleTokens(land) lists every crop agreement minted on the land (one read),
// tokenStatus drops the burned ones (4) and unknown ids (0). A plan the node keeps as approved counts only while one of
// its shares is such an agreement; the token id packs the land, crop, sowing day (UTC midnight) and area
// (FoodToken.packTokenId, the node's plan/mint.py), so a share is matched by its sowing day and area.
// A failed read is "can't check now" (data undefined, error set), never "no agreements".
import { useQuery } from '@tanstack/react-query';
import { ethers } from 'ethers';
import { useProvider } from '../hooks/useWallet.ts';

const FOODTOKEN = process.env.REACT_APP_FOODTOKEN_ADDRESS;
const ABI = [
  'function getLandTitleTokens(uint32 landTitleId) view returns (uint256[])',
  'function tokenStatus(uint256 tokenId) view returns (uint8)',
];
const BURNED = 4;
const M32 = (1n << 32n) - 1n;
const M24 = (1n << 24n) - 1n;

/** A token id's sowing day and area as one key. */
export const tokenKey = (id) => {
  const t = BigInt(id);
  return `${(t >> 172n) & M32}:${(t >> 148n) & M24}`;
};

/** A plan share's key, as the node packs it: from_date at UTC midnight, area in m². */
export const shareKey = (s) => `${Math.floor(Date.parse(`${String(s.from_date).slice(0, 10)}T00:00:00Z`) / 1000)}:${s.area_m2}`;

/** The land's crop agreements on Polygon: { ids, keys } (live only). */
export function useLandAgreements(landId) {
  const { provider } = useProvider();
  return useQuery({
    queryKey: ['chain', 'landAgreements', landId], enabled: !!provider && !!FOODTOKEN && landId != null,
    staleTime: 30_000, retry: 2,
    queryFn: async () => {
      const ft = new ethers.Contract(FOODTOKEN, ABI, provider);
      const all = await ft.getLandTitleTokens(landId);
      const status = await Promise.all(all.map((id) => ft.tokenStatus(id)));
      const ids = all.filter((_, i) => Number(status[i]) !== 0 && Number(status[i]) !== BURNED).map((id) => id.toString());
      return { ids, keys: new Set(ids.map(tokenKey)) };
    },
  });
}

/** Whether a plan (node record) has at least one crop agreement on chain; undefined while that is unknown. */
export function planOnChain(plan, agreements) {
  if (!plan) return false;
  if (!agreements) return undefined;
  return (plan.plan?.shares || []).some((s) => agreements.keys.has(shareKey(s)));
}
