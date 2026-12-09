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

// Many lands at once (the leader's members list, 9 Dec): two Multicall3 reads for the whole union — every land's token
// list, then every token's status, harvest day and crop name.
const MULTICALL3 = '0xcA11bde05977b3631167028862bE2a173976CA11';
const MC_ABI = ['function aggregate3((address target, bool allowFailure, bytes callData)[] calls) view returns ((bool success, bytes returnData)[])'];
const FT = new ethers.Interface([...ABI, 'function tokenHarvestTs(uint256 tokenId) view returns (uint32)',
  'function cropName(uint16 code) view returns (string)']);

/** Decoded from a token id (FoodToken.packTokenId): land, crop family code, sowing day (s), area (m²). */
export const unpackToken = (id) => {
  const t = BigInt(id);
  return { land: Number(t >> 224n), family: Math.floor(Number((t >> 204n) & 0xFFFFFn) / 1000),
    sos: Number((t >> 172n) & M32), areaM2: Number((t >> 148n) & M24) };
};

/** { [land]: [{ id, hex, status, harvestTs, crop }] } for the lands given, live tokens only (not burned). Throws when
 *  Polygon cannot be read (the caller keeps what it had: unknown, never "none"). */
export async function readLandsAgreements(provider, lands) {
  const mc = new ethers.Contract(MULTICALL3, MC_ABI, provider);
  const call = (fn, args) => ({ target: FOODTOKEN, allowFailure: true, callData: FT.encodeFunctionData(fn, args) });
  const dec = (fn, r) => (r.success ? FT.decodeFunctionResult(fn, r.returnData)[0] : undefined);
  const ls = [...new Set(lands.map(Number))];
  const lists = await mc.aggregate3(ls.map((l) => call('getLandTitleTokens', [l])));
  const ids = ls.flatMap((l, i) => {
    const v = dec('getLandTitleTokens', lists[i]);
    if (v === undefined) throw new Error(`land ${l}: FoodToken unread`);
    return [...v].map((id) => id.toString());
  });
  const families = [...new Set(ids.map((id) => unpackToken(id).family))];
  const r = ids.length || families.length ? await mc.aggregate3([
    ...ids.map((id) => call('tokenStatus', [id])), ...ids.map((id) => call('tokenHarvestTs', [id])),
    ...families.map((f) => call('cropName', [f]))]) : [];
  const name = Object.fromEntries(families.map((f, i) => [f, dec('cropName', r[2 * ids.length + i]) || '']));
  const out = Object.fromEntries(ls.map((l) => [l, []]));
  ids.forEach((id, i) => {
    const status = Number(dec('tokenStatus', r[i]) ?? -1);
    if (status === 0 || status === BURNED) return;
    const u = unpackToken(id);
    out[u.land].push({ id, hex: BigInt(id).toString(16).padStart(64, '0'), status, harvestTs: Number(dec('tokenHarvestTs', r[ids.length + i]) || 0),
      crop: name[u.family] || '', ...u });
  });
  return out;
}
