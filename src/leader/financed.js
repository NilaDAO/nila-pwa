// Financed (17 Dec, executive decision): what the Members list's Financed sort and G2 read from what the app already
// holds: her crop agreements with an open loan (useUnionShares), their expected sales against what she owes, and her
// land record's crop health per zone (the record's current_cycle, the satellite's health label and advice).

// The repayment outlook of the old app (ccee52c): expected sales over what is owed; below 1 = hard to repay.
export const HARD_TO_REPAY = 1.0;
const BAD_HEALTH = new Set(['stressed', 'underperforming']);
export const HEALTH_TEXT = { excellent: 'Excellent', on_track: 'On track', stressed: 'Stressed', underperforming: 'Underperforming' };

/** Her financed agreements: the shares with an open loan. */
export const financedOf = (entry) => (entry?.shares || []).filter((x) => x.loan && x.loan.left > 0)
  .map((x) => ({ ...x, sow: sowOf(x.token) }));

/** The agreement's sowing day from its token id (FoodToken.packTokenId: bits 172–203, seconds), as yyyy-mm-dd. */
export function sowOf(token) {
  try {
    const s = Number((BigInt(token) >> 172n) & 0xFFFFFFFFn);
    return s > 0 ? new Date(s * 1000).toISOString().slice(0, 10) : undefined;
  } catch { return undefined; }
}

/** Expected sales (kg × the union's price, as Harvests' Est. value) against what is left on those loans.
 *  { sales, owed, ratio } ; ratio null when a price or kg is missing (no warning then). */
export function outlookOf(financed, priceOf) {
  let sales = 0; let owed = 0; let known = true;
  for (const x of financed) {
    const p = priceOf(x.crop_key)?.inrPerKg || 0;
    if (!(x.kg > 0) || !(p > 0)) known = false;
    sales += (x.kg || 0) * p;
    owed += x.loan.left;
  }
  return { sales, owed, ratio: known && owed > 0 ? sales / owed : null };
}

// 17 Dec (executive decision): the record's crop health is the satellite's own reading (its crop and its sowing date
// per zone), not the agreement's. A zone counts only when the record's crop is the agreement's crop and its sowing
// date is within 21 days of the agreement's (the pipeline's own rule for matching a share, _match_food_token).
const MATCH_DAYS = 21;
const cropKey = (c) => String(c || '').toLowerCase().replace(/\s+/g, '_').replace(/^sugarcane_(plant|ratoon)$/, 'sugarcane');
export function matches(p, crop, sow) {
  if (!p?.crop_type || !crop || !sow || !p.sos) return false;
  const days = Math.abs(new Date(p.sos) - new Date(sow)) / 86400e3;
  return cropKey(p.crop_type) === cropKey(crop) && days <= MATCH_DAYS;
}

/** The crop health of the zones of these agreements ({ zones, crop, sow }), from her land record: one entry per zone;
 *  `matched` false when the satellite sees another crop or another sowing date there (then no issue is counted). */
export function healthOf(record, agreements) {
  const alert = new Set((record?.cycles || []).filter((c) => c?.projection?.alert === 'stress_signal')
    .map((c) => String(c.zone_id)));
  const names = Object.fromEntries((record?.zones || []).map((z) => [String(z.zone_id), z.name]));
  const cur = Object.fromEntries((record?.current_cycle || []).map((p) => [String(p.cluster_id), p]));
  const out = [];
  for (const a of agreements) {
    for (const z of (a.zones || []).map(String)) {
      const p = cur[z];
      if (!p || out.some((h) => h.zone === z)) continue;
      const matched = matches(p, a.crop, a.sow);
      out.push({ zone: z, name: names[z] || `Area ${z}`, crop: a.crop, matched, seen: p.crop_type, health: p.health,
        summary: matched ? p.health_summary || p.health_description || '' : '', stress: matched && alert.has(z),
        issue: matched && (BAD_HEALTH.has(p.health) || alert.has(z)),
        // 18 Dec: the water outlook of the record (plan 060 §6): 'short' or 'watch' when matched.
        water: matched && ['short', 'watch'].includes(p.water_outlook?.status) ? p.water_outlook.status : '',
        // 18 Dec: the record's verification (the satellite's own crop and green-up against the claim), whatever `matched`.
        verification: p.verification || null,
        advice: matched ? [['Water', p.water_advice], ['Weeding', p.weeding_advice], ['Fertilizer', p.fertilizer_advice]].filter(([, t]) => t) : [] });
    }
  }
  return out;
}

/** The member's issue for the Financed sort: 'repay' (expected sales below what is owed), 'health', or ''. */
export function issueOf(outlook, health) {
  if (outlook.ratio != null && outlook.ratio < HARD_TO_REPAY) return 'repay';
  if (health.some((h) => h.issue)) return 'health';
  return '';
}

/** The info bar's reason for a member's warning icon. */
export function issueText(issue, outlook, health) {
  const inr = (v) => `₹${Math.round(v).toLocaleString('en-IN')}`;
  if (issue === 'repay') return `Hard to repay: expected sales ${inr(outlook.sales)}, ${inr(outlook.owed)} owed.`;
  const what = (h) => (BAD_HEALTH.has(h.health) ? HEALTH_TEXT[h.health].toLowerCase() : 'off its crop curve');
  return `Crop health: ${health.filter((h) => h.issue).map((h) => `${h.name} ${what(h)}`).join(', ')}.`;
}
