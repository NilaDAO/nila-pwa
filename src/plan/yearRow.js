// The year row (17 Nov, executive decision): an area's whole plan year is edited as one row on the phone. Each crop
// tapped goes into the first free spot: the next season after the crop before it, from the first month it can be
// sown there and not before the field is free, for its own grow days. A whole-year crop (sugarcane, banana) holds
// the rest of the row and runs on into the next year. Nothing is sent until Update: then the row goes to the node as one change per season (one crop per
// season, as the node plans), so a field never holds two crops at once (sugarcane from October: no green gram in
// March). The sowing rule mirrors nila-sensing plan/engine._sow_date.

import { splitInter } from './intercrop';

export const GREEN_MANURE = { key: 'green_manure', name: 'Green manure', colour: '#7FB069', days: 60,
  sow_months: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], whole_year: false };
export const SLOT_MONTHS = { S1: [10, 11, 12, 1, 2], S2: [3, 4, 5], S3: [6, 7, 8] };
// Bio manure (19 Nov, executive decision): spread once before the next crop on the row, its own crop agreement repaid
// with that crop. It takes no season and no grow days: on the row it sits just before the crop it goes before
// (nila-sensing plan/manure.py: up to 14 days before the sowing, once the field is free).
export const BIO_PREFIX = 'bio_manure:';
export const BIO_MANURES = [
  { key: `${BIO_PREFIX}goat`, type: 'goat', name: 'Goat manure', colour: '#8C6D4F' },
  { key: `${BIO_PREFIX}cow`, type: 'cow', name: 'Cow manure', colour: '#6B5A3E' },
  { key: `${BIO_PREFIX}lake_silt`, type: 'lake_silt', name: 'Lake sludge', colour: '#7A7D6B' },
];
export const isBio = (key) => String(key || '').startsWith(BIO_PREFIX);

/** The row's keys with manure `bio` pinned before the crop at index `i` (bar i is key i): a manure already before that
 *  crop is replaced (19 Nov: a manure can go before any crop on the row, not only the next one tapped). */
export function pegBio(keys, i, bio) {
  // 20 Nov: a green manure is pinned the same way, before the crop and before a bio manure pinned to it (a bio manure
  // is spread just before the sowing); one already before that crop is not replaced (a second one is refused by the row).
  if (bio === GREEN_MANURE.key) {
    const at = i > 0 && isBio(keys[i - 1]) ? i - 1 : i;
    return [...keys.slice(0, at), bio, ...keys.slice(at)];
  }
  const before = i > 0 && isBio(keys[i - 1]);
  const out = keys.filter((_, k) => !(before && k === i - 1));
  out.splice(before ? i - 1 : i, 0, bio);
  return out;
}
const BIO_DAYS = 14;

const day = (d) => (d ? new Date(`${String(d).slice(0, 10)}T00:00:00`) : null);
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
export const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** The plan's seasons as slots: [{ slot, start: Date, months }] in order. */
export const slotsOf = (seasons = []) => seasons.map((s) => ({ slot: s.slot, start: day(s.start), months: SLOT_MONTHS[s.slot] || [] }));

/** The earliest day in the slot the crop may be sown, or null (engine._sow_date). */
export function sowDate(crop, slot, notBefore) {
  const sow = crop?.sow_months || [];
  for (const m of slot.months) {
    if (!sow.includes(m)) continue;
    const y = slot.start.getFullYear() + (m < slot.months[0] ? 1 : 0);
    const first = new Date(y, m - 1, 1);
    const last = new Date(y, m, 0);
    if (notBefore && notBefore > last) continue;
    return notBefore && notBefore > first ? notBefore : first;
  }
  return null;
}

// 9 Dec: a key with an intercrop ("groundnut&black_gram") is placed as its base crop.
export const cropOf = (key, cat) => (key === GREEN_MANURE.key ? GREEN_MANURE : isBio(key) ? BIO_MANURES.find((b) => b.key === key) : cat[splitInter(key)[0]]);

// Sugarcane ratoon (29 Nov, executive decision; mirrors nila-sensing plan/engine.ratoon_why): a crop with `after` grows
// from the stubble, so it follows one of those crops on the same area, from its harvest within a month, in any month,
// at most `max_ratoons` in a row.
const RATOON_GAP_DAYS = 31;
export function ratoonWhy(key, prev, chain, cat) {
  const c = cat[key];
  if (!c?.after) return null;
  if (!c.after.includes(prev)) return 'Follows sugarcane only';
  if (prev === key && chain >= (c.max_ratoons ?? 2)) return `Ratooned ${chain} times: plant new cane`;
  return null;
}

