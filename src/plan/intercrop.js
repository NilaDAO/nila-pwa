// Intercrop (9 Dec 2026, executive decision; LOAN_RULES "Intercrop"): a short crop grown with a base crop in the same
// block, part of the base crop's crop agreement (90 % of the base crop, 30 % of the intercrop, the same for every pair).
// On the year row it is the base crop's key with "&<intercrop>" (the node reads the same: nila-sensing plan/intercrop.py).
// The rules mirror plan/intercrop.why_not.

export const SEP = '&';
const FLOODED = ['paddy'];

export const splitInter = (key) => {
  const k = String(key || '');
  const i = k.indexOf(SEP);
  return i < 0 ? [key, null] : [k.slice(0, i) || null, k.slice(i + 1) || null];
};
export const withInter = (key, inter) => (inter ? `${splitInter(key)[0]}${SEP}${inter}` : splitInter(key)[0]);

const low = (c) => String(c?.name || '').toLowerCase();

/** Why `inter` cannot grow with `base` (sown in month `sowMonth`, 1–12), or null. */
export function interWhy(base, inter, cat, sowMonth) {
  const b = cat?.[base]; const i = cat?.[inter];
  if (!b || !i || base === inter) return 'Not an intercrop';
  if (FLOODED.includes(base)) return `Not with ${low(b)}`;
  if (FLOODED.includes(inter)) return `Not with ${low(b)}`;
  if (i.whole_year || i.after || i.fodder) return 'Not an intercrop';
  if (!(i.days > 0) || !(b.days > 0) || i.days >= b.days) return `Longer than ${low(b)}`;
  if (sowMonth && !(i.sow_months || []).includes(sowMonth)) return 'Not sown then';
  return null;
}

/** Diagonal stripes in both crops' colours (bars and cards). */
export const interFill = (a, b) => `repeating-linear-gradient(45deg, ${a} 0 8px, ${b} 8px 16px)`;

/** 9 Dec (revised): an intercrop is its own crop agreement. The money rows of `rows` with each intercrop as a row of
 *  its own (its finance, sale and dates; `intercropOf` the crop it grows with). */
export const withInterRows = (rows = []) => rows.flatMap((r) => (r.intercrop?.finance
  ? [r, { ...r.intercrop, zone: r.zone, zones: r.zones, acres: r.acres, intercropOf: r.crop }] : [r]));
