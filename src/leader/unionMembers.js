// G1 (board LeaderGrowers): the union's growers for the leader. Membership is holding a land title her union minted
// (LOAN_RULES "Membership"); there is no member list on chain, so the list is built from what the leader can read:
//  - the union's titles on Stellar (node GET /stellar/union/titles: each checked on-chain; holder, farm, record hash),
//  - keypad members the union added (GET /keypad/members, L14) and the open border jobs (GET /border/jobs: name, points),
//  - the approved crop plans of lands she leads, their crop agreements and each share's state on Stellar,
//  - the node's union loan list (O15): what is left to repay and whether it is overdue.
// The map (G1 is a map card) draws every property: her field record's areas per title, and the points of an open
// border job (a small square each, as no shape is accepted yet).
// DESIGN GAPs: no contact book (names from the title's farm or the border job, else "Land <id>" or a short address);
// no "Sold" (no sales yet); crop health (useCropHealth) not shown.
import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useStellarConfig } from '../stellar/hooks';
import { readContract, readFoodTokens, readTitles, sv } from '../stellar/soroban';
import { borderClient } from '../border/api';
import { keypadClient } from '../keypad/api';
import { fromNodeCached, readRecordHashes, recordOutline } from '../plan/record';
import { recordFields, shapeToFields } from '../plan/titleFields';
import { useNilaSigner } from '../wallet/signer';
import { opensOf } from '../loan/MyShares';
import { keptGet, keptPut } from '../shell/kept';
import { accountOfQr } from '../stellar/session';
import { scannedAccount } from '../stellar/receive';
import { useProvider } from '../hooks/useWallet.ts';
import { readLandsAgreements } from '../plan/chainAgreements';

const U = 10_000_000;
const n = (v) => Number(BigInt(v ?? 0)) / U;
const FLAG_OVERDUE = 1;
const FLAG_CLOSED = 4;
const FLAG_DRAWN = 8;
const short = (g) => (g ? `${g.slice(0, 4)}…${g.slice(-4)}` : '');
// ~25 m square around a sent field point (an open border job has no accepted shape yet).
const square = ({ lat, lng }) => {
  const d = 0.000225; const e = d / Math.cos((lat * Math.PI) / 180);
  return [[lng - e, lat - d], [lng + e, lat - d], [lng + e, lat + d], [lng - e, lat + d], [lng - e, lat - d]];
};
// One property as one geometry: the record's outline, else all its areas together.
const outline = (record) => recordOutline(record)
  || { type: 'MultiPolygon', coordinates: (record?.zones || []).flatMap((z) => (z.geometry?.type === 'Polygon' ? [z.geometry.coordinates]
    : z.geometry?.type === 'MultiPolygon' ? z.geometry.coordinates : [])) };

// Her land as on her title (24 Oct, the leader's Assets map): the title's fields from its metadata (the node's `shape`),
// else the record's fields or areas.
// land (16 Nov): the title's name on each field, for the border overlap warning ("Overlap with <land>").
// 3 Dec: the title's property outline too (its metadata's, else the record's), for Route to the field.
const addFields = (m, tf, land, record) => {
  if (tf?.fields?.length) m.fields.push(...tf.fields.map((f) => ({ ...f, land })));
  const out = tf?.outline || recordOutline(record);   // a title minted without an outline: its record's
  if (out) (m.outlines ||= []).push(out);
};
// A title whose field record is not built yet (28 Oct): its place on the map is the title's own outline (else its
// fields), as the Assets map draws it, so the Members map and G2 show the land too.
const addTitlePlace = (m, t, tf) => {
  if (!tf) return;
  const shapes = tf.outline ? [tf.outline] : tf.fields.map((f) => f.geometry);
  shapes.forEach((geometry, i) => m.places.push({ id: `land-${t.title_id}${i ? `-${i}` : ''}`, geometry }));
};

// Joined on this phone (7 Nov): the leader's scan sent her set_union; the node reads a "no" again only after 10
// minutes, so the scan's own result hides G2's "Not joined yet" and the Tasks row at once.
const JOINED = 'nila.joinedHere';
export function joinedHere(address) {
  try { return !!address && (JSON.parse(localStorage.getItem(JOINED) || '[]')).includes(address); } catch { return false; }
}
export function markJoined(address) {
  try { const l = JSON.parse(localStorage.getItem(JOINED) || '[]'); if (!l.includes(address)) localStorage.setItem(JOINED, JSON.stringify([...l, address].slice(-200))); } catch { /* private */ }
}

