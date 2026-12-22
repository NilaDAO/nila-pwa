// Crop-plan hooks (P4; design data/DataHooksRead.md useCropPlan, usePlanJob, useCropCatalogue;
// DataHooksWrite.md useSubmitIntake, useAcceptPlan). Query keys qk.oracle.*.
import { useMemo } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ethers } from 'ethers';
import { useProvider } from '../hooks/useWallet.ts';
import { useNilaSigner } from '../wallet/signer';
import { getCatalogue, planClient } from './api';
import { planOnChain, useLandAgreements } from './chainAgreements';

export const qkPlan = {
  catalogue: () => ['oracle', 'catalogue', 2],   // 2 (17 Nov): with grow days and sowing months
  plan: (landId) => ['oracle', 'plan', landId],
  job: (jobId) => ['oracle', 'planJob', jobId],
  titles: (addr) => ['polygon', 'titles', addr],
  pending: () => ['oracle', 'pendingApprovals'],
  chain: (landId) => ['oracle', 'planChain', landId],
};

export function usePlanClient() {
  const s = useNilaSigner();
  return useMemo(() => (s?.stellarAddress && s?.signHash ? planClient(s) : null), [s]);
}

/** Her Polygon land titles (ids): a plan is made per land (titles stay on Polygon). */
export function useLandTitles(address) {
  const { provider } = useProvider();
  return useQuery({
    queryKey: qkPlan.titles(address), enabled: !!provider && !!address, staleTime: 5 * 60_000,
    queryFn: async () => {
      const c = new ethers.Contract(process.env.REACT_APP_LAND_TITLE_MAIN, [
        'function balanceOf(address) view returns (uint256)',
        'function tokenOfOwnerByIndex(address,uint256) view returns (uint256)'], provider);
      const n = Number(await c.balanceOf(address));
      return Promise.all([...Array(n)].map((_, i) => c.tokenOfOwnerByIndex(address, i).then(Number)));
    },
  });
}

/** The land's name from its land TITLE metadata (executive decision 21 Oct), as today's app reads it: Polygon —
 *  tokenURI → metadata `farm`; Stellar — the node's checked title metadata (`farm` in GET /stellar/titles).
 *  null when the title carries none (the caller shows "Land <id>"). */
export function useTitleName(landId, onPolygon, stellarTitle) {
  const { provider } = useProvider();
  const poly = useQuery({
    queryKey: ['polygon', 'titleName', landId], enabled: !!onPolygon && landId != null && !!provider, staleTime: Infinity,
    queryFn: async () => {
      const { decodeMetadataUri } = await import('../utils/decodeMetadataUri.ts');
      const c = new ethers.Contract(process.env.REACT_APP_LAND_TITLE_MAIN, ['function tokenURI(uint256) view returns (string)'], provider);
      const meta = await decodeMetadataUri(await c.tokenURI(landId));
      return (meta?.farm || '').trim() || null;
    },
  });
  if (onPolygon) return poly.data || null;
  return (stellarTitle?.farm || '').trim() || null;
}

export function useCropCatalogue() {
  return useQuery({ queryKey: qkPlan.catalogue(), queryFn: getCatalogue, staleTime: 7 * 86_400_000 });
}

/** The latest plan of a land (draft, accepted or superseded), or null. */
export function useCropPlan(landId) {
  const api = usePlanClient();
  return useQuery({
    queryKey: qkPlan.plan(landId), enabled: !!api && landId != null,
    queryFn: () => api.latest(landId).catch((e) => { if (e.status === 404) return null; throw e; }),
    // CP12: while she waits for the leader, look again every 30 s.
    refetchInterval: (q) => (q.state.data?.status === 'accepted' && !q.state.data?.approval ? 30_000 : false),
  });
}

/** Her plan as one (25 Oct, "extend, not update"): { plans: the approved plans of the land in order (the plan and
 *  its extensions), pending: an extension still waiting, can_extend: the cycles "Extend my plan" would add }. */
export function useCropChain(landId) {
  const api = usePlanClient();
  const q = useQuery({
    queryKey: qkPlan.chain(landId), enabled: !!api && landId != null, staleTime: 30_000,
    queryFn: () => api.chain(landId).catch((e) => { if (e.status === 404) return { plans: [], pending: null, can_extend: [] }; throw e; }),
  });
  // No crop agreements on chain = no plan (9 Dec): an approved plan counts only with an agreement on Polygon. While the
  // chain is unread the node's list stands.
  const ag = useLandAgreements(landId).data;
  const data = useMemo(() => (q.data && ag ? { ...q.data, plans: (q.data.plans || []).filter((p) => planOnChain(p, ag)) } : q.data),
    [q.data, ag]);
  return { ...q, data };
}

/** The approved chain as one plan for CP13: the last plan with every season and crop agreement of the chain. */
export function mergedPlan(chain, fallback) {
  const ps = chain?.plans || [];
  if (ps.length < 2) return fallback;
  const last = ps[ps.length - 1];
  const seasons = ps.flatMap((p) => p.plan.seasons || []).sort((a, b) => String(a.start).localeCompare(String(b.start)));
  // 13 Nov: the crop standing now and every plan's areas come from the whole chain (an extension's own plan may lack
  // them), so CP13's bars and map still show the standing crop; the first plan's standing crop wins per area.
  const standing = ps.flatMap((p) => p.plan.standing || []).filter((st, i, a) => a.findIndex((x) => x.zone === st.zone) === i);
  const proposal = Object.assign({}, ...ps.map((p) => p.plan.proposal || {}));
  return { ...last, plan: { ...last.plan, seasons, standing, proposal, shares: ps.flatMap((p) => p.plan.shares || []) } };
}

