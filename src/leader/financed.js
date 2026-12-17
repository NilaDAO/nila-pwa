// Financed (17 Dec, executive decision): what the Members list's Financed sort and G2 read from what the app already
// holds: her crop agreements with an open loan (useUnionShares), their expected sales against what she owes, and her
// land record's crop health per zone (the record's current_cycle, the satellite's health label and advice).

// The repayment outlook of the old app (ccee52c): expected sales over what is owed; below 1 = hard to repay.
export const HARD_TO_REPAY = 1.0;
const BAD_HEALTH = new Set(['stressed', 'underperforming']);
export const HEALTH_TEXT = { excellent: 'Excellent', on_track: 'On track', stressed: 'Stressed', underperforming: 'Underperforming' };

/** Her financed agreements: the shares with an open loan. */
export const financedOf = (entry) => (entry?.shares || []).filter((x) => x.loan && x.loan.left > 0);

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

/** The crop health of the zones of these agreements, from her land record: one entry per zone with an issue or advice. */
export function healthOf(record, financed) {
  const zones = new Set(financed.flatMap((x) => (x.zones || []).map(String)));
  const alert = new Set((record?.cycles || []).filter((c) => c?.projection?.alert === 'stress_signal')
    .map((c) => String(c.zone_id)));
  const names = Object.fromEntries((record?.zones || []).map((z) => [String(z.zone_id), z.name]));
  return (record?.current_cycle || []).filter((p) => !zones.size || zones.has(String(p.cluster_id))).map((p) => {
    const id = String(p.cluster_id);
    return { zone: id, name: names[id] || `Area ${id}`, health: p.health, summary: p.health_summary || p.health_description || '',
      stress: alert.has(id), issue: BAD_HEALTH.has(p.health) || alert.has(id),
      advice: [['Water', p.water_advice], ['Weeding', p.weeding_advice], ['Fertilizer', p.fertilizer_advice]].filter(([, t]) => t) };
  });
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
