// The node's border job (oracle O16, nila-sensing docs/stellar/O16.md): her GPS points (R5–R7), the leader's
// check (L1–L4) and the title mint. Signed like /plan (her or the leader's Stellar wallet, SEP-53).
import { signedCall } from '../plan/api';

/** GET /border/mine and /border/job answer the job itself or { job }; GET /border/jobs a list or { jobs }. */
const jobOf = (r) => (r && r.job !== undefined ? r.job : r);
const listOf = (r) => (Array.isArray(r) ? r : r?.jobs || []);

export function borderClient(signer) {
  const call = signedCall(signer);
  return {
    sendPoints: ({ polygon, farm, union, points }) => call('POST', '/border/points', { polygon, farm: farm || undefined, union: union || undefined, points }).then(jobOf),
    // L14 for a smartphone member (29 Oct): the leader sends the points with the account and Polygon address of the
    // member's help QR; without them (sign later, plan 050) the node makes a holding address for her.
    leaderPoints: ({ account, polygon, name, phone, farm, points }) =>
      call('POST', '/border/points/leader', { account: account || '', polygon: polygon || '', name: name || '', phone: phone || '', farm: farm || '', points }).then(jobOf),
    mine: () => call('GET', '/border/mine').then(jobOf),
    // 12 Dec: her own job (or a leader's) deleted before the mint ("I farm land myself" off).
    deleteJob: (id) => call('POST', `/border/job/${id}/delete`, {}),
    jobs: () => call('GET', '/border/jobs').then(listOf),
    job: (id) => call('GET', `/border/job/${id}`).then(jobOf),
    // Sign later (plan 050): a new member's holding address paired with her account at the scan of her QR.
    pairHolder: (placeholder, account) => call('POST', `/border/holder/${placeholder}/member`, { account }),
    preview: (id, field, shape) => call('POST', `/border/job/${id}/preview`, { field, shape }),
    // 13 Nov: the field's soil (1–5) is accepted with its shape.
    accept: (id, field, shape, soil) => call('POST', `/border/job/${id}/decide`, { field, action: 'accept', shape, ...(soil ? { soil } : {}) }).then(jobOf),
    // 19 Nov: the node picks each None fit round's picture and point (no `sat` any more).
    noneFit: (id, field) => call('POST', `/border/job/${id}/decide`, { field, action: 'none_fit' }).then(jobOf),
    remove: (id, field) => call('POST', `/border/job/${id}/decide`, { field, action: 'delete' }).then(jobOf),   // 1 Nov
    // 11 Dec: an accepted field in two of equal size; how 'v' (an up-down cut) or 'h' (across).
    split: (id, field, how) => call('POST', `/border/job/${id}/decide`, { field, action: 'split', shape: how }).then(jobOf),
    retry: (id, field) => call('POST', `/border/job/${id}/decide`, { field, action: 'retry' }).then(jobOf),
    acceptPlan: (id, soil) => call('POST', `/border/job/${id}/decide`, { field: 0, action: 'accept_plan', ...(soil ? { soil } : {}) }).then(jobOf),
    addPlot: (id, field, plot) => call('POST', `/border/job/${id}/decide`, { field, action: 'add_plot', shape: plot }).then(jobOf),
    newField: (id, plot) => call('POST', `/border/job/${id}/decide`, { field: 0, action: 'new_field', shape: plot }).then(jobOf),
    // L2 + Add a point (26 Oct): more fields for an open job, taken on the leader's phone.
    addPoints: (id, points) => call('POST', `/border/job/${id}/points`, { points }).then(jobOf),
    // 13 Nov: soils {field n: 1–5} go with the mint. 3 Dec: tenant no longer (the contact book holds it).
    mint: (id, farm, soils) => call('POST', `/border/job/${id}/mint`, { ...(farm ? { farm } : {}), ...(soils ? { soils } : {}) }).then(jobOf),
    // Land check (4 Nov, LOAN_RULES "Land check before more than ₹1 lakh"): her title's check, and "I placed the sheet".
    landCheck: (titleId) => call('GET', `/border/title/${titleId}/check`),
    sheetPlaced: (titleId) => call('POST', `/border/title/${titleId}/sheet`, {}),
  };
}

/** The shape shown for a field: the accepted one, else the plan's (or a preview's). */
export function shapeFor(field, plan = {}) {
  const id = field.accepted || plan[String(field.n)];
  return field.shapes?.find((s) => s.id === id) || null;
}

export const acres = (a) => `${Number(a || 0).toFixed(2)} acres`;