/** "Extend my plan": the node plans the missing cycles as a new plan (a job), or answers nothing_to_add. */
export function useExtendPlan(landId) {
  const api = usePlanClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (planId) => api.extend(planId),
    onSuccess: () => qc.invalidateQueries({ queryKey: qkPlan.chain(landId) }),
  });
}

/** A plan job: polled every 10 s until done or error (design usePlanJob). An edit (16 Nov) is code only and
 *  done in a second or two: polled every 2 s (`every`), only while it runs. */
export function usePlanJob(jobId, every = 10_000) {
  const api = usePlanClient();
  return useQuery({
    queryKey: qkPlan.job(jobId), enabled: !!api && !!jobId,
    queryFn: () => api.job(jobId),
    refetchInterval: (q) => (['done', 'error'].includes(q.state.data?.status) ? false : every),
  });
}

export function useSubmitIntake(landId) {
  const api = usePlanClient();
  // exclude (5 Nov): the areas she left out just before (buildings, roadsides), for this plan only.
  // merge (14 Nov): areas she added to a touching area, { area: neighbour }, for this plan only.
  return useMutation({ mutationFn: ({ intake, trees, wells, exclude, merge }) => api.makePlan(landId, intake, { trees, wells, exclude, merge }) });
}

/** CP11 "I accept": every area of the plan (the node accepts per area). */
export function useAcceptPlan(landId) {
  const api = usePlanClient();
  const qc = useQueryClient();
  return useMutation({
    // conditions (16 Nov): the ids of the plan's conditions the user ticked, sent with every area's accept.
    mutationFn: async ({ plan, conditions = [] }) => {
      let p = plan;
      for (const zone of Object.keys(plan.plan.proposal)) {
        if (!plan.accepted?.[zone]) p = await api.accept(plan.id, zone, conditions);
      }
      return p;
    },
    onSuccess: (p) => qc.setQueryData(qkPlan.plan(landId), p),
  });
}

/** CP6 answer → cows (the engine takes a number). DESIGN GAP: mapping chosen here. */
export const COWS = { None: 0, '1 or 2': 2, '3 to 5': 4, '6 or more': 6 };
/** CP5 answer → land_role (free string on the node). */
export const LAND_ROLE = { 'Our main income': 'main', 'One of several incomes': 'several', 'Food for our home and cattle': 'food' };

/** L12: the accepted plans of lands this leader leads, waiting for approval (O11). */
export function usePendingApprovals() {
  const api = usePlanClient();
  return useQuery({ queryKey: qkPlan.pending(), enabled: !!api, queryFn: () => api.pendingApprovals() });   // 18 Dec: no timer
}

/** 18 Dec (executive decision): the leader's own action updates the list on the phone at once, not by asking the node. */
export const dropPending = (qc, planId) => qc.setQueryData(qkPlan.pending(), (d) => (d?.plans ? { ...d, plans: d.plans.filter((p) => p.id !== planId) } : d));

/** L12 Approve / Deny (executive decision, 16 Oct: she accepts, a leader approves, she mints). */
export function useApprovePlan() {
  const api = usePlanClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ planId, decision, reason, note }) => api.approve(planId, decision, reason, note),
    // 9 Dec: an approval leaves the waiting list only once its crop agreements are made (the caller refreshes it after
    // the mint); a failed mint kept showing the plan as done.
    onSuccess: (_, v) => { if (v.decision !== 'approve') dropPending(qc, v.planId); },
  });
}

/** CP10 "Change my plan": her (or her leader's) explanation and crop changes → a new version (/revise). */
export function useRevisePlan() {
  const api = usePlanClient();
  return useMutation({ mutationFn: ({ planId, note, changes, remove }) => api.revise(planId, note, changes, remove) });
}

/** CP10 "Renew plan": her draft plan is removed (/discard) and she starts again from CP1. */
export function useDiscardPlan(landId) {
  const api = usePlanClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (planId) => api.discard(planId),
    onSuccess: () => qc.invalidateQueries({ queryKey: qkPlan.plan(landId) }),
  });
}

/** 22 Dec: a land's water sources, soil tests and trees ({ water, soil, trees }), and adding one. */
export function useGround(landId) {
  const api = usePlanClient();
  return useQuery({ queryKey: ['plan', 'ground', String(landId)], enabled: !!api && landId != null, staleTime: 60_000,
    queryFn: () => api.ground(landId) });
}
/** Water sources of other lands within 3 km of a point (22 Dec): a tap on one records that this land uses it. */
export function useGroundNear(landId, at) {
  const api = usePlanClient();
  return useQuery({ queryKey: ['plan', 'ground-near', String(landId), at && `${at.lat.toFixed(3)},${at.lng.toFixed(3)}`],
    enabled: !!api && landId != null && !!at, staleTime: 60_000, queryFn: () => api.groundNear(landId, at.lat, at.lng) });
}
export function useAddGround(landId) {
  const api = usePlanClient();
  const qc = useQueryClient();
  return useMutation({ mutationFn: ({ kind, entry }) => api.addGround(landId, kind, entry),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['plan', 'ground', String(landId)] }) });
}