/** The row from the crops tapped, in order: { bars: [{ key, slot, whole, sow, end }], dropped: [key], prev, chain }. A
 *  crop with no room left in the year (or no grow days) is dropped. `free0`: the day the field is free (a crop standing
 *  now); `prev0`: the crop before the row and `ratoons0` the ratoons in a row ending with it (29 Nov, plan `before`). */
export function fill(keys, { seasons, cat, free0 = null, prev0 = null, ratoons0 = 0, today = null }) {
  const slots = slotsOf(seasons);
  const bars = []; const dropped = [];
  let free = day(free0); let next = 0;
  let prev = prev0; let chain = ratoons0 || 0;
  let bio = null;   // a bio manure tapped, waiting for the crop it goes before (its index in bars)
  const t0 = today ? new Date(today.getFullYear(), today.getMonth(), today.getDate()) : (() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); })();
  for (const key of keys) {
    const c = cropOf(key, cat);
    if (isBio(key)) {
      // One before each crop, and only where a crop can still follow.
      if (!c || bio != null || next >= slots.length || bars.some((b) => b.whole)) { dropped.push(key); continue; }
      const at = free || slots[next].start;
      bio = bars.length;
      bars.push({ key, bio: true, waiting: true, slot: null, sow: at, end: addDays(at, BIO_DAYS) });
      continue;
    }
    if (!c || !(c.days > 0) || next >= slots.length) { dropped.push(key); continue; }
    const base = splitInter(key)[0];
    if (ratoonWhy(base, prev, chain, cat)) { dropped.push(key); continue; }
    const gm = key === GREEN_MANURE.key;
    let placed = false;
    for (let i = next; i < slots.length; i += 1) {
      // 18 Nov: a green manure is sown from today at the earliest (it is planned now, not back in October).
      const from = gm && (!free || t0 > free) ? t0 : free;
      const sow = sowDate(c, slots[i], from);
      if (!sow) continue;
      // A ratoon starts from the harvest within a month, or not at all (the stubble is gone).
      if (c.after && free && sow > addDays(free, RATOON_GAP_DAYS)) break;
      const end = addDays(sow, c.days);
      // A whole-year crop (17 Nov) holds every season after it is sown and runs on into the next year (sugarcane
      // after maize); nothing comes after it on the row.
      const freeBefore = free;
      bars.push({ key, slot: slots[i].slot, whole: !!c.whole_year, sow, end, inter: splitInter(key)[1] });
      if (bio != null && !gm) {
        // The waiting bio manure goes before this crop: from 14 days before its sowing, not before the field is free.
        const b = bars[bio]; const from = addDays(sow, -BIO_DAYS);
        const on = freeBefore && freeBefore > from ? freeBefore : from;
        bars[bio] = { ...b, waiting: false, slot: slots[i].slot, sow: on < sow ? on : addDays(sow, -1), end: sow, before: bars.length - 1 };
        bars[bars.length - 1].manure = b.key.slice(BIO_PREFIX.length);
        bio = null;
      }
      // 18 Nov: a green manure does not take its season: the next crop may follow in the same season once it is
      // ploughed in (green manure Oct–Nov, then sugarcane from December).
      free = end; next = c.whole_year ? slots.length : gm ? i : i + 1; placed = true;
      break;
    }
    if (!placed) { dropped.push(key); continue; }
    chain = c.after ? (prev === base ? chain + 1 : 1) : 0;
    prev = base;
  }
  return { bars, dropped, prev, chain };
}
/** The node's change for one area: every season that is not locked gets the row's crop sown in it, Green manure, or
 *  nothing (a whole-year crop: every season). */
export function toChanges(bars, seasons, locked = {}) {
  const whole = bars.find((b) => b.whole);
  const from = whole ? seasons.findIndex((s) => s.slot === whole.slot) : -1;
  const out = {};
  seasons.forEach((s, i) => {
    if (locked[s.slot]) return;
    const here = bars.filter((b) => b.slot === s.slot);
    const cropBar = here.find((b) => b.key !== GREEN_MANURE.key && !b.bio);
    // 9 Dec: a whole-year crop's intercrop goes with its sowing season only.
    const crop = whole && i >= from ? (i === from ? whole.key : splitInter(whole.key)[0]) : (cropBar?.key ?? null);
    const gmFirst = crop && here.some((b) => b.key === GREEN_MANURE.key) && (!whole || i === from || crop !== whole.key);
    // 18 Nov: a green manure before a crop in the same season goes to the node as "green_manure+<crop>".
    const base = gmFirst ? `${GREEN_MANURE.key}+${crop}` : crop ?? (here.some((b) => b.key === GREEN_MANURE.key) ? GREEN_MANURE.key : null);
    // 19 Nov: a bio manure before the crop sown in this season: "bio_manure:<type>+<crop>".
    const sownHere = cropBar && cropBar.slot === s.slot ? cropBar : null;
    out[s.slot] = sownHere?.manure && crop ? `${BIO_PREFIX}${sownHere.manure}+${base}` : base;
  });
  return out;
}

