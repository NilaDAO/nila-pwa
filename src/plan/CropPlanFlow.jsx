// The crop plan (P4a): CP3 intro → CP4–CP7 intake → CP8 making → CP9 why → CP10 plan → CP11 terms →
// CP12 waiting for the leader (nila-design boards CropPlanIntro … CropPlanPending-590i). Copy from the
// boards; DESIGN GAPs: no map yet (P4c), no suggested crops on CP4 (no source), CP9 shows the
// engine's one explanation text (16 Oct), CP6/CP5 answers mapped to numbers/keys in hooks.js.
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useStalled } from '../shell/useStalled';
import ErrorFull from '../shell/ErrorFull';
import { Bouncing } from '../register/RegFrame';
import { Loading } from '../register/Boot';
import { useQueryClient } from '@tanstack/react-query';
import { useNilaSigner } from '../wallet/signer';
import { C, FONT, R } from '../shell/tokens';
import { Steps as NumberedSteps } from '../shell/MessageSlider';   // G2's numbered steps (14 Nov)
import { KV } from '../loan/AssetParts';
import { useLandAgreements, planOnChain } from './chainAgreements';
import { COWS, LAND_ROLE, mergedPlan, qkPlan, useAcceptPlan, useApprovePlan, useCropCatalogue, useCropChain, useCropPlan, useDiscardPlan, useExtendPlan, useLandTitles, usePlanClient, usePlanJob, useRevisePlan, useSubmitIntake } from './hooks';
import { CheckRow, Choice, Notice, Primary, Section, Sheet, Steps, inr, muted } from './ui';
import { Sheet as BaseSheet } from './ui';
import { StyleSwitch } from '../leader/MapLegend';
import { BasisDrawer, BasisList, Drawer, InfoButton } from './Drawer';
import { useChangeUntil, useMintCropShares } from './mint';
import { NoticeScreen, TxScreens } from '../stellar/TxStatus';
import MoneyChart, { repayment } from './MoneyChart';
import { areasOf, summarize, useFieldRecord } from './record';
import { useTitleName } from './hooks';
import { useStellarTitles } from '../stellar/hooks';
import AreaMap from './AreaMap';
import { neighboursOf } from './neighbours';
import { fieldsMap, useTitleFields } from './titleFields';
import CropsStep from './CropsStep';
import { EDIT_TEXT } from './editTexts';
import Segmented from '../shell/Segmented';
import { BIO_MANURES, GREEN_MANURE, cropOf, fill, isBio, pegBio, rowOf, slotsOf, toChanges, whyNoRoom } from './yearRow';
import { interFill, interWhy, splitInter, withInter } from './intercrop';
import { ordered, rowAdvice } from './rowAdvice';
import { presets } from './areaPresets';
import { AreaCard, PlanChart, ProsCons, SEASON, SlideBar, sortedCrops, fmtKg, firstRecordYear, isRatoon, pastLabels, planYear, rowsInSeason, yearLabel, zonesOf } from './PlanResult';
import ActivePlan, { currentSeason, InfoFooter } from './ActivePlan';
import CropHealth from './CropHealth';
import { seasonsCounted, seasonsOff, yearSeasons } from './seasonChips';
import { assisted, useMyShares } from '../loan/MyShares';
import RoundButton from '../shell/RoundButton';
import ReadAloud from './ReadAloud';
import { MembersIcon as SearchIcon, RefreshIcon, ScanIcon } from '../shell/icons';
import ClearButton from '../shell/ClearButton';
import { localNames } from './cropNames';
import { useUnionInfo } from '../shell/SettingsParts';
import HelpQr from '../loan/HelpQr';
import { titlePending, useMyBorderJob } from '../border/hooks';
import { unionCentre } from '../leader/unionMap';
import { useUnionOffice } from '../union/office';
import { useUnionMembers } from '../leader/unionMembers';
import { useContactBook } from '../union/hooks';
import { LocalName } from './cropNames';

// The year row's tabs (5 Dec, plan 055): the catalogue's group decides a crop's tab; the other groups are on Crops.
const ROW_TABS = [['crops', 'Crops'], ['vegetables', 'Vegetables'], ['greens', 'Greens'], ['flowers', 'Flowers'], ['manures', 'Manures'], ['intercrops', 'Intercrops']];
const TAB_OF_GROUP = { vegetable: 'vegetables', greens: 'greens', flower: 'flowers' };
const tabOf = (c) => TAB_OF_GROUP[c?.group] || 'crops';
// What is on the land now (6 Dec): the same crop tabs, and the land covers (Empty, trees, water …) on their own tab.
const NOW_TABS = [...ROW_TABS.filter(([v]) => v !== 'manures' && v !== 'intercrops'), ['covers', 'Land cover']];   // 14 Dec: no Intercrops tab here (it was empty)

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function Making({ jobId, onDone, onError, label = 'Making your crop plan' }) {
  const job = usePlanJob(jobId);
  const [secs, setSecs] = useState(0);
  useEffect(() => { const t = setInterval(() => setSecs((s) => s + 1), 1000); return () => clearInterval(t); }, []);
  useEffect(() => {
    if (job.data?.status === 'done') onDone(job.data.plan_id);
    if (job.data?.status === 'error') onError(job.data.error);
  }, [job.data, onDone, onError]);
  // Board CropPlanMaking (CP8): the bouncing Nila logo (the same bounce as R14), then the counter and "Time passed".
  return (
    <div style={{ textAlign: 'center' }}>
      <Bouncing top={42} bottom={8} label={label} />
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
        <span aria-label="Time passed" style={{ fontSize: 32, fontWeight: 700, lineHeight: 1.2, fontVariantNumeric: 'tabular-nums' }}>{Math.floor(secs / 60)}:{String(secs % 60).padStart(2, '0')}</span>
        <span style={muted}>Time passed</span>
      </div>
    </div>
  );
}

const secondaryBtn = { flex: 1, height: 44, borderRadius: 12, border: 0, background: C.raised, color: C.text, fontWeight: 700, fontSize: 14, fontFamily: FONT, cursor: 'pointer' };

/** An edited plan's conditions (16 Nov): the node's hard facts, each ticked by the user before the plan is accepted.
 *  ticks: the keys ticked (`c:<condition id>`, shared with CP11's checks). */
function Conditions({ plan, ticks, onTick }) {
  const conds = plan.plan.conditions || [];
  if (!conds.length) return null;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 14 }}>
      <span style={{ fontSize: 14, fontWeight: 700 }}>{EDIT_TEXT.conditions}</span>
      {conds.map((c) => <CheckRow key={c.id} on={ticks.has(`c:${c.id}`)} onClick={() => onTick(`c:${c.id}`)}>{c.text}</CheckRow>)}
    </div>
  );
}

/** The ids of the conditions ticked, and whether all of them are. */
const condTicks = (plan, ticks) => {
  const ids = (plan?.plan?.conditions || []).map((c) => c.id);
  const on = ids.filter((id) => ticks.has(`c:${id}`));
  return { ids: on, all: on.length === ids.length };
};