// The list as it was last seen, kept on the phone per account and union (22 Oct): G1 shows it at once on the next open
// and refreshes it in the background. Only the list fields are kept (no field records), so it stays small.
const cacheKey = (acct, union) => `nila.members.${union}.${acct}`;
const KEEP = ['key', 'address', 'name', 'phone', 'lands', 'loans', 'places', 'outlines', 'fields', 'note', 'job', 'titleId', 'recordHash', 'route', 'label', 'joined', 'keypadId', 'formerTitle', 'formerPolygon'];
function readKept(acct, union) {
  try { const v = JSON.parse(localStorage.getItem(cacheKey(acct, union)) || 'null'); return Array.isArray(v) ? v : undefined; } catch { return undefined; }
}
// The node's rows as last seen, with the list's change counter (25 Oct), kept in IndexedDB: only rows changed since
// that counter are asked for (GET /stellar/union/members?since=N) and merged in.
const rowsKey = (acct, union) => `members.${union}.${acct}`;
async function nodeRows(api, acct, union) {
  const kept = await keptGet(rowsKey(acct, union));
  const node = await api.unionMembers(kept?.seq).catch(() => null);
  if (!Array.isArray(node?.members)) return kept?.rows;
  let rows;
  if (node.full || !kept) rows = Object.fromEntries(node.members.map((r) => [r.key || r.address, r]));
  else {
    rows = { ...kept.rows };
    for (const r of node.members) rows[r.key || r.address] = r;
    for (const k of node.removed || []) delete rows[k];
  }
  keptPut(rowsKey(acct, union), { seq: node.seq || 0, rows });
  return rows;
}
function keep(acct, union, list) {
  try { localStorage.setItem(cacheKey(acct, union), JSON.stringify(list.map((m) => Object.fromEntries(KEEP.map((k) => [k, m[k]]))))); } catch { /* full or private mode */ }
}

/** Her land titles in order, the route id (#/members/<id>: her title id, else her account, else her keypad id) and
 *  the row's label; overdue members first. */
const finish = (members) => members.map((m) => {
  const lands = [...m.lands].sort((a, b) => a - b);
  const route = m.titleId || lands[0] || m.address || `k${m.key.replace(/^keypad:/, '')}`;
  return { ...m, lands, route: String(route), // 15 Nov: a member whose title was removed keeps her name, else the removed title's land, never her C address.
    label: m.name || (lands.length ? `Land ${lands.join(', ')}` : m.formerTitle != null ? `Land ${m.formerTitle}` : m.address ? short(m.address) : m.phone || 'New member') };
}).sort((a, b) => b.loans.some((x) => x.overdue) - a.loans.some((x) => x.overdue) || a.label.localeCompare(b.label));

/** 26 Nov: the leader who adds or joins a member puts her in this phone's list at once, as a row of its own; other
 *  leaders get her from the node at their next ask, as before. `k`: the node's keypad member ({ id, name, phone,
 *  account }). The next answer from the node replaces the row (same key `keypad:<id>`, or her account once joined). */
// Rows this phone added (26 Nov), kept until the node lists them too: the minute refresh must not drop them.
const PENDING = 'nila.members.pending';
const readPending = () => { try { return JSON.parse(localStorage.getItem(PENDING) || '[]'); } catch { return []; } };
const writePending = (v) => { try { localStorage.setItem(PENDING, JSON.stringify(v)); } catch { /* this session only */ } };
const samePending = (p, x) => (p.id && x.keypadId === p.id) || (p.account && x.address === p.account);
/** The node's list plus this phone's added rows it does not hold yet (a day at most). */
function withPending(list) {
  const now = Date.now();
  const left = readPending().filter((p) => now - (p.at || 0) < 86_400_000 && !list.some((x) => samePending(p, x)));
  writePending(left);
  if (!left.length) return list;
  return finish([...list, ...left.map((k) => ({ key: k.account || `keypad:${k.id}`, address: k.account || '', name: k.name || '',
    phone: k.phone || '', lands: new Set(), loans: [], places: [], fields: [], note: k.account ? 'Joined' : 'SMS sent',
    keypadId: k.id || undefined, joined: k.account ? true : undefined }))]);
}