/** An area's row as planned now: the crops (and green manures) after anything locked or standing, in time order,
 *  and the day the field is free for them. */
export function rowOf(plan, zone) {
  const p = plan?.plan || {};
  const locked = p.locked?.[zone] || {};
  const inZone = (r) => (r.zones || [r.zone]).includes(zone);
  const items = []; let free = null; let prev = null;
  const later = (d, crop) => { const t = day(d); if (t && (!free || t > free)) { free = t; prev = crop || null; } };
  for (const st of (p.standing || []).filter((x) => x.zone === zone)) later(st.until, st.crop);
  for (const se of p.seasons || []) {
    for (const r of se.rows.filter(inZone)) {
      if (r.continues) continue;
      if (locked[se.slot]) { later(r.harvest, r.crop); continue; }
      items.push([r.sow || String(se.start).slice(0, 10), r.intercrop ? `${r.crop}&${r.intercrop.crop}` : r.crop]);
    }
  }
  for (const c of (p.soil_cover || []).filter((x) => x.zone === zone && x.kind === 'green_manure')) items.push([c.sow || c.from, GREEN_MANURE.key]);
  // 19 Nov: a bio manure, on its spreading day, just before its crop.
  for (const b of (p.bio_manure || []).filter((x) => x.zone === zone && !locked[x.slot])) items.push([b.on, `${BIO_PREFIX}${b.type}`]);
  items.sort((a, b) => String(a[0]).localeCompare(String(b[0])));
  // 29 Nov: the crop before the row (standing or locked, else the plan's `before`) and its ratoons in a row.
  const before = p.before?.[zone];
  const prev0 = prev || before?.crop || null;
  const ratoons0 = prev0 && prev0 === before?.crop ? (before.ratoons || 0) : (prev0 === 'sugarcane_ratoon' ? 1 : 0);
  return { keys: items.map(([, k]) => k), free0: free ? iso(free) : null, locked, prev0, ratoons0 };
}

const MON3 = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Sowing months as short ranges in the plan year's order (October first): [12, 1, 2] → "Dec–Feb";
 *  [2, 3, 6, 7, 12, 1] → "Dec–Mar, Jun–Jul". */
export function monthRanges(months = []) {
  const order = [10, 11, 12, 1, 2, 3, 4, 5, 6, 7, 8, 9].filter((m) => months.includes(m));
  const runs = [];
  for (const m of order) {
    const r = runs[runs.length - 1];
    if (r && (r[1] % 12) + 1 === m) r[1] = m; else runs.push([m, m]);
  }
  // A run ending in September joins one starting in October (the year wraps): [9, 10, 11] → "Sep–Nov".
  if (runs.length > 1 && runs[runs.length - 1][1] === 9 && runs[0][0] === 10) runs[0][0] = runs.pop()[0];
  return runs.map(([a, b]) => (a === b ? MON3[a - 1] : `${MON3[a - 1]}–${MON3[b - 1]}`)).join(', ');
}

/** Why a crop has no place after the row `keys` (17 Nov): the field is full, its sowing months are in none of the
 *  seasons left, or the field is busy until a later month. Null when it fits. */
export function whyNoRoom(key, keys, { seasons, cat, free0 = null, prev0 = null, ratoons0 = 0, today }) {
  const c = cropOf(key, cat);
  // `today` passed on to fill (31 Dec: it was dropped, so the answer followed the real clock).
  const now = fill(keys, { seasons, cat, free0, prev0, ratoons0, today });
  if (!fill([...keys, key], { seasons, cat, free0, prev0, ratoons0, today }).dropped.includes(key)) return null;
  if (c?.after) return ratoonWhy(key, now.prev, now.chain, cat) || 'Starts within a month of the sugarcane harvest';
  const slots = slotsOf(seasons);
  const real = now.bars.filter((b) => !b.bio);
  const last = real[real.length - 1];
  if (isBio(key)) return now.bars.some((b) => b.bio && b.waiting) ? 'One manure before each crop' : 'Field full this year';
  const next = last ? slots.findIndex((s) => s.slot === last.slot) + (last.key === GREEN_MANURE.key ? 0 : 1) : 0;
  if (!c || !(c.days > 0)) return 'Field full this year';
  if ((last && last.whole) || next >= slots.length) return 'Field full this year';
  const left = slots.slice(next);
  if (!left.some((s) => s.months.some((m) => (c.sow_months || []).includes(m)))) return `Sown ${monthRanges(c.sow_months)} only`;
  const free = last ? last.end : day(free0);
  return free ? `Field busy until ${MON3[free.getMonth()]}` : 'Field full this year';
}