// 16 Nov: chips (the season chips, as on the approved plan) above the chart; `off` = the season indices whose chip is
// off: the chart dims them (`slots`, the chips that are on) and the money rows and the table leave them out.
function PlanView({ plan, record, checked, onAccept, readOnly, crops, changing, onCrop, pending = {}, onUpdate, areaNo = (z) => z, areaName = (z) => `Area ${areaNo(z)}`, acceptLabel = 'Accept the plan', y0, onArea, ticks = new Set(), onTick, off, slots }) {
  const p = plan.plan;
  const zones = Object.keys(p.proposal);
  // A green manure is its own crop agreement (4 Nov): seed in cash, machine vouchers, repaid with the next crop.
  // 17 Nov: the money table always holds every season and the whole plan's totals; the season on the map is marked.
  const { seasons, gm } = seasonsCounted(p);
  // What a season costs is what Nila finances (12 Nov: no ₹10,000 cap anywhere): cash plus machine vouchers.
  const cost = (f) => f.cash + f.voucher_value;
  const total = [...seasons, { rows: gm }].reduce((a, s) => {
    const sum = s.rows.reduce((b, r) => ({ cash: b.cash + cost(r.finance), financed: b.financed + r.finance.cash + r.finance.voucher_value, interest: b.interest + r.finance.interest }), { cash: 0, financed: 0, interest: 0 });
    return { cash: a.cash + sum.cash, financed: a.financed + sum.financed, interest: a.interest + sum.interest };
  }, { cash: 0, financed: 0, interest: 0 });
  const vouchersAll = [...seasons, { rows: gm }].reduce((a, s) => a + s.rows.reduce((b, r) => b + (r.finance.voucher_value || 0), 0), 0);
  const lastDue = seasons.flatMap((s) => s.rows.map((r) => r.finance.due)).sort().pop();
  const rate = (p.trees?.effective_rate_bp ?? 1250) / 100;
  const [wide, setWide] = useState(false);   // 17 Nov: the money table extended
  const sales = seasons.reduce((a, se) => a + se.rows.reduce((b, r) => b + (r.net_value ?? r.value ?? 0), 0), 0);
  const order = [...zones].sort((a, b) => Number(areaNo(a)) - Number(areaNo(b)));
  return (
    <>
      {/* The overview (12 Nov): every area's year on one chart; 17 Nov: one money table (seasons, then the totals). */}
      <PlanChart plan={plan} record={record} zones={order} areaName={areaName} checked={checked} y0={y0} crops={crops} pending={pending} onArea={onArea} slots={slots} />
      <hr style={{ height: 1, background: C.raised, border: 0, margin: '16px 0 12px' }} />
      {/* 17 Nov: one table — each season with its use-by date, then financed, machine vouchers and sales, each with the
          last use-by date; the season chips on the map filter it. No ₹10,000 cap (12 Nov): what Nila finances is shown. */}
      {(() => {
        const rowsBy = seasons.map((s) => {
          // A green manure is counted in the season it grows in (5 Nov), as that season's crops are.
          const gmHere = gm.filter((c) => (c.slots || [])[0] === s.slot);
          const all = [...s.rows, ...gmHere];
          const sows = new Set(all.map((r) => r.sow).filter(Boolean));
          // "Use it by" (25 Oct): the season's last draw date, from its shares' planned sowing.
          const by = (p.shares || []).filter((sh) => sows.has(sh.from_date) && sh.final_date).map((sh) => sh.final_date).sort().pop();
          // 9 Dec: each crop agreement of the season (its crop, its own use-by, its amount), listed when there is
          // more than one: an intercrop is drawn and repaid apart from the crop it grows with.
          const parts = all.filter((r) => r.finance && cost(r.finance) > 0).map((r) => ({ name: r.name, cash: cost(r.finance),
            by: (p.shares || []).find((sh) => sh.crop === (r.crop || r.cover) && sh.from_date === r.sow)?.final_date }));
          return { s, by, cash: all.reduce((x, r) => x + cost(r.finance), 0), parts: parts.length > 1 ? parts : [] };
        });
        const lastBy = rowsBy.map((r) => r.by).filter(Boolean).sort().pop();
        const day = (d) => (d ? new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '—');
        const line = { borderTop: `1px solid ${C.raised}` };
        return (
          <table style={{ width: '100%', fontSize: 14, borderCollapse: 'collapse' }}>
            <thead><tr style={{ color: C.muted, whiteSpace: 'nowrap' }}><td>Season</td><td>Use it by</td><td style={{ textAlign: 'right' }}>Total</td></tr></thead>
            <tbody>
              {rowsBy.filter(({ s }) => wide || !slots || slots.has(s.slot)).map(({ s, by, cash, parts }) => (
                <Fragment key={s.slot}>
                  <tr style={line}>
                    <td style={{ padding: '8px 0' }}><b style={{ color: slots && slots.has(s.slot) ? C.accent : undefined }}>{SEASON[s.slot]}</b></td>
                    <td>{day(by)}</td>
                    <td style={{ textAlign: 'right' }}>{inr(cash)}</td>
                  </tr>
                  {parts.map((x, k) => (
                    <tr key={k} style={{ color: C.muted, fontSize: 13 }}>
                      <td style={{ padding: '0 0 6px 12px' }}>{x.name}</td>
                      <td>{day(x.by)}</td>
                      <td style={{ textAlign: 'right' }}>{inr(x.cash)}</td>
                    </tr>
                  ))}
                </Fragment>
              ))}
              {p.trees?.discount > 0 && (
                <tr style={line}>
                  <td style={{ padding: '8px 0' }} colSpan={3}><b>Tree discount</b><br /><span style={muted}>{p.trees.discount} points off the rate ({rate}%) · trees registered</span></td>
                </tr>
              )}
              {wide && <>
                <tr style={{ ...line, fontWeight: 700 }}><td style={{ padding: '8px 0' }}>Total financed</td><td>{day(lastBy)}</td><td style={{ textAlign: 'right' }}>{inr(total.cash)}</td></tr>
                {/* 17 Nov: the interest Nila charges on it, at the plan's rate (the tree discount included). */}
                <tr style={line}><td style={{ padding: '8px 0', whiteSpace: 'nowrap' }}>Interest ({rate}%)</td><td>—</td><td style={{ textAlign: 'right' }}>{inr(total.interest)}</td></tr>
                <tr style={line}><td style={{ padding: '8px 0' }}>Total vouchers</td><td>{vouchersAll ? day(lastBy) : '—'}</td><td style={{ textAlign: 'right' }}>{inr(vouchersAll)}</td></tr>
                {sales > 0 && <tr style={line}><td style={{ padding: '8px 0' }}>Total sales (estimate)</td><td>—</td><td style={{ textAlign: 'right' }}>{inr(sales)}</td></tr>}
              </>}
            </tbody>
          </table>
        );
      })()}
      {/* 17 Nov: folded, the season on the map only; a small expand lists every season and the totals. */}
      <button type="button" onClick={() => setWide((v) => !v)} aria-expanded={wide}
        style={{ marginTop: 8, border: 0, background: 'transparent', padding: 0, color: C.accent, fontFamily: FONT, fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>
        {wide ? 'Show less' : 'All seasons and totals ›'}
      </button>
      {lastDue && <p style={muted}>You repay {inr(total.cash + total.interest)} in {seasons.length} part{seasons.length === 1 ? '' : 's'}, each 21 days after its harvest.</p>}
      {/* Her changes are hard rules (21 Oct); only a hard fact refuses one, and anything the node could not read is named. */}
      {p.member_request?.not_followed?.length > 0 && (
        <Notice title="Not followed">{p.member_request.not_followed.map((n) => (n.zone
          ? `${areaName(n.zone)}${n.slot ? `, ${SEASON[n.slot] || n.slot}` : ''}${n.crop ? ` (${n.crop.replace(/_/g, ' ')})` : ''}: ${n.why}`
          : n.why || n.reason || JSON.stringify(n))).join('; ')}</Notice>
      )}
      {/* The pros and cons of the last edit (16 Nov, Haiku; none when it is off), then its conditions to tick. */}
      {/* 17 Nov: what the totals include (hand or hired work in cash, machine vouchers) in the same box. */}
      {/* 17 Nov: lines by code in the same box: what the totals include, and the green manure's own agreement. */}
      <ProsCons plan={plan} extra={(() => {
        const fin = seasons.flatMap((s) => s.rows.map((r) => r.finance));
        const hand = fin.reduce((a, f) => a + (f.hand_work_cash || 0), 0);
        const vouchers = fin.reduce((a, f) => a + (f.voucher_value || 0), 0);
        return [
          hand > 0 && `${inr(hand)} in cash for work done by hand or hired, as the union has no machine for it (at reference rates).`,
          vouchers > 0 && `${inr(vouchers)} in vouchers.`,
          gm.length > 0 && 'Green manure is its own crop agreement, repaid with the next crop.',
          (p.soil_cover || []).some((c) => c.agreement) && 'Green manure is part of the next crop\'s agreement.',
          (p.bio_manure || []).length > 0 && 'Manure is part of the crop agreement it goes before.',
          // 19 Nov: her own cows' manure, named (the acres a year it covers; not bought there, the haulage still a voucher).
          p.own_manure?.used_acres > 0 && `Your ${p.own_manure.cows} cow${p.own_manure.cows === 1 ? '' : 's'} give manure for about ${p.own_manure.acres} acre${p.own_manure.acres === 1 ? '' : 's'} a year: that manure is not bought, only hauled.`,
        ];
      })()} />
      {!readOnly && <Conditions plan={plan} ticks={ticks} onTick={onTick} />}
      {!readOnly && (Object.keys(pending).length
        ? <Primary disabled={changing} onClick={onUpdate}>{changing ? 'Updating…' : 'Update crop plan'}</Primary>
        : <Primary disabled={!condTicks(plan, ticks).all} onClick={onAccept}>{acceptLabel}</Primary>)}
      {!readOnly && !Object.keys(pending).length && <p style={{ ...muted, textAlign: 'center', marginTop: 8 }}>Tap an area to check it.</p>}
      {/* CP10: a crop is changed on its season row in the area card (28 Oct; Renew plan is on CP9). */}
    </>
  );
}

/** CP1 (board CropPlanPending): her field record is on its way. Shown while titles and the record load. */
function Pending({ map, error }) {
  // The header says what is happening (1 Nov), not the land's name; no second title.
  return (
    <Sheet map={map} landName="Getting your field record">
      <Bouncing top={40} bottom={40} label="Waiting for your record" />
      <p style={{ ...muted, textAlign: 'center' }}>This can take up to an hour.</p>
      {error && <p style={muted}>Your field record could not be loaded. It is tried again in a moment.</p>}
    </Sheet>
  );
}

/** `forLand` (26 Oct, assist mode): a leader makes a member's crop plan with the member: the member's land
 *  { landId, recordHash, evm, account, label } instead of the signed-in person's own. Making the plan takes longer than a
 *  5-minute session; the leader accepts it without her QR (sign later, plan 050). */
/** Assist mode: the crop plan is made with the leader (26 Oct). */
function AssistPlan({ map, name, waiting }) {
  const [qr, setQr] = useState(false);
  if (qr) return <HelpQr onBack={() => setQr(false)} note="Show this to your union leader. Your leader makes your crop plan with you and reads it to you." />;
  return (
    <Sheet map={map} landName={name} title={waiting ? 'Your crop plan is with your leader' : 'Your crop plan'}>
      <p style={muted}>{waiting ? 'Your leader checks it and approves it. Your crop agreements come after that.'
        : 'Your union leader makes your crop plan with you at the union office. At the end you show your QR to accept it.'}</p>
      {!waiting && <Primary onClick={() => setQr(true)}>Show your QR</Primary>}
    </Sheet>
  );
}

// What grows on each area now, from the field record (12 Nov): the map shows it on load until she has a plan. First the
// satellite reading `current_cycle` (one entry per area); an area without one takes its open cycle in `cycles` (sown,
// no harvest yet), "since <month>". A crop the reading does not know shows as "Unidentified". An area with neither
// (harvested, or never read) keeps "Area n". Name and colour from the catalogue when it lists the crop.
// 13 Nov: the approved plan's season chips (16 Nov: also the plan overview's). The plan year's seasons (season i is in
// it) as chips, all on at first; at least one stays on. None when the year has one season. `on`: the slots on (shared).
// on (17 Nov, approved plan): the chip shown on, or null for none (the whole plan); else the season `i`.
function SeasonChips({ ss, i, on, onPick }) {
  // 17 Nov: one season at a time (the map fills with its crops); on the map in one line with Show labels, its size.
  const yearIdx = yearSeasons(ss, i);
  if (yearIdx.length < 2) return null;
  return (
    <div role="radiogroup" aria-label="Season shown" style={{ display: 'contents' }}>
      {yearIdx.map((k) => {
        const isOn = k === (on === undefined ? i : on);
        return (
          <button key={k} type="button" role="radio" aria-checked={isOn} onClick={() => onPick(k)}
            style={{ height: 32, padding: '0 12px', borderRadius: R.round, border: 0, background: isOn ? C.accent : 'rgba(18,18,18,0.85)', color: isOn ? C.ink : C.text,
              fontFamily: FONT, fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>{SEASON[ss[k].slot] || `Season ${k - yearIdx[0] + 1}`}</button>
        );
      })}
    </div>
  );
}
const words = (k) => String(k).replace(/_/g, ' ');
const MON1 = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
const MONTH = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const sinceOf = (d) => (/^\d{4}-\d{2}/.test(d || '') ? `since ${MONTH[Number(d.slice(5, 7)) - 1]}` : undefined);
// The chip keeps the area's name on top (12 Nov) with the crop under it; every area growing something is filled: a
// crop the catalogue lists in its colour, another named crop in a neutral green, an unidentified one in grey.
const GROWING = '#7BA05B';
const UNKNOWN = '#8A94A6';
// Empty (12 Nov): nothing grows there now, so the plan may use the area at once.
const EMPTY = { key: 'empty', name: 'Empty', colour: '#5B6472' };
// What grows now that is not a crop (13 Nov), in a grid above the crops, Empty first. The node leaves such an area out
// of the plan with this as its reason (plan/engine.COVERS); Empty frees it at once.
const COVERS = [EMPTY,
  { key: 'coconut', name: 'Coconut', colour: '#8C6A3F' }, { key: 'neem', name: 'Neem tree', colour: '#4F7A3A' },
  { key: 'trees', name: 'Other trees', colour: '#3E6B4A' }, { key: 'bushes', name: 'Bushes', colour: '#7A8B4F' },
  { key: 'buildings', name: 'Building or road', colour: '#9A8F86' }, { key: 'water', name: 'Water', colour: '#4A7FA6' }];
const LEFT_OUT = new Set(COVERS.filter((c) => c.key !== 'empty').map((c) => c.key));
/** The map before a plan: what grows now (growingNow), with the crops she set herself (12 Nov) on top, on every screen
 *  until the plan is made. */
function nowLabelsOf(record, crops = [], growing = {}) {
  const now = growingNow(record, crops);
  const zones = areasOf(record);
  const list = [...crops, ...COVERS];
  // Every area (13 Nov): one with no reading and nothing set by her is hatched too, so every area still to set shows.
  return Object.fromEntries(zones.map((z) => {
    const c = growing[z.zone_id] && list.find((x) => x.key === growing[z.zone_id]);
    const l = now[z.zone_id] || { text: z.name || `Area ${zones.indexOf(z) + 1}` };
    // Still to be set (13 Nov): hatched on the map, so she sees which areas are left.
    return [z.zone_id, c ? { ...l, sub: c.name /* 17 Nov: no 'set by you' */, colour: c.colour || GROWING, unknown: false, ratoon: isRatoon(c.key) } : { ...l, hatch: !!l.unknown || !now[z.zone_id] }];
  }));
}

function growingNow(record, crops = []) {
  const zones = areasOf(record);
  const nameOf = (z) => zones.find((x) => x.zone_id === z)?.name || `Area ${zones.findIndex((x) => x.zone_id === z) + 1}`;
  const label = (z, key, when) => {
    const hit = key && key !== 'unknown' && (crops.find((x) => x.key === key) || crops.find((x) => key.startsWith(`${x.key}_`)));
    const unknown = !key || key === 'unknown';
    const crop = unknown ? 'Unidentified' : hit && hit.key === key ? hit.name : words(key).replace(/^./, (x) => x.toUpperCase());
    return { text: nameOf(z), sub: [crop, when].filter(Boolean).join(', '), colour: unknown ? UNKNOWN : hit?.colour || GROWING, unknown, ratoon: isRatoon(key) };
  };
  const out = {};
  for (const c of Array.isArray(record?.current_cycle) ? record.current_cycle : []) {
    const z = c.cluster_id ?? c.zone_id;
    if (z != null) out[z] = label(z, c.crop_type, c.stage ? words(c.stage) : sinceOf(c.sos));
  }
  const open = {};
  for (const c of Array.isArray(record?.cycles) ? record.cycles : []) {
    const z = c.zone_id;
    if (z == null || out[z] || c.eos) continue;
    if (!open[z] || (c.sos || '') > (open[z].sos || '')) open[z] = c;
  }
  for (const [z, c] of Object.entries(open)) out[z] = label(z, c.crop_type, sinceOf(c.sos));
  return out;
}

// Empty on an area the satellite clearly sees growing (8 Dec, executive decision): its open cycle's last reading is at
// most 3 weeks old, a full crop cover (NDVI 0.5 or more), not dropping sharply since the reading before (a harvest under
// way), and its projected harvest more than 4 weeks off. Returns the days since that reading, else null.
const SEES_CROP = { maxAge: 21, ndvi: 0.5, drop: 0.1, harvestAfter: 28 };
const DAY_MS = 86_400_000;
export function seesCrop(record, zone, today = new Date()) {
  let best = null;
  for (const c of Array.isArray(record?.cycles) ? record.cycles : []) {
    if (c.zone_id !== zone || c.eos) continue;
    const s = c.series || {};
    const pts = (s.dates || []).map((d, i) => [d, s.ndvi?.[i]]).filter(([d, v]) => d && v != null);
    if (!pts.length) continue;
    const [d, v] = pts[pts.length - 1];
    const prev = pts.length > 1 ? pts[pts.length - 2][1] : null;
    const age = Math.floor((today - new Date(`${String(d).slice(0, 10)}T00:00:00`)) / DAY_MS);
    const proj = c.projection?.projected_eos_date;
    if (age < 0 || age > SEES_CROP.maxAge || v < SEES_CROP.ndvi || (prev != null && prev - v >= SEES_CROP.drop)) continue;
    if (proj && (new Date(`${String(proj).slice(0, 10)}T00:00:00`) - today) / DAY_MS <= SEES_CROP.harvestAfter) continue;
    best = best == null ? age : Math.min(best, age);
  }
  return best;
}
// Worth asking the node about (8 Dec): an open cycle with a reading of the last 4 weeks (plan/empty_check.RECENT_DAYS).
export function maybeGrowing(record, zone, today = new Date()) {
  return (Array.isArray(record?.cycles) ? record.cycles : []).some((c) => {
    if (c.zone_id !== zone || c.eos) return false;
    const s = c.series || {};
    const last = (s.dates || []).filter((d, i) => d && s.ndvi?.[i] != null).pop();
    const age = last ? (today - new Date(`${String(last).slice(0, 10)}T00:00:00`)) / DAY_MS : Infinity;
    return age >= 0 && age <= 28;
  });
}
/** The planting day the satellite found (sos of the open cycle) for these zones, the earliest; null when none. */
export function plantedOn(record, zones) {
  const d = (Array.isArray(record?.cycles) ? record.cycles : [])
    .filter((c) => zones.includes(c.zone_id) && !c.eos && c.sos).map((c) => String(c.sos).slice(0, 10)).sort()[0];
  return d ? new Date(`${d}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : null;   // with the year: a crop may stand over a year
}
const agoText = (n) => (n <= 0 ? 'today' : n === 1 ? 'yesterday' : n < 14 ? `${n} days ago` : `${Math.round(n / 7)} weeks ago`);

export default function CropPlanFlow({ forLand, self = false, onExit } = {}) {
  // A member's plan made by the leader (26 Oct): the member's name on every card, no settings button.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  // A member's plan on the leader's phone (14 Nov): every card without its own Back gets one, back where the leader
  // came from (the member's screen or Tasks).
  // The leader's own land opened from the member list (onExit) gets the same Back.
  const exit = forLand?.onClose || onExit;
  const book = useContactBook({ enabled: !!forLand?.account });   // the leader's book, only for a member's plan
  // 30 Dec: every crop plan map screen has the map style chip (Sat / Terrain) at the right end of its chip row.
  const Sheet = useMemo(() => (forLand ? function MemberSheet(p) { return <BaseSheet toolsEnd={p.map ? <StyleSwitch /> : undefined} {...p} onBack={p.onBack || exit} noSettings />; }
    : exit ? function OwnSheet(p) { return <BaseSheet toolsEnd={p.map ? <StyleSwitch /> : undefined} {...p} onBack={p.onBack || exit} />; }
      : function PlanSheet(p) { return <BaseSheet toolsEnd={p.map ? <StyleSwitch /> : undefined} {...p} />; }), [!!forLand, !!exit]); // eslint-disable-line react-hooks/exhaustive-deps
  const s = useNilaSigner();
  const qc = useQueryClient();
  const unionInfo = useUnionInfo();
  const [titleQr, setTitleQr] = useState(false);
  const titles = useLandTitles(forLand ? undefined : s?.evmAddress);
  // A title on Stellar only (the demo writes new titles there, 21 Oct): used when she has none on Polygon.
  const stellarTitles = useStellarTitles(forLand ? null : s);
  const onPolygon = !forLand && (titles.data || []).length > 0;
  const stellarTitle = forLand ? { title_id: forLand.landId, record_hash: forLand.recordHash } : !onPolygon ? stellarTitles.data?.[0] : undefined;
  const landId = forLand ? forLand.landId : onPolygon ? titles.data[0] : stellarTitle?.title_id;
  const nodeCurrent = useCropPlan(landId);
  // Extend, not update (25 Oct): the approved plan and its extensions, shown as one once active.
  const nodeChain = useCropChain(landId);
  // No crop agreements on chain = no plan (9 Dec): the land's agreements read from Polygon, not from the node.
  const agreementsQ = useLandAgreements(landId);
  const extend = useExtendPlan(landId);
  const catalogue = useCropCatalogue();
  const field = useFieldRecord(landId, forLand ? forLand.evm : s?.evmAddress, stellarTitle ? stellarTitle.record_hash || '' : undefined);
  const record = field.data?.record;
  const submit = useSubmitIntake(landId);
  const accept = useAcceptPlan(landId);
  const mint = useMintCropShares();
  const approve = useApprovePlan();
  // Assist mode: the leader accepts, approves and makes the crop agreements in one go (no separate L12); sign later
  // (plan 050, 15 Nov): with no scan, her consent is the codes her phone signs at a later scan of her QR (G2). The leader's own plan likewise (29 Oct): the leader's "I accept"
  // approves it and makes the crop agreements. A self-mode member's own plan still waits for a leader (L12).
  const [making, setMaking] = useState(false);
  const [makeError, setMakeError] = useState();
  // The node's approved plans count only with a crop agreement on chain (9 Dec). An approved plan none of whose
  // shares is on chain is no plan: she starts a new one. While the chain is unread (loading or failed) the node's plan
  // stands; never during a mint this app is making.
  const agreements = agreementsQ.data;
  const chainQ = nodeChain;   // its approved plans already filtered to those on chain (useCropChain)
  const liveChain = chainQ.data;
  const offChain = !making && nodeCurrent.data?.approval?.decision === 'approve' && planOnChain(nodeCurrent.data, agreements) === false
    && !(liveChain?.plans || []).length;
  const current = offChain ? { ...nodeCurrent, data: null } : nodeCurrent;
  // 8 Dec: an approved plan may be changed for 14 days from its agreements' mint on chain. (18 Dec: after `current`,
  // which it reads; above it the screen crashed.)
  const changeUntil = useChangeUntil(current.data?.approval?.decision === 'approve' ? current.data?.id : undefined, true);
  // The N sequence shows from the scan (or "I accept") on, through accept and approve to the last crop agreement (29 Oct:
  // it showed only from the mint, so the plan flashed back in between).
  const makeMine = async () => {
    setError(undefined); setMakeError(undefined); setMaking(true);
    try {
      if (plan.status !== 'accepted') await accept.mutateAsync({ plan, conditions: condTicks(plan, ticks).ids });
      await approve.mutateAsync({ planId: plan.id, decision: 'approve' });
    } catch (e) { setMakeError(e.message); return; }
    try {
      // 9 Dec: the plan and the members list are read again only once every crop agreement is made.
      if ((await mint.run(plan.id)) !== 'done') return;
      qc.invalidateQueries({ queryKey: qkPlan.plan(landId) });
      qc.invalidateQueries({ queryKey: qkPlan.pending() });
      qc.invalidateQueries({ queryKey: ['stellar', 'unionMembers'] });
      qc.invalidateQueries({ queryKey: ['chain', 'landAgreements', landId] });
    } catch (e) { setError(e.message); }
  };
  // CP11 for everyone (12 Nov): a member's plan made with the leader also goes through the accept screen and its checks.
  const toTerms = () => setStep('terms');
  const when = useRef(new Date());
  const revise = useRevisePlan();
  // An edit's job (16 Nov): polled every 2 s while it runs; done → the new plan is read, keeping the view.
  const [saveJob, setSaveJob] = useState();
  const saveQ = usePlanJob(saveJob, 2000);
  useEffect(() => {
    const st = saveQ.data?.status;
    if (!saveJob || !st || !['done', 'error', 'failed'].includes(st)) return;
    // 17 Nov: the year row's edit stays open (Updating…) until the new plan is read, then closes; an error keeps it open.
    if (st === 'done') {
      keepView.current = true;
      // 6 Dec: the edit's plan is now the latest one; without this, Back to 'Why this plan' waited for the plan the
      // first job made ("…", See my plan off).
      if (saveQ.data.plan_id) setMadeId(saveQ.data.plan_id);
      Promise.resolve(qc.invalidateQueries({ queryKey: qkPlan.plan(landId) })).finally(() => {
        setSaveJob(undefined); setEditSel([]); setRowKeys([]); setRowNote(undefined);
      });
      return;
    }
    setError(saveQ.data.error); setPending({});
    setSaveJob(undefined);
  }, [saveQ.data, saveJob]); // eslint-disable-line react-hooks/exhaustive-deps
  const discard = useDiscardPlan(landId);
  const renew = async (next = null) => {
    setError();
    try { await discard.mutateAsync(current.data.id); setCrops(new Set()); setRole(); setCows(); setMonths([]); setFarmCash(''); setJobId(); setStep(next); } catch (e) { setError(e.message); }
  };
  // An approved plan whose crop agreements are already on her wallet opens on "made", not on "Make".
  const approvedId = current.data?.approval?.decision === 'approve' ? current.data.id : undefined;
  const checkMinted = mint.check;
  const checkedFor = useRef();
  useEffect(() => {   // per approved plan: check now, then every 15 s until her crop agreements are made (the union mints them)
    if (!approvedId || making) return undefined;
    if (checkedFor.current !== approvedId) { checkedFor.current = approvedId; checkMinted(approvedId); }
    if (mint.status === 'done' || mint.status === 'partial') return undefined;
    const t = setInterval(() => checkMinted(approvedId), 15_000);
    return () => clearInterval(t);
  }, [approvedId, checkMinted, mint.status, making]);
  // A mint cut off (13 Nov: a reload just as it started): when this app is the one that mints (a leader's own plan, or a
  // member's plan made with the leader) and the check finds crop agreements not made, it continues where it stopped,
  // once per opening. Members wait for their leader, as before.
  const resumedFor = useRef();
  const runMint = mint.run;
  useEffect(() => {
    if (!approvedId || making || !(self || forLand) || mint.status !== 'waiting' || resumedFor.current === approvedId) return;
    resumedFor.current = approvedId;
    runMint(approvedId);
  }, [approvedId, making, self, forLand, mint.status, runMint]);
  const [step, setStep] = useState(null);
  const [crops, setCrops] = useState(new Set());
  const [role, setRole] = useState();
  const [cows, setCows] = useState();
  const [months, setMonths] = useState([]);
  const [farmCash, setFarmCash] = useState('');
  const [basisOpen, setBasisOpen] = useState(false);
  const [askNew, setAskNew] = useState(false);   // 30 Dec: Back on Why this plan asks before the draft goes
  const [lang, setLang] = useState('ta');   // CP9's language (4 Nov): Tamil when the plan has it
  const [removing, setRemoving] = useState(null);
  const [leftOut, setLeftOut] = useState(() => new Set());   // areas left out before the plan is made (5 Nov)
  // Areas added to a touching area before the plan (14 Nov; area → neighbour), for this plan only; the area tapped.
  const [mergeTo, setMergeTo] = useState({});
  // What grows now, first (12 Nov): she sets the crop on every area the satellite could not identify before the plan
  // is made (area → crop key); sent with the intake as `growing`.
  const [growing, setGrowing] = useState({});
  // 8 Dec: Empty confirmed against the satellite's reading (seesCrop), per area; sent with the intake.
  const [emptyOk, setEmptyOk] = useState(() => new Set());
  const [emptyAsk, setEmptyAsk] = useState(null);   // { reason } the confirm on screen, or { checking: true }
  const [emptyNote, setEmptyNote] = useState(null);  // 'unclear': a short note after Empty was set
  // 8 Dec (executive decision): an approved plan changed within 14 days of being made; its edit is a new version that is
  // accepted and approved again (the node keeps areas with a crop agreement taken up as they are).
  const [editApproved, setEditApproved] = useState(false);
  // The areas card (17 Nov): [down, nonce] — a pick moves it down or up even when it was dragged since.
  const [cardLow, setCardLow] = useState([false, 0]);
  const [picked, setPicked] = useState([]);
  // The plan's edit (17 Nov): the areas selected, the row's crops in order, a note under the row.
  const [editSel, setEditSel] = useState([]);
  const [rowKeys, setRowKeys] = useState([]);
  const [peg, setPeg] = useState(null);
  const [nowTab, setNowTab] = useState(null);   // 6 Dec: the tab of the 'on your land now' row; null = by what is set
  const [nowFind, setNowFind] = useState(null);   // 30 Dec: the same search on the 'on your land now' row
  const [rowFind, setRowFind] = useState(null);   // 28 Dec: the crop search (null: the tabs; text: the whole list, narrowed)
  const [rowTab, setRowTab] = useState('crops');   // 20 Nov: the year row's chips: crops or manures; 5 Dec: plus vegetables, greens, flowers   // 19 Nov: a manure chip tapped, waiting for the crop on the row it goes before
  const [rowNote, setRowNote] = useState();
  // 9 Dec (intercrop): the Intercrops tab, after Manures: a crop's tile, then the crop on the row it grows with.
  const [interPeg, setInterPeg] = useState(null);   // the areas selected on the map (17 Nov), each a joined area's root
  const [cashGiven, setCashGiven] = useState(null);   // CP7b's answer, sent with the leave-out step   // the area asked to remove (CP10 confirm)
  const [afterMake, setAfterMake] = useState('why');
  const [jobId, setJobId] = useState();
  const [pending, setPending] = useState({});   // crops picked, not sent yet (CP10, 28 Oct)
  const [madeId, setMadeId] = useState();   // the plan the last job made: CP9 waits until the latest plan is that one
  const [error, setError] = useState();
  const [ticks, setTicks] = useState(() => new Set());   // the accept screen's checks she has ticked
  // CP10: the season shown (overview), the area picked, and her area accepts until CP11 accepts them on the node.
  const [season, setSeason] = useState(0);
  const [focus, setFocus] = useState(null);   // 17 Nov: a tapped job tile's areas, shown on the map
  // 17 Nov: the approved plan's job grid filtered by a tapped season chip (none on: the whole plan; tapped again: off)
  // and by the areas tapped on the map (several; tapped again: off).
  const [gridSeason, setGridSeason] = useState(null);
  const [areaPicks, setAreaPicks] = useState([]);
  // A plan year before the plan (12 Nov: plan history from the record); null = the plan's years.
  const [pastYear, setPastYear] = useState(null);
  // 13 Nov: the approved plan (CP13) steps back through the record too; any step change leaves either screen, so reset.
  useEffect(() => { setPastYear(null); }, [step]);
  const [area, setArea] = useState(null);
  const [checked, setChecked] = useState(() => new Set());
  const planId = current.data?.id;
  // 16 Nov: an edit makes a new plan; the crop picked shows until it is there (pending), and its conditions are ticked
  // again (ticks). The area stays open, so the member sees the edit.
  const keepView = useRef(false);   // an edit's new plan keeps the area and season shown
  useEffect(() => {
    setChecked(new Set(Object.keys(current.data?.accepted || {})));
    if (!keepView.current) { setArea(null); setSeason(0); }
    keepView.current = false;
    setPastYear(null); setTicks(new Set()); setPending({}); setEditApproved(false);
  }, [planId]); // eslint-disable-line react-hooks/exhaustive-deps
  // Approved: the chain as one plan (its seasons and shares, 25 Oct); a waiting extension shows as itself.
  const plan = current.data?.approval?.decision === 'approve' ? mergedPlan(chainQ.data, current.data) : current.data;
  const myShares = useMyShares();   // CP13: a crop agreement she can collect now is a to-do
  // CP13 opens on the season she is in today (CP10 on the first).
  const approved = plan?.approval?.decision === 'approve';
  useEffect(() => { if (approved) { setSeason(currentSeason(plan.plan.seasons || [])); setPastYear(null); } }, [planId, approved]); // eslint-disable-line react-hooks/exhaustive-deps
  // Her land's name comes from the land title's metadata (not the record), "Land <id>" only when it has none.
  const titleName = useTitleName(landId, onPolygon, stellarTitle);
  // 17 Nov: a leader making a member's plan sees the member's name from the leaders' contact book, as on G2.
  const bookName = book.data?.names.get(forLand?.account)?.name;
  const name = (forLand && (bookName || forLand.label)) || titleName || (landId != null ? `Land ${landId}` : 'Nila');
  const zoneOrder = useMemo(() => areasOf(record).map((z) => z.zone_id), [record]);
  const areaNo = useCallback((zone) => (zoneOrder.indexOf(zone) + 1) || zone, [zoneOrder]);
  // The area's name from the record (12 Nov: after its field, "field in 3 · 2"), else "Area n".
  const zoneNames = useMemo(() => Object.fromEntries(areasOf(record).filter((z) => z.name).map((z) => [z.zone_id, z.name])), [record]);
  const areaName = useCallback((zone) => zoneNames[zone] || `Area ${areaNo(zone)}`, [zoneNames, areaNo]);
  // The map is the list (CP10): each area's chip shows what grows there in the season shown, or just "Area n".
  const labels = useMemo(() => {
    const ss = plan?.plan?.seasons;
    // Before a plan: what grows now; the areas she left out (the step before the plan, 5 Nov) are not drawn.
    // 14 Nov: the areas she merged are one shape here too (while the plan is made), as on the leave-out step.
    if (!ss?.length) {
      const end = (z) => { const seen = new Set([z]); let t = z; while (mergeTo[t] && !seen.has(mergeTo[t])) { t = mergeTo[t]; seen.add(t); } return t; };
      return { ...nowLabelsOf(record, catalogue.data?.crops, growing),
        ...Object.fromEntries(Object.keys(mergeTo).map((z) => [z, leftOut.has(end(z)) ? { gone: true } : { join: end(z) }])),
        ...Object.fromEntries([...leftOut].map((z) => [z, { gone: true }])) };
    }
    // A past year on the bar: each area's main crop that year, from the record.
    if (pastYear != null) return pastLabels(record, areasOf(record).map((z) => z.zone_id), pastYear, catalogue.data?.crops);
    // Areas she left out (the step before the plan, or CP10's bin; 5 Nov) are not on the plan's map.
    const gone = Object.entries(plan.plan.left_out_reasons || {}).filter(([, why]) => why === 'removed by her')
      .map(([z]) => [z, { gone: true }]);
    const i = Math.min(season, ss.length - 1);
    // 13 Nov: the approved plan shows every season whose chip is on in the year on the bar; an area with crops in more
    // than one shows them joined ("Groundnut → Maize"), in the first crop's colour.
    const idx = [i];   // 17 Nov: one season at a time, the one whose chip is on
    const per = {};
    for (const k of idx) for (const [z, r] of Object.entries(rowsInSeason(ss, k))) { per[z] = per[z] || []; if (!per[z].includes(r)) per[z].push(r); }
    const rows = Object.fromEntries(Object.entries(per).map(([z, rs]) => [z, rs.length === 1 ? rs[0]
      : { ...rs[0], name: rs.map((r) => r.name).filter((n, k, a) => n !== a[k - 1]).join(' → ') }]));
    // Crops picked and not sent yet (28 Oct): the area shows the picked crop, in its colour.
    const slotNow = ss[idx[0]].slot;
    const pickedHere = (z) => pending[z]?.[slotNow] && (catalogue.data?.crops || []).find((c) => c.key === pending[z][slotNow]);
    // A merged row (same crop on several areas, 21 Oct): its harvest on the first area's chip, "with Area n" on the others.
    // 18 Nov: one label per crop agreement: a row over several areas is labelled on its first area only; its other areas
    // keep the crop's colour without a chip (was "with B" on each).
    const out = Object.fromEntries(Object.entries(rows).map(([z, r]) => [z, pickedHere(z) ? { text: pickedHere(z).name, sub: 'changed',
      colour: pickedHere(z).colour, acc: false } : z !== zonesOf(r)[0] ? { text: r.name, colour: r.colour, acc: checked.has(z), hide: true } : { text: r.name,
      // 18 Nov: a whole-year crop running on into a later season shows the yield of its sowing row (its own row has 0).
      sub: r.off_catalogue ? 'not in the crop list' : fmtKg(r.continues ? (ss.flatMap((x) => x.rows).find((x) => x.crop === r.crop && !x.continues
        && zonesOf(x).some((zz) => zonesOf(r).includes(zz)))?.kg ?? r.kg) : r.kg),
      colour: r.colour, acc: checked.has(z) }]));
    // 9 Dec: a crop with an intercrop: both names, the area striped in the intercrop's colour.
    for (const [z, r] of Object.entries(rows)) {
      if (!r.intercrop || !out[z] || pickedHere(z)) continue;
      out[z] = { ...out[z], text: `${r.name} + ${r.intercrop.name}`, stripe: r.intercrop.colour };
    }
    // An area with no crop that season but a pick for it.
    for (const z of Object.keys(pending)) if (!out[z] && pickedHere(z)) out[z] = { text: pickedHere(z).name, sub: 'changed', colour: pickedHere(z).colour };
    // 1 Dec: a sugarcane ratoon is striped on the map, as on its bar.
    for (const z of Object.keys(out)) if (isRatoon(pickedHere(z)?.key || rows[z]?.crop)) out[z] = { ...out[z], ratoon: true };
    // A soil cover in this season (no bare soil in the dry months, 21 Oct), where no crop is on the area then.
    const seenCover = new Set();
    for (const c of plan.plan.soil_cover || []) {
      if (!idx.some((k) => (c.slots || []).includes(ss[k].slot))) continue;
      // 18 Nov: a green manure before the crop on the same area in this season: both, in order ("Green manure → Sugarcane").
      if (out[c.zone]) {
        if (c.kind === 'green_manure' && rows[c.zone] && c.sow && rows[c.zone].sow && c.sow < rows[c.zone].sow && !out[c.zone].join && out[c.zone].hide) {
          out[c.zone] = { ...out[c.zone], stripe: c.colour };   // the agreement's other areas: stripes, no chip
        } else if (c.kind === 'green_manure' && rows[c.zone] && c.sow && rows[c.zone].sow && c.sow < rows[c.zone].sow && !out[c.zone].join) {
          out[c.zone] = { ...out[c.zone], text: `Green manure → ${out[c.zone].text}`, stripe: c.colour };
        }
        continue;
      }
      const short = c.name.replace(/^(Mulch, then )?green manure: /i, '').replace(/ \(.*\)$/, '');
      // 20 Nov: the same green manure in one crop agreement over several areas: one label, as a merged crop.
      const one = c.agreement && `${c.cover}|${c.agreement}`;
      if (one && seenCover.has(one)) { out[c.zone] = { colour: c.colour, soil: true, hide: true, acc: checked.has(c.zone) }; continue; }
      if (one) seenCover.add(one);
      out[c.zone] = { text: c.kind === 'bare' ? 'Bare soil' : short.charAt(0).toUpperCase() + short.slice(1),
        sub: c.kind === 'bare' ? 'erosion risk' : c.kind === 'mulch' ? 'soil cover' : 'green manure',
        colour: c.kind === 'bare' ? undefined : c.colour, soil: true, acc: checked.has(c.zone) };
    }
    // 19 Nov: a bio manure before the crop sown on the area in this season: both, in order ("Goat manure → Maize").
    for (const b of plan.plan.bio_manure || []) {
      if (!idx.some((k) => ss[k].slot === b.slot) || !out[b.zone] || out[b.zone].join) continue;
      out[b.zone] = out[b.zone].hide ? { ...out[b.zone], cross: b.colour } : { ...out[b.zone], text: `${b.name} → ${out[b.zone].text}`, cross: b.colour };
    }
    // An area left out for what stands on it (13 Nov: trees, buildings, water…): named so on the map, in its colour.
    for (const [z, why] of Object.entries(plan.plan.left_out_reasons || {})) {
      const cv = COVERS.find((c) => c.key !== 'empty' && LEFT_OUT.has(c.key) && plan.plan.intake?.growing?.[z] === c.key);
      if (!out[z] && cv) out[z] = { text: cv.name, sub: 'left out', colour: cv.colour };
      else if (!out[z] && why && why !== 'too small' && why !== 'removed by her') out[z] = { text: why, sub: 'left out' };
    }
    // The crop in the field now (13 Nov): on its areas in every season that starts before its (estimated) harvest,
    // where the plan has nothing of its own there yet.
    const start = ss[idx[0]].start;
    for (const st of plan.plan.standing || []) {
      if (out[st.zone] || !start || st.until <= start) continue;
      const m = new Date(st.until).toLocaleDateString('en-GB', { month: 'short' });
      out[st.zone] = { text: st.name, sub: `until ${st.estimate ? '~' : ''}${m}`, colour: st.colour, acc: checked.has(st.zone), ratoon: isRatoon(st.crop) };
    }
    // An area she added to a touching one before the plan (14 Nov): drawn as one shape with it, one chip.
    for (const [z, to] of Object.entries(plan.plan.merged || {})) out[z] = { join: to, tapRoot: true };
    return { ...out, ...Object.fromEntries(gone) };
  }, [plan, season, checked, pending, catalogue.data, record, growing, leftOut, mergeTo, pastYear, approved]);
  const pickable = step === 'plan' || (step == null && plan?.status === 'draft');
  const pickArea = useCallback((z) => { setArea(z); window.scrollTo({ top: 0, behavior: 'smooth' }); }, []);
  // CP10 keeps her areas above its season / area bar (the card starts lower there, Sheet `bar`).
  // CP13 (map-central trial, 21 Oct): a tap on an area opens it (since 13 Nov its area page, not one agreement).
  // A share whose sowing is over a year ahead is made later (the node defers it, 25 Oct): it does not hold the plan up.
  const deferredOnly = mint.status === 'partial' && (mint.refused || []).length > 0
    && mint.refused.every((r) => /more than a year ahead|made later/i.test(r.error || ''));
  // 13 Nov: a tap opens the area's page (every agreement on it that plan year, its standing crop), so an area with only
  // the standing crop or a green manure in the season shown opens too.
  const openShare = useCallback((z) => {
    // 17 Nov: the area page is the phone's own land's; in a leader's view of a member's plan it waited forever for an
    // area the leader's land does not have. There a tap only shows that area on the map.
    // 17 Nov: a tap on an area adds it to the job grid's filter and the map zooms to the areas picked (card half open);
    // tapped again, it comes off.
    if (!z) return;
    setFocus(null);
    setAreaPicks((a) => (a.includes(z) ? a.filter((x) => x !== z) : [...a, z]));
    window.dispatchEvent(new Event('nila-sheet-mid'));
  }, []);
  // Before the field record (CP1, 1 Nov): the land title's field outlines, as on the land title screen (A5).
  const titleShape = fieldsMap(useTitleFields(landId, onPolygon, stellarTitle, null));
  const map = record ? <AreaMap record={record} labels={labels} selected={pickable ? area : null} focus={approved ? (areaPicks.length ? areaPicks : focus) : null} onSelect={pickable ? pickArea : approved ? openShare : undefined}
    fitBottom={pickable ? Math.round(window.innerHeight / 2) + 72 : undefined} />
    : titleShape.record ? <AreaMap record={titleShape.record} labels={titleShape.labels} /> : null;
  const names = useMemo(() => Object.fromEntries((catalogue.data?.crops || []).map((c) => [c.key, c])), [catalogue.data]);

  // While her titles load (the Stellar list also waits for her signer), CP1's pending sheet — never "No land title"
  // before both chains have answered.
  // No title yet (28 Oct): the satellite map on the union's land behind the card, never an empty screen.
  const planApi = usePlanClient();
  const unionMembers = useUnionMembers(self && !record ? planApi : null);
  // 3 Dec: as the assets map without a title (MapStage useHomeMap): the union office close up, else the union's land.
  const office = useUnionOffice();
  const noLandMap = office ? <AreaMap record={null} center={office} zoom={17} /> : <AreaMap record={null} center={unionCentre(unionMembers.data)} />;
  // Her field points already with the union (28 Oct): the title is minted from that border job (L2a–L4), never by
  // registering again.
  const myJob = useMyBorderJob();
  const openJob = myJob.data && myJob.data.status !== 'failed' && myJob.data.status !== 'minted' ? myJob.data : null;
  // Just minted (12 Nov): "being minted" until her title reads, every 5 s, not the no-title card with its button.
  const minting = titlePending(myJob.data, !forLand && titles.isSuccess && !(titles.data || []).length && stellarTitles.isSuccess && !stellarTitle);
  useEffect(() => {
    if (!minting) return undefined;
    const t = setInterval(() => { titles.refetch(); stellarTitles.refetch(); }, 5000);
    return () => clearInterval(t);
  }, [minting]); // eslint-disable-line react-hooks/exhaustive-deps
  // Rows 25–26 (24 Nov): known = a title found on either chain, or both reads answered (then "no title" is true). A read
  // that failed or is retrying waits, then the did-not-load screen with Try again; never "No land title yet".
  const titlesKnown = !!forLand || onPolygon || !!stellarTitle || (titles.isSuccess && stellarTitles.isSuccess);
  // 16 Nov: never an endless loader: after 30 s "did not load" with Try again (the console names the read).
  const waitOn = !titlesKnown ? (titles.isLoading ? 'the land title on Polygon' : 'the land title on Stellar')
    : current.isLoading ? 'the crop plan' : field.isLoading ? 'the field record' : null;
  const [stalled, retryLoad] = useStalled(waitOn);
  const stalledScreen = stalled ? <ErrorFull title="The land title did not load" primary="Try again"
    onPrimary={() => { retryLoad(); titles.refetch(); stellarTitles.refetch(); current.refetch(); field.refetch(); }} /> : null;
  // Plain loading (titles, plan, record not fetched yet) is S1 (executive decision 21 Oct); CP1's pending card is only
  // for a record that is really not there yet.
  if (making) {
    const seq = makeError ? 'failed' : { busy: 'pending', done: 'success', failed: 'failed', partial: 'failed' }[mint.status] || 'pending';
    if (seq !== 'success') when.current = new Date();
    const tx = { status: seq, label: 'Making the crop agreements', when: when.current,
      rows: [['Crop agreements', mint.total ? `${mint.done || 0} of ${mint.total}` : '…'], ['Member', forLand?.label || `Land ${landId}`]],
      reason: makeError || (mint.refused || []).map((r) => `${r.crop || 'Crop agreement'}: ${r.error}`).join(' · ') || mint.error || 'Not made' };
    return <TxScreens tx={tx} network="Polygon" onClose={() => { window.location.hash = '#/members'; }}
      onRetry={() => (makeError ? makeMine() : mint.run(plan.id))} />;
  }
  // The Privy login failed (busy, 429): no Stellar wallet, so her titles cannot be read; say so instead of S1's
  // "Loading is slow" until PrivyRoot's next try (1–5 minutes).
  if (!titlesKnown && s?.error && !s?.ready) {
    return (
      <Sheet map={noLandMap} landName="Connecting your wallet">
        <p style={muted}>Your wallet did not connect: the login service is busy. Nila tries again by itself in a few minutes; keep the app open.</p>
      </Sheet>
    );
  }
  if (!titlesKnown || current.isLoading) return stalledScreen || <Loading />;
  if (titles.data && !titles.data.length && !stellarTitle) {
    const refresh = () => { titles.refetch(); stellarTitles.refetch(); };
    const busy = titles.isFetching || stellarTitles.isFetching;
    // The leader maps every title (executive decision 3 Nov): a member, in assist or self mode, mints nothing; the leader
    // takes the field points, does the borders and the mint. Only a leader's own title starts here (`self`).
    const helped = !self;
    const unionRep = unionInfo.rep;   // the union's representative by name (14 Nov: not "your leader")
    // Her help QR with her Polygon address (3 Nov, both modes): the leader scans it on Add a member (L14).
    if (helped && titleQr) {
      return <HelpQr withPolygon onBack={() => setTitleQr(false)}
        note={`Show this to ${unionRep || 'your union'} at the office.`} />;
    }
    return (
      <Sheet map={noLandMap} landName="No land title yet" actions={(
        <RoundButton label="Refresh" onClick={busy ? undefined : refresh}>
          <style>{'@keyframes nila-spin{to{transform:rotate(360deg)}}'}</style>
          <span style={{ display: 'flex', animation: busy ? 'nila-spin 900ms linear infinite' : 'none' }}><RefreshIcon color={C.text} /></span>
        </RoundButton>
      )}>
        {/* No title, nothing under way (14 Nov): three steps, the action in its step, as G2's Join the union. */}
        {!minting && !openJob ? (
          <NumberedSteps gap={16} items={helped
            ? [<span style={{ display: 'flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap' }}>Tap <ScanIcon color={C.text} size={16} /><b>Scan</b> and show your QR.</span>,
              'Your union maps your fields and mints your land title.', `${unionRep || 'Your union'} makes your crop plan with you.`]
            : ['Map your fields and mint your land title.', 'Make your crop plan.']} />
        ) : (
          <p style={muted}>{minting ? 'Your land title is being minted. Your crop plan starts when it is ready.'
            : self ? 'Your field points are with the union. Check the borders and mint your land title.' : 'Your field points are with the union. Your leader mints your land title.'}</p>
        )}
        {(titles.isError || stellarTitles.isError) && <p style={{ ...muted, color: C.coral }}>Your land title could not be loaded.</p>}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 16 }}>
          {!minting && openJob && self && !stellarTitles.isError && <Primary onClick={() => { window.location.hash = `#/tasks/border/${openJob.id}`; }}>Mint land title</Primary>}
          {!minting && !openJob && !helped && !stellarTitles.isError && <Primary onClick={() => { window.location.hash = '#/crop/register'; }}>Mint land title</Primary>}
        </div>
      </Sheet>
    );
  }
  // Assist mode (26 Oct): the member's phone makes no crop plan; the leader makes it with the member at the office, in a
  // session from the member's help QR. Until the plan is approved the phone says so and shows the help QR.
  // No QR before the field record (3 Nov): a plan made without it is a plan made on nothing, so the member waits on CP1.
  const recordReady = !!record && areasOf(record).length > 0;
  if (!forLand && !self && assisted() && !approved && !plan && !recordReady && !field.isLoading) return <Pending map={map} error={field.error} />;
  if (!forLand && !self && assisted() && !approved) return <AssistPlan map={map} name={name} waiting={plan?.status === 'accepted'} />;
  // An approved plan never goes back to editing or its accept screen (13 Nov: "See my plan" opened the editing view).
  const at = editApproved && approvedId ? 'plan' : approvedId && (step === 'plan' || step === 'terms') ? 'waiting'
    : step ?? (plan?.status === 'draft' ? 'plan' : plan?.status === 'accepted' ? 'waiting' : 'record');
  const back = (to) => () => setStep(to);
  // The member edits the plan (executive decision 16 Nov): a crop picked for an area in a season is saved at once, as
  // made, without a confirm step; the node recomputes the plan by code (no re-plan) and returns its pros and cons and
  // conditions. The pick shows (`pending`) until the new plan is there; picks wait while one is saved.
  const saving = revise.isPending || !!saveJob || Object.keys(pending).length > 0;
  // 17 Nov: an edit is the year row of the selected areas, sent once with Update (Select areas to update).

  if (at === 'record') {
    // CP1 / CP2 (boards CropPlanPending, CropPlanPending-n9mn-kewp). DESIGN GAPs: no "Main issues" (the
    // oracle detects none yet, design Q20), no "Add your trees and water sources" row (A5 not built).
    if (field.isLoading) return stalledScreen || <Loading />;
    // The leader with a member (forLand): the member's help QR is already scanned and a 5-minute session would run
    // out long before the record (up to an hour), so an N-board says to try again later and closes itself (28 Oct).
    if (!recordReady && forLand) {
      return (
        <NoticeScreen title="The field record is not ready yet" onClose={forLand.onClose}
          text="Nila is still building this member's field record from the satellite images. This can take up to an hour. Make the crop plan later; the member shows their QR again then."
          rows={[['Member', forLand.label || name], ['Land title', String(forLand.landId)]]} />
      );
    }
    if (!recordReady) return <Pending map={map} error={field.error} />;
    const sum = summarize(record);
    const now = growingNow(record, catalogue.data?.crops);
    const zoneIds = areasOf(record).map((z) => z.zone_id);
    const growingCount = zoneIds.filter((z) => !!now[z]).length;
    // Option A (12 Nov, as G2's top block): the record's facts as rows, then the button. 17 Nov: what grows now is
    // set on the areas screen, the last step before the plan (one screen with leave out and merge).
    return (
      <Sheet map={<AreaMap record={record} labels={nowLabelsOf(record, catalogue.data?.crops, growing)} />}
        landName={name /* 14 Nov: no 'Field record' title under the land's name */}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {sum.from && <KV k="Period" v={`${sum.from} – ${sum.to}`} />}
          <KV k="Cultivations" v={sum.cultivations} />
          <KV k="Areas" v={`${sum.areas}${growingCount ? ` · ${growingCount} growing` : ''}`} />
        </div>
        <Primary onClick={() => setStep('intro')}>{forLand ? 'Make the crop plan' : 'Make my crop plan'}</Primary>
      </Sheet>
    );
  }
  // 30 Nov (executive decision): what is on her land now, and joining areas, is the first question, then the 5 short
  // ones; the last of them makes the plan. 17 Nov's strips, trees and water presets are set here.
  const toAreas = () => { setError(undefined); setLeftOut(new Set()); setMergeTo({}); setPicked([]); setCardLow([false, Date.now()]);
    setGrowing((g) => ({ ...presets(areasOf(record), growingNow(record, catalogue.data?.crops), g), ...g })); setStep('leaveout'); };
  const finalOf = (z) => { const seen = new Set([z]); let t = mergeTo[z]; while (t && mergeTo[t] && !seen.has(t)) { seen.add(t); t = mergeTo[t]; } return t; };
  const rootOf = (z) => (mergeTo[z] ? finalOf(z) : z);
  const makePlan = async (cash) => {
    setError(undefined); setCashGiven(cash);
    try {
      // Every part of a joined area carries the area's answer (the node reads `growing` per area).
      const grow = { ...growing };
      for (const z of zoneOrder) if (rootOf(z) !== z && growing[rootOf(z)]) grow[z] = growing[rootOf(z)];
      const intake = { crops: [...crops], cows: COWS[cows], hard_months: months, land_role: LAND_ROLE[role], growing: grow };
      const confirmed = Object.keys(grow).filter((z) => grow[z] === 'empty' && emptyOk.has(z));
      if (confirmed.length) intake.empty_confirmed = confirmed;
      if (cash != null) intake.farm_cash_now = cash;
      const merge = Object.fromEntries(Object.keys(mergeTo).map((z) => [z, finalOf(z)]));
      const r = await submit.mutateAsync({ intake, exclude: [], merge });
      setJobId(r.job_id); setStep('making');
    } catch (e) { setError(e.message); }
  };
  if (at === 'intro') {
    return (
      <Sheet map={map} landName={name} title="What is a crop plan?">
        <Steps items={[
          ['Income all year', 'Different crops are ready at different times, so money comes in through the year, not once.'],
          ['Money in the hard months', 'You tell us which months are hard. The plan brings sales and cash to those months.'],
          ['Better soil, bigger harvests', 'Changing crops and keeping the soil covered makes it richer. Harvests grow year after year.'],
        ]} />
        <p style={{ ...muted, textAlign: 'center' }}>First, 4 short questions.</p>
        <Primary onClick={toAreas}>Start</Primary>
      </Sheet>
    );
  }
  if (at === 'crops') {
    return <CropsStep map={map} name={name} onBack={back('leaveout')} record={record} catalogue={catalogue.data?.crops || []} growing={growing}
      crops={crops} setCrops={setCrops} onContinue={() => setStep('role')} />;
  }
  if (at === 'role') {
    return (
      <Sheet map={map} landName={name} onBack={back('crops')}>
        <p style={{ ...muted, textAlign: 'center', margin: 0 }}>2 / 5</p>
        <h1 style={{ fontSize: 16, fontWeight: 700, textAlign: 'center' }}>What is this land for your family?</h1>
        {Object.keys(LAND_ROLE).map((k) => <Choice key={k} on={role === k} onClick={() => { setRole(k); setStep('cows'); }}>{k}</Choice>)}
      </Sheet>
    );
  }
  if (at === 'cows') {
    return (
      <Sheet map={map} landName={name} onBack={back('role')}>
        <p style={{ ...muted, textAlign: 'center', margin: 0 }}>3 / 5</p>
        <h1 style={{ fontSize: 16, fontWeight: 700, textAlign: 'center' }}>How many cows does this land feed?</h1>
        {Object.keys(COWS).map((k) => <Choice key={k} on={cows === k} onClick={() => { setCows(k); setStep('months'); }}>{k}</Choice>)}
      </Sheet>
    );
  }
  if (at === 'months') {
    const go = () => { setError(undefined); setStep('farmcash'); };
    return (
      <Sheet map={map} landName={name} onBack={back('cows')}>
        <p style={{ ...muted, textAlign: 'center', margin: 0 }}>4 / 5</p>
        <h1 style={{ fontSize: 16, fontWeight: 700, textAlign: 'center' }}>In which months does your family need money most?</h1>
        <p style={{ ...muted, textAlign: 'center' }}>Choose up to 3 months.</p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
          {MONTHS.map((m, i) => {
            const on = months.includes(i + 1);
            return (
              <button key={m} type="button" aria-pressed={on} disabled={!on && months.length >= 3}
                onClick={() => setMonths((x) => (on ? x.filter((v) => v !== i + 1) : [...x, i + 1]))}
                style={{ height: 44, borderRadius: 12, border: 0, fontWeight: 700, background: on ? C.accent : C.raised, color: on ? C.ink : C.text, opacity: !on && months.length >= 3 ? 0.5 : 1 }}>{m}</button>
            );
          })}
        </div>
        {error && <p style={{ color: C.coral }}>{error}</p>}
        <Primary disabled={submit.isPending} onClick={go}>Continue</Primary>
      </Sheet>
    );
  }
  if (at === 'farmcash') {
    // CP7b, her farm business's money now (executive decision 21 Oct). DESIGN GAP: no board. Optional and skippable:
    // skipped = no farm_cash_now at all (the cash flow starts at ₹0; nothing assumes or mentions her farm's money).
    // 30 Nov: the last question; it makes the plan (the areas screen comes first now).
    const make = (amount) => makePlan(amount);
    const n = Number(farmCash.replace(/[^0-9]/g, ''));
    const given = farmCash.trim() !== '' && Number.isFinite(n);
    return (
      <Sheet map={map} landName={name} onBack={back('months')}>
        <p style={{ ...muted, textAlign: 'center', margin: 0 }}>5 / 5</p>
        <h1 style={{ fontSize: 16, fontWeight: 700, textAlign: 'center' }}>Does your farm business have money now?</h1>
        <p style={{ ...muted, textAlign: 'center' }}>For example from a harvest you just sold. Optional, only used for your plan.</p>
        <label htmlFor="farm-cash" style={{ display: 'block', fontSize: 14, fontWeight: 700, margin: '8px 0' }}>Farm money now (₹)</label>
        <input id="farm-cash" inputMode="numeric" value={farmCash} placeholder="0"
          onChange={(e) => setFarmCash(e.target.value.replace(/[^0-9]/g, '').slice(0, 8))}
          style={{ width: '100%', height: 44, boxSizing: 'border-box', borderRadius: 12, border: 0, padding: '0 16px', fontSize: 16,
            fontFamily: 'inherit', background: C.raised, color: C.text }} />
        {error && <p style={{ color: C.coral }}>{error}</p>}
        <div style={{ display: 'flex', gap: 8, marginTop: 16 }}>
          <button type="button" disabled={submit.isPending} onClick={() => make(null)} style={{ ...secondaryBtn, opacity: submit.isPending ? 0.5 : 1 }}>Skip</button>
          <button type="button" disabled={submit.isPending || !given} onClick={() => make(n)} style={{ ...secondaryBtn, background: C.accent, color: C.ink, opacity: submit.isPending || !given ? 0.5 : 1 }}>Continue</button>
        </div>
      </Sheet>
    );
  }
  if (at === 'leaveout') {
    // What is on your land now (17 Nov, executive decision; the first question since 30 Nov): one map-led screen. She
    // taps one or more areas (the card comes up), sets a land cover or a crop for all of them at once (the card goes
    // down again while an area is still to set), and may join touching areas into one. A land cover keeps an area out
    // of the plan (no separate Leave out); joined areas are one area in this plan only, never stored with her land.
    const groupOf = (r) => zoneOrder.filter((z) => rootOf(z) === r);
    const roots = zoneOrder.filter((z) => rootOf(z) === z);
    const now = growingNow(record, catalogue.data?.crops);
    const cropList = sortedCrops(catalogue.data?.crops || []);
    const isSet = (r) => !!growing[r] || (!!now[r] && !now[r].unknown);
    const toSet = roots.filter((r) => !isSet(r));
    const nowLabels = nowLabelsOf(record, catalogue.data?.crops, growing);
    const make = () => { setError(undefined); setStep('crops'); };
    // After a pick: down to the map while an area is still to set, else up with the button.
    const settle = (left) => { setPicked([]); setCardLow([left > 0, Date.now()]); };
    const tap = (z) => {
      if (!z) return;
      const r = rootOf(z);
      const next = picked.includes(r) ? picked.filter((x) => x !== r) : [...picked, r];
      setPicked(next);
      setNowTab(null); setNowFind(null);
      setEmptyAsk(null);
      setCardLow([next.length === 0 && toSet.length > 0, Date.now()]);
    };
    // 8 Dec: Empty where the satellite may see a crop: Haiku on the node judges the latest passes (growing → the
    // confirm with its sentence, unclear → a note, harvesting → set at once); without the node, code's own check.
    const askEmpty = async () => {
      const zs = picked.flatMap(groupOf);
      const likely = zs.filter((z) => maybeGrowing(record, z));
      if (!likely.length) { pickCover('empty', true, false); return; }
      setEmptyAsk({ checking: true });
      let v = null;
      try { v = (await planApi.emptyCheck(landId, likely))?.zones; } catch { v = null; }
      if (v) {
        const growing = likely.filter((z) => v[z]?.verdict === 'growing');
        if (growing.length) { setEmptyAsk({ reason: v[growing[0]].reason, zones: growing }); return; }
        const unclear = likely.some((z) => v[z]?.verdict === 'unclear');
        pickCover('empty', true, false);
        if (unclear) setEmptyNote('unclear');
        return;
      }
      const seen = zs.filter((z) => seesCrop(record, z) != null);
      const ages = seen.map((z) => seesCrop(record, z));
      if (ages.length) { setEmptyAsk({ reason: `Its last image, from ${agoText(Math.min(...ages))}, shows a full crop on this area.`, zones: seen }); return; }
      pickCover('empty', true, false);
    };
    const pickCover = (key, sure = false, confirmed = sure) => {
      if (key === 'empty' && !sure) { setEmptyNote(null); askEmpty(); return; }
      if (key === 'empty' && confirmed) setEmptyOk((o) => new Set([...o, ...picked.flatMap(groupOf)]));
      if (key !== 'empty') setEmptyNote(null);
      setEmptyAsk(null);
      const g2 = { ...growing };
      for (const r of picked) for (const z of groupOf(r)) g2[z] = key;
      setGrowing(g2);
      // A crop she grows now joins her crops (the crops question came before this screen).
      if (cropList.some((c) => c.key === key)) setCrops((c) => new Set([...c, key]));
      settle(toSet.filter((r) => !picked.includes(r)).length);
    };
    // Join: the selected areas, if they touch as one group, become one (the largest keeps its name).
    const areas = areasOf(record);
    const sizeOf = (r) => groupOf(r).reduce((s, z) => s + (areas.find((a) => a.zone_id === z)?.area_m2 || 0), 0);
    const touching = (() => {
      if (picked.length < 2) return false;
      const near = (a, b) => groupOf(a).some((z) => neighboursOf(areas, z).some((n) => rootOf(n) === b));
      const seen = new Set([picked[0]]); const q = [picked[0]];
      while (q.length) { const a = q.shift(); for (const b of picked) if (!seen.has(b) && near(a, b)) { seen.add(b); q.push(b); } }
      return seen.size === picked.length;
    })();
    const join = () => {
      const keep = picked.reduce((a, b) => (sizeOf(b) > sizeOf(a) ? b : a));
      const to = { ...mergeTo };
      for (const r of picked) if (r !== keep) to[r] = keep;
      setMergeTo(to);
      // 20 Nov: joined, the selection clears (the card goes down while an area is still to set), so the joined area
      // shows on the map as one; a tap on it selects it again.
      settle(toSet.length);
    };
    const split = () => {
      const r = picked[0];
      const to = { ...mergeTo };
      for (const z of groupOf(r)) delete to[z];
      setMergeTo(to);
      setPicked(groupOf(r));
    };
    // 20 Nov: every area keeps its accent line here, also once a cover is set (its fill alone left it without one).
    const labels = Object.fromEntries(zoneOrder.map((z) => [z, rootOf(z) !== z ? { join: rootOf(z) }
      : { ...(nowLabels[z] || { text: areaName(z) }), sel: picked.includes(z), edge: '#D4CF5A' }]));
    // The row's order: on a strip (a land cover set or preset) the land covers first, else her crops first.
    const covered = picked.length > 0 && picked.every((r) => COVERS.some((c) => c.key === growing[r]));
    const mine = cropList.filter((c) => crops.has(c.key));
    const rest = cropList.filter((c) => !crops.has(c.key));
    const same = picked.length > 0 && picked.every((r) => growing[r] === growing[picked[0]]) ? growing[picked[0]] : undefined;
    // 6 Dec: one tab at a time; it opens on the tab of what is set (a land cover, or the crop's group), else Crops.
    const tab = nowTab || (covered ? 'covers' : tabOf(cropList.find((c) => c.key === same)));
    // 30 Dec: the search (as the year row's, 28 Dec): the whole list with the land covers, by either language's name.
    const nq = (nowFind || '').trim().toLowerCase();
    const row = nowFind !== null
      ? [...mine, ...rest, ...COVERS].filter((c) => !nq || [c.name, ...localNames(c.key)].some((x) => String(x || '').toLowerCase().includes(nq)))
      : tab === 'covers' ? COVERS : [...mine, ...rest].filter((c) => tabOf(c) === tab);
    const nowNoMatch = nowFind !== null && !!nq && !row.length;
    const joined = picked.length === 1 && groupOf(picked[0]).length > 1;
    const title = picked.length === 1 ? areaName(picked[0]) : `${picked.length} areas selected`;
    return (
      <Sheet map={record ? <AreaMap record={record} labels={labels} onSelect={tap}
        fitBottom={Math.round(window.innerHeight / 2) + 72} /> : map} landName={name} onBack={picked.length ? () => settle(toSet.length) : back('intro')}
        low={cardLow[0]} lowKey={cardLow[1]}>
        {picked.length && emptyAsk?.checking ? (
          <p role="status" style={{ ...muted, textAlign: 'center' }}>Checking the satellite images…</p>
        ) : picked.length && emptyAsk ? (
          <div role="alertdialog" aria-label="Please check with the farmer if the land is ready to grow new crops." style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {/* 8 Dec: with several areas selected, name the ones the satellite sees growing. */}
            {/* 8 Dec: a question for the leader to ask the farmer; the record's crop and since when. */}
            <h1 style={{ fontSize: 16, fontWeight: 700, textAlign: 'center', margin: 0 }}>Please check with the farmer if {(() => {
              const n = picked.length > 1 && emptyAsk.zones?.length ? emptyAsk.zones.map(areaName) : null;
              if (!n) return 'the land is';
              return n.length === 1 ? `${n[0]} is` : `${n.slice(0, -1).join(', ')} and ${n.at(-1)} are`;
            })()} ready to grow new crops.</h1>
            {/* 8 Dec: one sentence: since when the record shows the crop, and its last image. */}
            <p style={{ margin: 0, textAlign: 'center' }}>{(() => {
              const zs = emptyAsk.zones || picked.flatMap(groupOf);
              const since = plantedOn(record, zs);
              const ages = zs.map((z) => seesCrop(record, z)).filter((x) => x != null);
              const last = ages.length ? agoText(Math.min(...ages)) : null;
              if (since && last) return `The record shows a crop growing here since ${since}, and a full crop on its last image, ${last}.`;
              if (since) return `The record shows a crop growing here since ${since}.`;
              if (last) return `The record shows a full crop here on its last image, ${last}.`;
              return emptyAsk.reason;
            })()}</p>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" onClick={() => setEmptyAsk(null)} style={secondaryBtn}>Change to a crop</button>
              <button type="button" onClick={() => pickCover('empty', true)} style={{ ...secondaryBtn, background: C.accent, color: C.ink }}>Leave empty</button>
            </div>
          </div>
        ) : picked.length ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <h1 style={{ fontSize: 16, fontWeight: 700, textAlign: 'center', margin: 0 }}>{title}</h1>
            {nowFind === null ? (
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <Segmented label="Crop groups" width="scroll" value={tab} onChange={setNowTab} options={NOW_TABS} />
                </div>
                <button type="button" aria-label="Search crops" onClick={() => setNowFind('')} style={{ width: 44, height: 44, flexShrink: 0, borderRadius: 12,
                  border: 0, background: C.raised, padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
                  <SearchIcon color={C.text} />
                </button>
              </div>
            ) : (
              <div style={{ display: 'flex', gap: 8 }}>
                <input type="search" autoFocus value={nowFind} onChange={(e) => setNowFind(e.target.value)} placeholder="Search crops" aria-label="Search crops"
                  style={{ height: 44, flexGrow: 1, minWidth: 0, borderRadius: 12, border: 0, background: C.raised, color: C.text, fontFamily: FONT, fontSize: 16,
                    padding: '0 14px', outline: 'none', boxSizing: 'border-box' }} />
                <ClearButton label="Close the search" onClick={() => setNowFind(null)} />
              </div>
            )}
            {nowNoMatch && <InfoFooter tone="warn" text="No crop found" onClose={() => setNowFind('')} />}
            {/* One row of cards, as the border shapes (17 Nov): a tap sets it for every area selected. */}
            <div role="group" aria-label="What is here now" style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 4 }}>
              {row.map((c) => (
                <button key={c.key} type="button" aria-pressed={same === c.key} onClick={() => pickCover(c.key)} style={{
                  flex: '0 0 84px', border: `2px solid ${same === c.key ? C.accent : C.raised}`, borderRadius: 12, background: C.raised, padding: 0,
                  overflow: 'hidden', display: 'flex', flexDirection: 'column', alignItems: 'stretch', color: C.text, fontFamily: FONT, cursor: 'pointer' }}>
                  <span aria-hidden="true" style={{ height: 40, background: c.colour || C.muted }} />
                  <span style={{ fontSize: 12, fontWeight: 700, padding: '6px 4px', lineHeight: 1.2, minHeight: 30, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>{c.name}
                    <LocalName k={c.key} style={{ fontSize: 11, marginTop: 2 }} /></span>
                </button>
              ))}
            </div>
            {touching && (
              <>
                <button type="button" onClick={join} style={{ ...secondaryBtn, flex: 'none', width: '100%' }}>Join into one area</button>
                <p role="note" style={{ ...muted, margin: 0, textAlign: 'center' }}>Joined areas get the same crop in every season of the plan. Join only areas that are really one field.</p>
              </>
            )}
            {joined && <button type="button" onClick={split} style={{ ...secondaryBtn, flex: 'none', width: '100%' }}>Split</button>}
          </div>
        ) : (
          <>
            <h1 style={{ fontSize: 16, fontWeight: 700, textAlign: 'center' }}>What is on your land now?</h1>
            {emptyNote === 'unclear' && <p role="note" style={{ ...muted, textAlign: 'center', margin: 0 }}>The satellite images of that area are unclear. Check that nothing grows there before you plan a crop.</p>}
            <p style={{ ...muted, textAlign: 'center' }}>Tap one or more areas on the map.</p>
            {toSet.length > 0 && <p style={{ ...muted, textAlign: 'center', margin: '4px 0 0', color: C.coral }}>{toSet.length} not set yet</p>}
            {error && <p style={{ color: C.coral }}>{error}</p>}
            <Primary disabled={toSet.length > 0} onClick={make}>Continue</Primary>
          </>
        )}
      </Sheet>
    );
  }
  if (at === 'making') {
    return (
      // No farm name over the wait (26 Oct): the card's header says whose plan is made (a leader for a member: the name).
      <Sheet map={map} title={forLand ? 'Making the crop plan' : 'Making your crop plan'} noSettings>
        <Making label={forLand ? 'Making the crop plan' : undefined} jobId={jobId} onDone={(pid) => { setMadeId(pid); qc.invalidateQueries({ queryKey: qkPlan.plan(landId) }); setStep(afterMake); setAfterMake('why'); }}
          onError={(e) => { setError(e); setStep('farmcash'); }} />
      </Sheet>
    );
  }
  if (at === 'why') {
    // After a new plan or a change, the cached plan is the old one until the refetch lands: show the new one only.
    const fresh = !madeId || plan?.id === madeId;
    // Tamil (Anand, 4 Nov): the LLM's Tamil version, shown first when there is one; English one tap away.
    const ta = fresh ? plan?.plan?.explain?.ta?.text : null;
    const text = ta && lang === 'ta' ? ta : fresh ? plan?.plan?.explain?.text || plan?.plan?.proposal_why : null;
    // 30 Dec (leaders' feedback): Back on a draft's Why this plan asks first; Start new removes the draft and opens the
    // first question, Keep this plan stays.
    if (askNew) {
      return (
        <Sheet map={map} landName={name} onBack={() => setAskNew(false)}>
          <h1 style={{ fontSize: 16, fontWeight: 700, textAlign: 'center' }}>Start a new plan?</h1>
          <p style={{ lineHeight: 1.5 }}>The plan just made will be removed.</p>
          <Primary disabled={discard.isPending} onClick={async () => { await renew('intro'); setAskNew(false); }}>{discard.isPending ? 'Removing…' : 'Start new'}</Primary>
          <button type="button" onClick={() => setAskNew(false)} style={{ ...secondaryBtn, width: '100%', flex: 'none' }}>Keep this plan</button>
        </Sheet>
      );
    }
    return (
      <Sheet map={map} landName={name} onBack={plan?.status === 'draft' ? () => setAskNew(true) : undefined}>
        {/* The info button opens "What this plan is based on" (21 Oct): the node's plan.basis, by code. */}
        <h1 style={{ fontSize: 16, fontWeight: 700, textAlign: 'center', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
          Why this plan{fresh && plan && <InfoButton label="What this plan is based on" onClick={() => setBasisOpen(true)} />}
        </h1>
        {text ? <p style={{ lineHeight: 1.5 }}>{text}</p> : <p style={muted}>…</p>}
        {ta && (
          <button type="button" onClick={() => setLang((l) => (l === 'ta' ? 'en' : 'ta'))}
            style={{ background: 'none', border: 0, padding: 0, color: C.accent, fontFamily: FONT, fontSize: 14, cursor: 'pointer' }}>
            {lang === 'ta' ? 'In English' : 'தமிழில்'}
          </button>
        )}
        {text && <ReadAloud text={text} lang={ta && lang === 'ta' ? 'ta-IN' : 'en-IN'} />}
        {basisOpen && <BasisDrawer basis={plan?.plan?.basis} onClose={() => setBasisOpen(false)} />}
        <Primary disabled={!fresh} onClick={() => setStep('plan')}>See my plan</Primary>
        {/* Renew plan (moved from CP10, executive decision 21 Oct): her draft is removed and she starts again on CP1. */}
        {plan?.status === 'draft' && (
          <button type="button" onClick={() => renew()} disabled={discard.isPending} style={{ ...secondaryBtn, width: '100%', marginTop: 8, opacity: discard.isPending ? 0.5 : 1 }}>
            {discard.isPending ? 'Removing…' : 'Renew plan'}
          </button>
        )}
        {error && <p style={{ ...muted, color: C.coral }}>{error}</p>}
      </Sheet>
    );
  }
  if (at === 'plan' && plan) {
    const ss = plan.plan.seasons || [];
    const zones = zoneOrder.filter((z) => plan.plan.proposal[z]).concat(Object.keys(plan.plan.proposal).filter((z) => !zoneOrder.includes(z)));
    const readOnly = plan.status !== 'draft';
    const step1 = (d) => { const k = zones.indexOf(area); pickArea(zones[(k + d + zones.length) % zones.length]); };
    // The bar steps plan years (12 Nov: Oct–Sep, "2026–27"); the map shows the first season of the year shown.
    // 12 Nov: the bar also steps back through the record's years (history, faded, on the chart and the map); a button
    // above it comes back to this year.
    const planYears = [...new Set(ss.map((x) => planYear(x.start)))];
    const first = Math.min(firstRecordYear(record) ?? planYears[0], planYears[0]);
    const years = Array.from({ length: Math.max(...planYears) - first + 1 }, (_, i) => first + i);
    const y0 = pastYear ?? planYear(ss[Math.min(season, ss.length - 1)]?.start);
    const toYear = (d) => {
      const y = years[Math.max(0, Math.min(years.length - 1, years.indexOf(y0) + d))];
      if (planYears.includes(y)) { setPastYear(null); setSeason(Math.max(0, ss.findIndex((x) => planYear(x.start) === y))); } else setPastYear(y);
    };
    const thisYear = planYears.includes(planYear()) ? planYear() : planYears[0];
    const reset = () => { setPastYear(null); setSeason(Math.max(0, ss.findIndex((x) => planYear(x.start) === thisYear))); };
    const bar = area
      ? <SlideBar label={<b>{areaName(area)}</b>} prevLabel="Previous area" nextLabel="Next area" onPrev={() => step1(-1)} onNext={() => step1(1)} />
      : ss.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
          {y0 !== thisYear && (
            <button type="button" onClick={reset} style={{ height: 32, padding: '0 14px', borderRadius: 16, border: 0, background: 'rgba(18,18,18,0.85)', color: C.accent,
              fontFamily: FONT, fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>Back to {yearLabel(null, thisYear)}</button>
          )}
          <div style={{ alignSelf: 'stretch' }}>
            <SlideBar label={`${yearLabel(null, y0)}${pastYear != null ? ' · from your record' : ''}`} prevLabel="Previous year" nextLabel="Next year" onPrev={() => toYear(-1)} onNext={() => toYear(1)} />
          </div>
        </div>
      );
    // Editing straight away (17 Nov, executive decision): on a draft plan she taps one or more areas on the map (or in
    // the list) and the card shows their year as one row; nothing to switch on first. Each crop tapped fills the next free spot for its own grow length; the
    // row is sent once with Update (one change per season, per area), then the node recomputes and writes the pros
    // and cons for each area's whole year.
    const editable = (!readOnly || (editApproved && approved)) && pastYear == null;
    const z0 = editSel[0];
      const bases = Object.fromEntries(editSel.map((z) => [z, rowOf(plan, z)]));
      const free0 = editSel.map((z) => bases[z].free0).filter(Boolean).sort().pop() || null;
      // 29 Nov: a ratoon on the row follows the crop before it; areas edited together share it only when they agree.
      const prevs = [...new Set(editSel.map((z) => bases[z].prev0))];
      const before0 = prevs.length === 1 ? { prev0: prevs[0], ratoons0: Math.max(...editSel.map((z) => bases[z].ratoons0 || 0)) } : {};
      const { bars } = fill(rowKeys, { seasons: ss, cat: names, free0, ...before0 });
      const toggle = (z) => {
        if (!z || saving) return;
        const next = editSel.includes(z) ? editSel.filter((x) => x !== z) : [...editSel, z];
        if (!editSel.length && next.length) setRowKeys(rowOf(plan, z).keys);
        setEditSel(next); setRowNote(undefined);
      };
      // 19 Nov: a manure is pinned to any crop already on the row: its chip, then that crop's bar.
      const crops = bars.filter((b) => !b.bio && b.key !== GREEN_MANURE.key);
      // 9 Dec: why a crop cannot grow with the crop on bar b (null: it can).
      const interOn = (key, b) => (b.whole && !b.sow ? 'Not an intercrop' : interWhy(splitInter(b.key)[0], key, names, b.sow ? b.sow.getMonth() + 1 : null));
      const interReason = (key) => (crops.some((b) => !interOn(key, b)) ? null : crops.length ? interOn(key, crops[0]) : 'Add a crop first');
      const growWith = rowTab === 'intercrops';
      const add = (key) => {
        if (growWith) {
          const why = interReason(key);
          if (why) { setInterPeg(null); setRowNote(`${cropOf(key, names).name}: ${why.replace(/^./, (x) => x.toLowerCase())}.`); return; }
          setInterPeg(interPeg === key ? null : key); setRowNote(undefined); return;
        }
        // 20 Nov: a green manure too is pinned to a crop on the row (its chip, then the crop's bar).
        if ((isBio(key) || key === GREEN_MANURE.key) && crops.length) { setPeg(peg === key ? null : key); setRowNote(undefined); return; }
        setPeg(null);
        const keys = [...rowKeys, key];
        if (fill(keys, { seasons: ss, cat: names, free0, ...before0 }).dropped.includes(key)) {
          setRowNote(`${cropOf(key, names).name}: ${whyNoRoom(key, rowKeys, { seasons: ss, cat: names, free0, ...before0 }).replace(/^./, (x) => x.toLowerCase())}.`); return;
        }
        setRowKeys(keys); setRowNote(undefined);
      };
      // The bars are the kept keys in order (a key with no room never enters the row), so bar i is key i.
      const dropAt = (i) => {
        if (interPeg) {
          const b = bars[i];
          const why = b.bio || b.key === GREEN_MANURE.key ? 'Not an intercrop' : interOn(interPeg, b);
          if (why) { setRowNote(`${cropOf(interPeg, names).name}: ${why.replace(/^./, (x) => x.toLowerCase())}.`); return; }
          setRowKeys(rowKeys.map((k, n) => (n === i ? withInter(k, interPeg) : k))); setInterPeg(null); setRowNote(undefined); return;
        }
        // 9 Dec: a bar with an intercrop: the first tap removes the intercrop, the crop stays.
        if (!peg && bars[i].inter) { setRowKeys(rowKeys.map((k, n) => (n === i ? withInter(k, null) : k))); setRowNote(undefined); return; }
        if (peg) {
          if (!bars[i].bio && bars[i].key !== GREEN_MANURE.key) {
            const next = pegBio(rowKeys, i, peg);
            // No room for it before that crop (the field is busy up to its sowing): said, the row unchanged.
            // Only the manure itself counts: a crop outside the crop list on the row is dropped by the row anyway.
            if (fill(next, { seasons: ss, cat: names, free0, ...before0 }).dropped.includes(peg)) {
              setPeg(null); setRowNote(`${cropOf(peg, names).name}: no room before ${String(names[bars[i].key]?.name || bars[i].key).toLowerCase()}.`); return;
            }
            setRowKeys(next);
          }
          setPeg(null); setRowNote(undefined); return;
        }
        setRowKeys(rowKeys.filter((_, k) => k !== i)); setRowNote(undefined);
      };
      const stop = () => { setEditSel([]); setRowKeys([]); setRowNote(undefined); setPeg(null); setInterPeg(null); setRowFind(null); };
      const update = async () => {
        setError(undefined);
        // 19 Nov: a bio manure goes before a crop; without one after it there is nothing to send it with.
        if (bars.some((b) => b.waiting)) { setRowNote('Add the crop the manure goes before.'); return; }
        const changes = Object.fromEntries(editSel.map((z) => [z, toChanges(fill(rowKeys, { seasons: ss, cat: names, free0: bases[z].free0, prev0: bases[z].prev0, ratoons0: bases[z].ratoons0 }).bars, ss, bases[z].locked)]));
        try {
          const res = await revise.mutateAsync({ planId: plan.id, note: '', changes });
          setSaveJob(res.job_id);   // the edit closes when the new plan is read (the save job's effect)
        } catch (e) { setError(e.message); }
      };
    if (editable && z0) {
      const mine = (plan.plan.intake?.crops || []).filter((k) => names[k]);
      // 19 Nov: the bio manures after the green manure; each goes before the next crop tapped.
      // 20 Nov: crops and manures (green and bio) on two tabs of one row.
      const cropsList = [...mine.map((k) => names[k]), ...sortedCrops(catalogue.data?.crops || []).filter((c) => !mine.includes(c.key))];
      // 5 Dec (plan 055): a tab per crop group next to Manures; grains, millets, pulses, oilseeds, long crops and cattle feed
      // stay on Crops.
      // 9 Dec: the Intercrops tab lists only the crops that can grow with a crop on the row.
      // 28 Dec: the search shows the whole list (every tab), narrowed by the first or the second language's name.
      const q = (rowFind || '').trim().toLowerCase();
      const found = (c) => !q || [c.name, ...localNames(c.key)].some((n) => String(n || '').toLowerCase().includes(q));
      const list = (rowFind !== null ? (growWith ? cropsList.filter((c) => !interReason(c.key)) : [...cropsList, GREEN_MANURE, ...BIO_MANURES])
        : rowTab === 'manures' ? [GREEN_MANURE, ...BIO_MANURES] : growWith ? cropsList.filter((c) => !interReason(c.key))
          : cropsList.filter((c) => tabOf(c) === rowTab)).filter(found);
      const noMatch = rowFind !== null && !!q && !list.length;
      // Advice by code (17 Nov): tags, faded and advised crops, one sentence; every crop can still be tapped.
      const advice = rowAdvice(list, rowKeys, { seasons: ss, cat: names, free0, ...before0, wells: plan.plan.inputs?.wells, hardMonths: plan.plan.intake?.hard_months || [] });
      const shownList = ordered(list, advice);
      const selLabels = Object.fromEntries(Object.entries(labels).map(([z, l]) => [z, editSel.includes(z) ? { ...l, sel: true } : l]));
      const slots0 = slotsOf(ss)[0]?.start;
      const pos = (d) => (slots0 ? Math.max(0, Math.min(12, (d.getFullYear() - slots0.getFullYear()) * 12 + d.getMonth() - slots0.getMonth() + (d.getDate() - 1) / 31)) : 0);
      const freeAt = free0 ? pos(new Date(`${free0}T00:00:00`)) : 0;
      const axis = slots0 ? Array.from({ length: 12 }, (_, i) => MON1[(slots0.getMonth() + i) % 12]) : [];
      return (
        <Sheet map={record ? <AreaMap record={record} labels={selLabels} onSelect={toggle} fitBottom={Math.round(window.innerHeight / 2) + 72}
          chip="Tap more areas to change them together" /> : map}
          landName={name} onBack={stop}>
          {(
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {/* 20 Nov: no count for several areas (the map shows them selected); one area keeps its name. */}
              {editSel.length === 1 && <h1 style={{ fontSize: 16, fontWeight: 700, textAlign: 'center', margin: 0 }}>{areaName(z0)}</h1>}
              {/* The year row: what stands now (fixed), then her crops; a tap on a crop's bar takes it out. */}
              <div>
                <div style={{ position: 'relative', height: 40, background: C.raised, borderRadius: 8, overflow: 'hidden' }}>
                  {freeAt > 0 && <span title="Growing now" style={{ position: 'absolute', left: 0, width: `${(freeAt / 12) * 100}%`, top: 0, bottom: 0,
                    background: `repeating-linear-gradient(45deg, ${C.muted} 0 3px, transparent 3px 6px)`, opacity: 0.6 }} />}
                  {bars.map((b, i) => {
                    const c = cropOf(b.key, names) || GREEN_MANURE;
                    const s0 = pos(b.sow); const s1 = Math.max(s0 + 0.3, pos(b.end));
                    const ic = b.inter && names[b.inter];
                    // 9 Dec: a bar the waiting intercrop can join is outlined.
                    const joinable = interPeg && !b.bio && b.key !== GREEN_MANURE.key && !interOn(interPeg, b);
                    // A bio manure waiting for its crop is drawn faded (19 Nov).
                    return (
                      <button key={`${b.key}-${i}`} type="button" aria-label={ic ? `Remove ${ic.name.toLowerCase()}` : `Take out ${c.name}`} onClick={() => dropAt(i)} style={{ position: 'absolute',
                        boxShadow: joinable ? `inset 0 0 0 2px ${C.accent}` : undefined,
                        left: `${(s0 / 12) * 100}%`, width: `calc(${((s1 - s0) / 12) * 100}% - 2px)`, top: 0, bottom: 0, border: 0, borderRadius: 6, padding: '0 6px',
                        background: ic ? interFill(c.colour || C.muted, ic.colour || C.muted) : c.colour || C.muted, color: C.ink, fontFamily: FONT, fontSize: 12, fontWeight: 700, overflow: 'hidden', whiteSpace: 'nowrap',
                        textOverflow: 'ellipsis', cursor: 'pointer', textAlign: 'left', opacity: b.waiting ? 0.5 : 1 }}>{ic ? `${c.name} + ${ic.name}` : c.name}</button>
                    );
                  })}
                </div>
                <div style={{ display: 'flex', marginTop: 4 }}>{axis.map((m, i) => <span key={i} style={{ flex: 1, textAlign: 'center', fontSize: 11, color: C.muted }}>{m}</span>)}</div>
              </div>
              {advice.sentence && <p role="note" style={{ margin: 0, textAlign: 'center', fontSize: 14 }}>{advice.sentence}</p>}
              {/* 28 Dec: a search icon at the tab row's end turns the row into a search field; the × brings the tabs back. */}
              {rowFind === null ? (
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <Segmented label="Crop groups" width="scroll" value={rowTab} onChange={(v) => { setRowTab(v); setPeg(null); setInterPeg(null); }} options={ROW_TABS} />
                  </div>
                  <button type="button" aria-label="Search crops" onClick={() => setRowFind('')} style={{ width: 44, height: 44, flexShrink: 0, borderRadius: 12,
                    border: 0, background: C.raised, padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
                    <SearchIcon color={C.text} />
                  </button>
                </div>
              ) : (
                <div style={{ display: 'flex', gap: 8 }}>
                  <input type="search" autoFocus value={rowFind} onChange={(e) => setRowFind(e.target.value)} placeholder="Search crops" aria-label="Search crops"
                    style={{ height: 44, flexGrow: 1, minWidth: 0, borderRadius: 12, border: 0, background: C.raised, color: C.text, fontFamily: FONT, fontSize: 16,
                      padding: '0 14px', outline: 'none', boxSizing: 'border-box' }} />
                  <ClearButton label="Close the search" onClick={() => setRowFind(null)} />
                </div>
              )}
              <p style={{ ...muted, margin: 0, textAlign: 'center', color: peg || interPeg ? C.accent : undefined }}>{peg ? 'Tap the crop on the row the manure goes before.'
                : interPeg ? 'Tap the crop on the row it grows with.'
                : rowTab === 'manures' ? 'Tap a manure, then the crop on the row it goes before.'
                : growWith ? (crops.length ? 'Tap a crop, then the crop on the row it grows with.' : 'Add a crop first.') : 'Tap a crop to add it to the row.'}</p>
              <div role="group" aria-label="Crops" style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 4 }}>
                {shownList.map((c) => {
                  const pinnable = (isBio(c.key) || c.key === GREEN_MANURE.key) && crops.length;
                  // 9 Dec: in Grow with, a crop that can grow with no crop on the row is greyed with its reason.
                  const notWith = growWith ? interReason(c.key) : null;
                  const dim = growWith ? !!notWith : advice.faded.has(c.key) && !pinnable;
                  const good = growWith ? interPeg === c.key : (advice.front.has(c.key) && !dim) || peg === c.key;
                  return (
                    <button key={c.key} type="button" disabled={saving} onClick={() => add(c.key)} style={{
                      flex: '0 0 92px', border: `2px solid ${good ? C.accent : C.raised}`, borderRadius: 12, background: C.raised, padding: 0, overflow: 'hidden',
                      display: 'flex', flexDirection: 'column', alignItems: 'stretch', color: C.text, fontFamily: FONT, cursor: 'pointer', opacity: dim ? 0.45 : 1 }}>
                      <span aria-hidden="true" style={{ height: 32, background: c.colour || C.muted }} />
                      <span style={{ fontSize: 12, fontWeight: 700, padding: '6px 4px 2px', lineHeight: 1.2, textAlign: 'center' }}>{c.name}</span>
                      <LocalName k={c.key} style={{ fontSize: 11, lineHeight: 1.2, padding: '0 4px 4px', textAlign: 'center' }} />
                      {(growWith ? (notWith ? [{ text: notWith }] : []) : pinnable ? [] : advice.tags[c.key] || []).map((t) => (
                        <span key={t.text} style={{ fontSize: 10, lineHeight: 1.2, padding: '0 4px 4px', textAlign: 'center', color: t.good ? C.accent : C.muted }}>{t.text}</span>
                      ))}
                    </button>
                  );
                })}
              </div>
              {/* 18 Nov: the warning in the info panel on top of the bottom bar, not in the card. */}
              {rowNote ? <InfoFooter tone="warn" text={rowNote} onClose={() => setRowNote(undefined)} />
                : noMatch && <InfoFooter tone="warn" text="No crop found" onClose={() => setRowFind('')} />}
              {error && <p style={{ color: C.coral, margin: 0 }}>{error}</p>}
              {/* 17 Nov: Cancel | Update side by side. */}
              <div style={{ display: 'flex', gap: 8 }}>
                <button type="button" disabled={saving} onClick={stop} style={{ ...secondaryBtn, opacity: saving ? 0.5 : 1 }}>Cancel</button>
                <button type="button" disabled={saving} onClick={update} style={{ ...secondaryBtn, background: C.accent, color: C.ink, opacity: saving ? 0.5 : 1 }}>{saving ? 'Updating…' : 'Update'}</button>
              </div>
            </div>
          )}
        </Sheet>
      );
    }
    const next = zones.find((z) => z !== area && !checked.has(z));
    // 16 Nov: the approved plan's season chips here too (the same chips and state); not in a record year.
    const shown = Math.min(season, Math.max(0, ss.length - 1));
    const chipsOn = pastYear == null && yearSeasons(ss, shown).length > 1;
    return (
      <Sheet map={editable && record ? <AreaMap record={record} labels={labels} onSelect={toggle} fitBottom={Math.round(window.innerHeight / 2) + 72}
        chip="Tap areas to change" /> : map}
        landName={name} bar={bar} resetKey={area || ''} onBack={editApproved ? () => setEditApproved(false) : back('why')}
        // 19 Nov: as on the approved plan, no chip is on at first (the whole plan; the map shows the first season); a
        // chip tapped filters the chart and the table and shows its season on the map, tapped again it is off.
        tools={!area && chipsOn && <SeasonChips ss={ss} i={shown} on={gridSeason} onPick={(k) => { setSeason(k); setGridSeason((g) => (g === k ? null : k)); }} />}>
        {area ? (
          <AreaCard plan={plan} zone={area} name={areaName(area)} record={record} area={areasOf(record).find((z) => z.zone_id === area)}
            accepted={checked.has(area)} total={zones.length} readOnly={readOnly} y0={y0}
            nextName={next ? areaName(next) : null} onNext={() => pickArea(next)} onAll={toTerms}
            onAccept={() => { const n = new Set(checked); n.add(area); setChecked(n); pickArea(zones.find((z) => !n.has(z)) || null); }}
            crops={catalogue.data?.crops} changing={saving}
            picked={pending[area] || {}}
            onRemove={() => setRemoving(area)} />
        ) : (
          <PlanView plan={plan} record={record} checked={checked} areaNo={areaNo} areaName={areaName} onAccept={toTerms} readOnly={readOnly} y0={y0} onArea={editable ? toggle : pickArea}
            crops={catalogue.data?.crops} changing={saving} pending={pending}
            ticks={ticks} onTick={(k) => setTicks((t) => { const n = new Set(t); if (n.has(k)) n.delete(k); else n.add(k); return n; })}
            off={chipsOn && gridSeason != null ? seasonsOff(ss, shown, new Set([ss[shown].slot])) : undefined}
            slots={chipsOn && gridSeason != null ? new Set([ss[shown].slot]) : undefined}
            />
        )}
        {error && <p style={{ color: C.coral }}>{error}</p>}
        {removing && (() => {
          // CP10 remove-area confirm (21 Oct): the node removes it by code (no Claude call).
          const label = areaName(removing);
          const remove = async () => {
            setError(undefined);
            try {
              const r = await revise.mutateAsync({ planId: plan.id, note: '', changes: {}, remove: [removing] });
              setChecked((c) => { const n = new Set(c); n.delete(removing); return n; });
              setRemoving(null); pickArea(null); setAfterMake('plan'); setJobId(r.job_id); setStep('making');
            } catch (e) { setError(e.message); setRemoving(null); }
          };
          return (
            <Drawer title={`Remove ${label} from your plan?`} onClose={() => setRemoving(null)}
              actions={[{ label: revise.isPending ? 'Removing…' : 'Remove', primary: true, disabled: revise.isPending, onClick: remove },
                { label: 'Cancel', onClick: () => setRemoving(null) }]}>
              <p style={{ ...muted, margin: 0 }}>No crops, loans or vouchers are planned on it. You can add it back by renewing the plan.</p>
            </Drawer>
          );
        })()}
      </Sheet>
    );
  }
  if (at === 'terms' && plan) {
    // CP11 (board CropPlanTerms): the money chart, the two conditions, read-and-accept. The card scrolls inside.
    const go = async () => {
      setError(undefined);
      if (forLand || self) { await makeMine(); return; }
      try { await accept.mutateAsync({ plan, conditions: condTicks(plan, ticks).ids }); setStep('waiting'); } catch (e) { setError(e.message); }
    };
    // The checks she ticks before I accept (12 Nov): first and foremost that she repays all of it, principal and interest.
    const owe = repayment(plan);
    const lastMon = owe.last && new Date(`${owe.last}-01`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
    const checks = [
      // Locally, paying only the interest and keeping the principal is common; Nila does not work that way (12 Nov).
      ['repay', `I pay back all ${inr(owe.total)}, not only the interest.`],
      owe.parts > 0 && ['when', `I pay after each harvest, all by ${lastMon}.`],
      ['change', <>I understand all numbers are subject to change.<span style={{ display: 'block', fontWeight: 400, color: C.muted }}>When you get the cash, your union can change the amounts.</span></>],
      // An edited plan's conditions (16 Nov), the same ticks as on the plan: all of them before I accept.
      ...(plan.plan.conditions || []).map((c) => [`c:${c.id}`, c.text]),
    ].filter(Boolean);
    const read = checks.every(([key]) => ticks.has(key));
    const tick = (key) => setTicks((t) => { const n = new Set(t); if (n.has(key)) n.delete(key); else n.add(key); return n; });
    return (
      <Sheet map={map} landName={name} onBack={back('plan')} scroll full>
        {/* 12 Nov (Carst): the screen answers the money question. What she gets and the interest come first (sales are an
            estimate); one chart holds the year; the notices made way for the plan's basis, shortened. */}
        {(() => {
          const due = repayment(plan);
          const mon = (m) => m && new Date(`${m}-01`).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' });
          // The field record's segment rows (12 Nov): what she gets, the interest, when she repays; then a line.
          return (
            <Section title="Crop agreement" style={{ borderTop: 0, marginTop: 0, paddingTop: 0 }}>
              <KV k="You get" v={inr(due.get)} />
              <KV k="Interest" v={inr(due.interest)} />
              {due.parts > 0 && <KV k="You repay" v={due.parts === 1 ? mon(due.first) : `${due.parts} parts, ${mon(due.first)} – ${mon(due.last)}`} />}
            </Section>
          );
        })()}
        <Section title="Your money through the year"><MoneyChart plan={plan} /></Section>
        {/* Only what the chart does not show: water, crops outside the list, bare soil, sales after this year. */}
        {(plan.plan.consequences || []).filter((c) => ['water_not_confirmed', 'off_catalogue', 'bare_soil', 'harvest_after_year'].includes(c.kind)).map((c) => (
          <Notice key={c.kind + c.text} kind="warn" title={c.title}>{c.text}</Notice>
        ))}
        {plan.plan.basis && <Section title="What this plan is based on"><BasisList basis={plan.plan.basis} /></Section>}
        <p style={{ ...muted, margin: '14px 0 0' }}>Yields, prices and sales are estimates. Cash and vouchers depend on the funds available.</p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 14 }}>
          {checks.map(([key, text]) => <CheckRow key={key} on={ticks.has(key)} onClick={() => tick(key)}>{text}</CheckRow>)}
        </div>
        {error && <p style={{ color: C.coral }}>{error}</p>}
        <button type="button" disabled={!read || accept.isPending} aria-disabled={!read} onClick={go} style={{
          width: '100%', height: 44, border: 0, borderRadius: 12, fontFamily: 'inherit', fontSize: 14, fontWeight: 700, padding: '0 24px', marginTop: 14,
          color: read ? C.ink : C.muted, background: read ? C.accent : C.raised, cursor: read ? 'pointer' : 'not-allowed' }}>{forLand ? 'Accept the plan' : 'I accept'}</button>
      </Sheet>
    );
  }
  // CP12: the leader approves next (P4b mints after the approval).
  const ap = plan?.approval;
  if (ap?.decision === 'deny') {
    return (
      <Sheet map={map} landName={name} title="Your leader denied your plan">
        <p style={muted}>{[ap.reason, ap.note].filter(Boolean).join('. ')}</p>
        <Primary onClick={() => setStep('intro')}>Make a new plan</Primary>
      </Sheet>
    );
  }
  if (ap?.decision === 'approve') {
    // The union mints her crop agreements at the approval (executive decision 21 Oct): her app only waits for them.
    // 13 Nov: an approved plan always opens on the plan itself (CP13). While its crop agreements are still being made,
    // or when making them failed, one line above it says so — no separate "being made" or "N of M made" screen.
    const ss = plan.plan.seasons || [];
    const shown = Math.min(season, Math.max(0, ss.length - 1));
    // 13 Nov: the bar steps plan years only ("2026–27"; `season` = a season of the year shown, so the area page links
    // keep their year): back past the plan's first year into the record's years, forward into an extension's year.
    const planYears = [...new Set(ss.map((x) => planYear(x.start)))];
    const first = Math.min(firstRecordYear(record) ?? planYears[0], planYears[0]);
    const y0 = pastYear ?? planYear(ss[shown]?.start);
    const nowSeason = currentSeason(ss);
    const nowYear = planYear(ss[nowSeason]?.start);
    const toPlanYear = (y) => { setPastYear(null); setSeason(Math.max(0, ss.findIndex((x) => planYear(x.start) === y))); };
    const prev = () => {
      if (pastYear != null) setPastYear(Math.max(first, pastYear - 1));
      else if (planYears.includes(y0 - 1)) toPlanYear(y0 - 1);
      else if (y0 === planYears[0] && first < y0) setPastYear(y0 - 1);
    };
    const next = () => {
      if (pastYear != null) { if (pastYear + 1 < planYears[0]) setPastYear(pastYear + 1); else toPlanYear(planYears[0]); }
      else if (planYears.includes(y0 + 1)) toPlanYear(y0 + 1);
    };
    const toNow = () => { setPastYear(null); setSeason(nowSeason); };
    const bar = ss.length > 0 && (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
        {/* 13 Nov: only off the year she is in. */}
        {(pastYear != null || y0 !== nowYear) && (
          <button type="button" onClick={toNow} style={{ height: 32, padding: '0 14px', borderRadius: 16, border: 0, background: 'rgba(18,18,18,0.85)', color: C.accent,
            fontFamily: FONT, fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>Back to now</button>
        )}
        <div style={{ alignSelf: 'stretch' }}>
          <SlideBar label={`${yearLabel(null, y0)}${pastYear != null ? ' · from your record' : ''}`} prevLabel="Previous year" nextLabel="Next year" onPrev={prev} onNext={next} />
        </div>
      </div>
    );
    // 13 Nov: the year's seasons as chips (all on at first); at least one stays on. Not in a record year (no plan).
    const onIdx = [shown];   // 17 Nov: one season at a time
    const chips = <SeasonChips ss={ss} i={shown} on={gridSeason} onPick={(k) => { setSeason(k); setGridSeason((g) => (g === k ? null : k)); }} />;
    const slotsShown = pastYear == null ? new Set(onIdx.map((k) => ss[k].slot)) : undefined;
    // The crop bars (13 Nov, as the draft plan's overview): one lane per area, read-only.
    const zones = Object.keys(plan.plan.proposal || {}).sort((a, b) => Number(areaNo(a)) - Number(areaNo(b)));
    const made = mint.status === 'done' || mint.status === 'partial' || deferredOnly;
    return (
      <Sheet map={map} landName={name} bar={bar} tools={pastYear == null && chips}>
        {!made && mint.status !== 'failed' && (
          <p role="status" style={{ ...muted, margin: '0 0 12px' }}>Your crop agreements are being made{mint.total ? `: ${mint.done || 0} of ${mint.total}` : ''}.</p>
        )}
        {mint.status === 'failed' && (self || forLand) && (
          <div style={{ margin: '0 0 12px' }}>
            <p style={{ color: C.coral, margin: 0 }}>Not made: {mint.error || (mint.refused || [])[0]?.error || 'try again'}</p>
            <Primary onClick={() => mint.run(plan.id)}>Try again</Primary>
          </div>
        )}
        {/* 13 Nov: the bars' title follows the year on the bar; a past year shows only its bars (no tasks). */}
        {/* A row opens its area's page (13 Nov), as a tap on its area on the map. */}
        <ActivePlan chart={<PlanChart plan={plan} record={record} zones={zones} areaName={areaName} checked={new Set()} y0={y0} crops={catalogue.data?.crops} onArea={pastYear == null ? openShare : undefined} slots={slotsShown} />}
          chartTitle={pastYear != null ? `${yearLabel(null, pastYear)} · from your record` : y0 === planYear() ? "This year's plan" : `${yearLabel(null, y0)} plan`}
          past={pastYear != null} seasons={pastYear == null ? new Set(onIdx) : undefined}
          plan={plan} areaNo={areaNo} areaName={areaName} season={shown} shares={myShares.data} assist={!self && assisted()}
          filter={{ season: gridSeason, zones: areaPicks }}
          // 17 Nov: a tapped tile shows its areas on the map, in its season.
          onTile={(t) => {
            setFocus(t ? t.zones : null);
            if (!t) return;
            if (typeof t.season === 'number') setSeason(t.season);
            // 18 Nov: the card no longer drops half way on a tile tap (it moved the screen under her finger).
          }}
          canExtend={chainQ.data?.pending ? [] : chainQ.data?.can_extend || []} extending={extend.isPending} extendError={error}
          onExtend={async () => {
            setError(undefined);
            try {
              const r = await extend.mutateAsync(plan.id);
              if (r.nothing_to_add) { chainQ.refetch(); return; }
              setAfterMake('why'); setJobId(r.job_id); setStep('making');
            } catch (e) { setError(e.message); }
          }} />
        {/* 17 Dec: the crop health of the agreements growing now (moved here from G2). */}
        {pastYear == null && <CropHealth record={record} agreements={(plan.plan.shares || []).filter((sh) => {
          const t = Date.now();
          return sh.from_date && new Date(sh.from_date) <= t && (!sh.harvest || new Date(sh.harvest) >= t);
        }).map((sh) => ({ zones: sh.zones || [sh.zone], crop: sh.crop, sow: sh.from_date }))} />}
        {/* 8 Dec: within 14 days of being made, the approved plan can still be changed (leader, or the member in self mode). */}
        {(() => {
          const w = changeUntil.data;
          if (!(forLand || self) || !w?.open || chainQ.data?.pending || pastYear != null) return null;
          const until = w.until;
          return (
            <>
              <button type="button" onClick={() => { setArea(null); setEditApproved(true); }} style={{ ...secondaryBtn, width: '100%', flex: 'none', marginTop: 14, fontSize: 14, fontFamily: 'inherit' }}>Change the plan</button>
              <p style={{ ...muted, margin: '6px 0 0', textAlign: 'center' }}>{`${until ? `Until ${until.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}. ` : ''}Areas with a crop agreement already taken up stay as they are. A changed plan is approved again.`}</p>
            </>
          );
        })()}
      </Sheet>
    );
  }
  if (forLand) {
    // A member's plan accepted before the one-go rule (26 Oct): approve it and make the crop agreements here.
    return (
      <Sheet map={map} landName={name} title="Plan accepted">
        <p style={muted}>{forLand.label || 'The member'} accepted the plan. Approve it to make the crop agreements.</p>
        {error && <p style={{ color: C.coral }}>{error}</p>}
        <Primary disabled={!plan?.id} onClick={makeMine}>Approve and make the crop agreements</Primary>
      </Sheet>
    );
  }
  if (self) {
    // The leader's own plan accepted before the one-go rule (29 Oct): approve it and make the crop agreements here.
    return (
      <Sheet map={map} landName={name} title="Plan accepted">
        <p style={muted}>You accepted your plan. Approve it to make your crop agreements.</p>
        {error && <p style={{ color: C.coral }}>{error}</p>}
        <Primary disabled={!plan?.id} onClick={makeMine}>Approve and make the crop agreements</Primary>
        <button type="button" onClick={() => setStep('plan')} style={{ ...secondaryBtn, width: '100%', flex: 'none', marginTop: 10, fontSize: 14, fontFamily: 'inherit' }}>See the plan</button>
      </Sheet>
    );
  }
  return (
    // CP12 #waiting (board CropPlanPending-590i): the amber clock in a raised circle, then a secondary "See my plan".
    <Sheet map={map} landName={name}>
      <div aria-hidden="true" style={{ width: 72, height: 72, borderRadius: 9999, background: C.raised, display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '8px auto 14px' }}>
        <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="#D4A634" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10" /><path d="M12 6v6l4 2" /></svg>
      </div>
      <div role="status" style={{ display: 'flex', flexDirection: 'column', gap: 6, textAlign: 'center' }}>
        <span style={{ fontSize: 16, fontWeight: 700, lineHeight: 1.3 }}>Waiting for your union leader</span>
        <span style={muted}>Your leader checks your plan. You get a message when they are ready.</span>
      </div>
      <button type="button" onClick={() => setStep('plan')} style={{ ...secondaryBtn, width: '100%', flex: 'none', marginTop: 14, fontSize: 14, fontFamily: 'inherit' }}>See my plan</button>
    </Sheet>
  );
}