export function addLocalMember(qc, k) {
  if (!k?.id && !k?.account) return;   // 26 Nov: also a member joined from her QR (Members scan): her account, no keypad row
  const pend = readPending().filter((p) => !samePending(p, { keypadId: k.id, address: k.account }) && !(k.id && p.id === k.id));
  writePending([...pend, { id: k.id || null, account: k.account || null, name: k.name || '', phone: k.phone || '', at: Date.now() }]);
  qc.setQueriesData({ queryKey: ['stellar', 'unionMembers'] }, (list) => {
    if (!Array.isArray(list)) return list;
    const at = list.findIndex((x) => (k.id && x.keypadId === k.id) || (k.account && x.address === k.account));
    if (at >= 0) {
      return finish(list.map((x, i) => (i !== at ? x : { ...x, address: k.account || x.address, name: k.name || x.name,
        phone: k.phone || x.phone, joined: k.account ? true : x.joined, note: x.lands?.length ? x.note : k.account ? 'Joined' : x.note })));
    }
    return finish([...list, { key: k.account || `keypad:${k.id}`, address: k.account || '', name: k.name || '', phone: k.phone || '',
      lands: new Set(), loans: [], places: [], fields: [], note: k.account ? 'Joined' : 'SMS sent', keypadId: k.id || undefined, joined: k.account ? true : undefined }]);
  });
}

/** G1's list (22 Oct, lean): the union's titles, keypad members, open border jobs and the loan list, with each loan's
 *  state from one batched read of its crop agreement (the loan sits inside it). Crop agreements per member are read only on
 *  G2 (useMemberShares), so G1 waits on no mint list and no per-token read. */
export function useUnionMembers(api) {
  const s = useNilaSigner();
  const { provider } = useProvider();
  const { data: cfg } = useStellarConfig();
  const acct = s?.stellarAddress || '';
  return useQuery({
    queryKey: ['stellar', 'unionMembers', cfg?.union], enabled: !!api && !!s?.signHash && !!cfg?.contracts?.fund_core,
    // 18 Dec (executive decision, lazy): asked when a screen that shows it opens, at most once in 10 minutes (only the rows
    // changed since), and on the refresh icon; no timer. The leader's own actions update it at once.
    staleTime: 10 * 60_000,
    placeholderData: () => (cfg?.union && acct ? readKept(acct, cfg.union) : undefined),
    queryFn: async () => {
      // The node's compact members list (map-centred lane, 23 Oct): one row per member, with its crop agreements (25 Oct);
      // the property outlines from the records kept on this phone. Until the node has it (404), the list is built
      // from the lists below. Kept on the phone with its change counter: only changed rows are fetched (25 Oct).
      const rows = await nodeRows(api, acct, cfg.union);
      // 9 Dec (executive decision: Polygon is the place of the record hash): every member's record hash read on Polygon
      // as this leader, in one call (the leader is on the title contract's viewer list); not readable → the hash the
      // node lists (the Stellar copy).
      const ids = rows ? Object.values(rows).flatMap((r) => (r.titles || []).map((t) => t.title_id)) : [];
      const poly = rows ? await readRecordHashes(provider, ids, s?.evmAddress) : null;
      const hashOf = (t) => (poly && t.title_id in poly ? poly[t.title_id] : t.record_hash);
      if (rows) {
        const list = finish(await Promise.all(Object.values(rows).map(async (r) => {
          const m = { key: r.key || r.address, address: r.address || '', name: r.name || '', phone: r.phone || '', lands: new Set(), places: [], fields: [],
            note: r.note || '', job: r.job, nextHarvest: r.next_harvest || null, shareCounts: r.shares || {},
            seq: r.seq || 0, shareList: r.share_list || [], keypadId: r.keypad_id || undefined,
            formerTitle: r.former_title ?? undefined,   // 13 Nov: her title was burned; she stays in the list
            formerPolygon: r.former_polygon || undefined,   // 15 Nov: her Polygon address, so a new title needs no QR scan
            // Her account names the union (7 Nov): false for a moved member until the leader scans her help QR; undefined unknown.
            joined: r.joined === false && joinedHere(r.address) ? true : r.joined,
            loans: (r.loans || []).map((l) => ({ token: String(l.token_id).toLowerCase().replace(/^0x/, '').padStart(64, '0'), left: Number(l.left ?? l.cash ?? 0), overdue: !!l.overdue, due: Number(l.due || 0) })) };
          await Promise.all((r.titles || []).map(async (t) => {
            m.lands.add(t.title_id);
            const h = hashOf(t);
            const record = h ? await fromNodeCached(h).catch(() => null) : null;
            if (record) { m.places.push({ id: `land-${t.title_id}`, geometry: outline(record) }); if (!m.record) Object.assign(m, { record, recordHash: h, titleId: t.title_id }); }
            addFields(m, shapeToFields(t.shape) || recordFields(record), t.farm || `Land ${t.title_id}`, record);
            if (!record) addTitlePlace(m, t, shapeToFields(t.shape));
          }));
          return m;
        })));
        if (acct) keep(acct, cfg.union, list);
        return withPending(list);
      }
      const by = new Map();
      const get = (key) => {
        if (!by.has(key)) by.set(key, { key, address: /^[GC]/.test(key) ? key : '', name: '', phone: '', lands: new Set(), loans: [], places: [], fields: [], note: '' });
        return by.get(key);
      };
      const border = borderClient(s);
      const [titles, keypad, jobs, loanList] = await Promise.all([
        // 18 Dec: from the indexer and the chain first (stellar/titles.js); the node adds name and shape.
        import('../stellar/titles').then(({ loadUnionTitles }) => import('../wallet/phoneKey').then(({ indexerUrl }) => loadUnionTitles({
          union: cfg.union, indexer: indexerUrl(cfg),
          readTitles: (ids) => readTitles(cfg, ids),
          fromNode: async () => (await api.unionTitles()).titles || [],
        }))).catch(() => []),
        // Not a smartphone member's row (4 Nov recovery rows; 15 Nov the app-link row of Add a member): she is already a row
        // under her account or her border job.
        keypadClient(s).list().then((r) => (r.members || []).filter((k) => k.phone_type !== 'smartphone')).catch(() => []),
        border.jobs().then((r) => r || []).catch(() => []),
        api.unionLoans().then((r) => r.loans || []).catch(() => []),
      ]);
      const keyOf = Object.fromEntries(keypad.filter((k) => k.device && k.account).map((k) => [`keypad:${k.id}`, k.account]));
      const hexes = loanList.map((l) => String(l.token_id).toLowerCase().replace(/^0x/, '').padStart(64, '0'));
      const poly2 = await readRecordHashes(provider, titles.map((t) => t.title_id), s?.evmAddress);
      const hashOf2 = (t) => (poly2 && t.title_id in poly2 ? poly2[t.title_id] : t.record_hash);
      const [, , fts] = await Promise.all([
        // Titles: the membership, and each property on the map from its field record.
        Promise.all(titles.map(async (t) => {
          const m = get(t.holder); m.lands.add(t.title_id); m.name = m.name || t.farm || '';
          const h = hashOf2(t);
          const record = h ? await fromNodeCached(h).catch(() => null) : null;
          if (record) { m.places.push({ id: `land-${t.title_id}`, geometry: outline(record) }); if (!m.record) Object.assign(m, { record, recordHash: h, titleId: t.title_id }); }
          addFields(m, shapeToFields(t.shape) || recordFields(record), t.farm || `Land ${t.title_id}`, record);
          if (!record) addTitlePlace(m, t, shapeToFields(t.shape));
        })),
        Promise.all(jobs.map(async (j) => {
          if (!j.member) return;
          // A keypad member is one row under the phone's account once it is set up (26 Oct), not a "Joining" twin.
          const m = get(keyOf[j.member] || j.member); m.name = m.name || j.farm || j.name || ''; m.job = j.id;
          if (!m.lands.size) m.note = `Fields sent · ${j.fields} field${j.fields === 1 ? '' : 's'} · borders ${j.status === 'minting' ? 'done, title on its way' : 'to check'}`;
          const full = await border.job(j.id).catch(() => null);
          const pts = (full?.job || full)?.fields || [];
          if (!m.places.length && pts.length) {
            m.places.push({ id: `job-${j.id}`, geometry: { type: 'MultiPolygon', coordinates: pts.filter((f) => f.point).map((f) => [square(f.point)]) } });
          }
        })),
        hexes.length ? readFoodTokens(cfg, cfg.union, hexes).catch(() => ({})) : {},
      ]);
      for (const k of keypad) {
        const m = get(k.device && k.account ? k.account : `keypad:${k.id}`); m.name = m.name || k.name || ''; m.phone = k.phone || '';
        m.keypadId = k.id;   // her keypad row: the leader takes her points again for a new title (13 Nov)
        if (!m.lands.size) m.note = k.account ? 'Joined' : k.device ? 'Keypad phone set up' : k.link?.opened ? 'Opened the link' : 'SMS sent';
      }
      // Loans: what is left and whether it is overdue, from the loan inside its crop agreement (one batched read).
      loanList.forEach((l, i) => {
        const g = fts[hexes[i]]?.loan;
        if (!g || (Number(g.flags ?? 0) & FLAG_CLOSED)) return;
        const left = n(g.principal) - n(g.principal_paid) + n(g.interest_accrued) - n(g.interest_paid);
        get(l.borrower).loans.push({ token: hexes[i], left, overdue: !!(Number(g.flags ?? 0) & FLAG_OVERDUE) });
      });
      const list = finish([...by.values()]);
      if (acct) keep(acct, cfg.union, list);
      return withPending(list);
    },
  });
}

/** The union's crop agreements per member (25 Oct): from the members list's rows (token, crop, area, season, window —
 *  no mint list per plan), with each share's state on Stellar. Chain reads are kept on this phone and read again only
 *  for members whose row changed since the last read (their counter), in batches of 100; `fresh`: one member whose
 *  shares are always read again (her G2, so a share just drawn on her own phone does not still offer Take up). */
// 20 Nov: crop agreements taken up on this phone: read again at the next refresh (their kept read said "not drawn"),
// so the Cash map's "Taken up" counts them at once instead of after the node changes the member's row.
const drawnHere = new Set();
const normHex = (t) => String(t).toLowerCase().replace(/^0x/, '').padStart(64, '0');
export const markDrawn = (token) => { if (token) drawnHere.add(String(token).toLowerCase().replace(/^0x/, '').padStart(64, '0')); };

export function useUnionShares(api, { fresh } = {}) {
  const { data: cfg } = useStellarConfig();
  const { provider } = useProvider();
  const members = useUnionMembers(api);
  const nodeList = members.data;
  const q = useQueryClient();
  const at = members.dataUpdatedAt;
  useEffect(() => {
    if (at) q.invalidateQueries({ queryKey: ['stellar', 'unionShares', cfg?.union, fresh || ''], exact: true });
  }, [at]); // eslint-disable-line react-hooks/exhaustive-deps
  return useQuery({
    // 18 Dec: a key that stays the same, so the kept answer shows at once on the next open (it held the member list's
    // time, which a new start never matched); a new member list reads again (the effect below).
    queryKey: ['stellar', 'unionShares', cfg?.union, fresh || ''],
    enabled: !!api && !!cfg?.contracts?.fund_core && Array.isArray(nodeList),
    staleTime: 2 * 60_000, placeholderData: (prev) => prev,
    queryFn: async () => {
      const now = Date.now() / 1000;
      // Which crop agreements a member has comes from the chain (9 Dec: no agreements on chain = no plan): her lands'
      // FoodTokens on Polygon, two Multicall reads for the union. The node's rows only name them (crop, area, season);
      // an entry the chain does not hold is dropped, one the node does not know is shown from its token. A Stellar
      // lapse keeps its share (the oracle then burns it on Polygon). Polygon unread: the node's list as before.
      const lands = nodeList.flatMap((m) => [...(m.lands || [])]);
      const onChain = provider && lands.length ? await readLandsAgreements(provider, lands).catch(() => null) : null;
      const list = onChain ? nodeList.map((m) => {
        const mine = [...(m.lands || [])].flatMap((l) => onChain[l] || []);
        const live = new Set(mine.map((t) => t.hex));
        const known = new Set((m.shareList || []).map((x) => normHex(x.token)));
        const kept = (m.shareList || []).filter((x) => live.has(normHex(x.token)) || x.state === 'lapsed');
        const added = mine.filter((t) => !known.has(t.hex)).map((t) => ({ token: t.hex, crop: t.crop.toLowerCase(),
          name: t.crop ? t.crop.replace(/_/g, ' ') : 'Crop agreement', sow: new Date(t.sos * 1000).toISOString().slice(0, 10),
          harvest: t.harvestTs ? new Date(t.harvestTs * 1000).toISOString().slice(0, 10) : undefined, zones: [], state: 'chain' }));
        return { ...m, shareList: [...kept, ...added] };
      }) : nodeList;
      const key = `chain.${cfg.union}`;
      const kept = (await keptGet(key)) || { seqs: {}, fts: {} };
      const need = [];
      for (const m of list) {
        const again = m.key === fresh || kept.seqs[m.key] !== m.seq;
        for (const x of m.shareList || []) if (again || !(x.token in kept.fts) || drawnHere.has(String(x.token).toLowerCase())) need.push(x.token);
      }
      drawnHere.clear();
      const read = need.length ? await readFoodTokens(cfg, cfg.union, need).catch(() => null) : {};
      const fts = { ...kept.fts };
      if (read) for (const t of need) fts[t] = read[t] || null;
      keptPut(key, { seqs: read ? Object.fromEntries(list.map((m) => [m.key, m.seq])) : kept.seqs, fts });
      const by = {};
      for (const m of list) {
        if (!m.address || !(m.shareList || []).length) continue;
        const shares = m.shareList.map((x) => {
          const ft = fts[x.token];
          const flags = Number(ft?.loan?.flags ?? 0);
          const drawn = ft ? !!(flags & FLAG_DRAWN) : ['financed', 'overdue', 'repaid'].includes(x.state);
          // Her loan read from the share itself (23 Oct): a fresh draw is not in the node's loan list until its next sync.
          const g = ft?.loan || {};
          const loan = drawn && ft && !(flags & FLAG_CLOSED)
            ? { token: x.token, principal: n(g.principal), left: n(g.principal) - n(g.principal_paid) + n(g.interest_accrued) - n(g.interest_paid), overdue: !!(flags & FLAG_OVERDUE) } : null;
          // Its window (25 Oct): Ready from its opening (a week before its sowing window) until the last draw date.
          const from = ft ? opensOf(ft) : Number(x.open || 0);
          // Attested before the last-date rule (25 Oct): no last date on-chain, so never lapsed.
          const final = ft ? Number(ft.final_date || 0) : Number(x.final || 0);
          const lapsed = !drawn && (!!ft?.lapsed || (final > 0 && now > final));
          return { token: x.token, planId: x.plan_id, crop: x.name || String(x.crop).replace(/_/g, ' '), colour: x.colour, area: x.area,
            zones: x.zones || [], harvest: x.harvest, kg: x.kg, slot: x.slot, from, final, drawn, loan, lapsed,
            // 18 Nov: held for the land check (not attested yet): listed, never ready to take up.
            held: x.state === 'land_check' ? 'land_check' : undefined,
            // 9 Dec: minted on Polygon but not attested on Stellar yet (no fact read): listed, not ready to take up.
            ready: !drawn && !lapsed && now >= from && x.state !== 'land_check' && !(x.state === 'chain' && !ft),
            // The harvest the oracle reported for a financed share (fund_core maturity, 25 Oct: H2's harvested dots).
            harvested: Number(ft?.loan?.maturity_ts || 0), crop_key: x.crop, state: x.state,
            cash: ft ? n(ft.amount) : (x.cash ?? null) };   // the attested cash to collect (17 Nov, G2's row)
        });
        by[m.address] = { planId: shares.find((x) => x.ready)?.planId || shares[shares.length - 1]?.planId, shares };
      }
      return by;
    },
  });
}

/** G2: the due date of each of her loans (fund_core.due_date), read only for her. */
export function useLoanDues(loans) {
  const { data: cfg } = useStellarConfig();
  const tokens = (loans || []).map((l) => l.token);
  return useQuery({
    queryKey: ['stellar', 'loanDues', cfg?.union, tokens.join(',')], enabled: !!cfg?.contracts?.fund_core && tokens.length > 0,
    staleTime: 60_000,
    queryFn: async () => Object.fromEntries(await Promise.all(tokens.map(async (t) => [t,
      // null: the read failed (SCF T2 row 25; G2 says "Not loaded"); 0: no due date yet (no end of season reported).
      await readContract(cfg, 'fund_core', 'due_date', [sv.address(cfg.union), sv.bytes32(t)]).then((v) => Number(v || 0)).catch(() => null)]))),
  });
}

/** Her wallet QR (A1a: a Stellar address, possibly as a stellar: / web+stellar: URI) → that address. */
// An address QR, a pasted address, or the member's help QR (26 Oct: the one QR at the office carries the account).
export const addressFromQr = (text) => accountOfQr(text) || (String(text || '').match(/[GC][A-Z2-7]{55}/) || [])[0] || '';

/** As addressFromQr, but a G… (an ID-checked account's QR shows her key, 30 Nov) gives the account behind it: '' when the
 *  QR has no address, null when the address has no Nila account. */
export async function accountFromQr(cfg, text) {
  const a = addressFromQr(text);
  return a ? scannedAccount(cfg, a) : '';
}
