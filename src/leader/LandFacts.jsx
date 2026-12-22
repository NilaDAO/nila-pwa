// Resources (22 Dec, executive decision: water, soil and trees): what the leader records on the ground for a member's land, opened
// from its summary on G2. Water sources (with a water test), soil tests per field (the soil type is the one picked with
// the field's border), trees. Kept by the node and written into her field record at its next save; entries are added,
// never edited (a new test is a new entry). Messages in the info bar.
import { useCallback, useEffect, useMemo, useState } from 'react';
import MapCard from '../shell/MapCard';
import { NoteBar } from '../loan/AssetParts';
import { C, FONT, R } from '../shell/tokens';
import { useAddGround, useGround, useGroundNear, usePlanClient } from '../plan/hooks';
import CameraView from '../shell/CameraView';
import { Stepper } from '../loan/AssetParts';
import { Card, ConfirmCard, Row } from '../shell/SettingsParts';
import AreaMap from '../plan/AreaMap';
import { StyleSwitch } from './MapLegend';

export const SOIL_NAME = { 1: 'Red soil', 2: 'Black soil', 3: 'Sandy soil', 4: 'Clay / tank silt', 5: 'Gravelly soil' };
const WATER_TYPES = ['Borewell', 'Open well', 'Tank', 'Canal', 'Rain only'];
const TREE_KINDS = ['Coconut', 'Mango', 'Tamarind', 'Neem', 'Teak', 'Other'];
const day = (s) => new Date(s * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
const num = (v) => (v == null ? null : +Number(v).toFixed(2));

/** The summary lines (G2's section and this screen): water sources, soil per field, trees. */
export function groundLines(g, soils = {}) {
  // "15 ft open well" (22 Dec); a tank, canal or rain only by its name.
  const water = [...(g?.water || []).map((w) => (w.depth_ft ? `${w.depth_ft} ft ${String(w.type).toLowerCase()}` : w.type)),
    ...(g?.uses || []).map((w) => `${w.type || 'Water source'} on land ${w.of_land}`)];
  const lastTest = {};
  (g?.soil || []).forEach((t) => { lastTest[t.field] = t; });
  const soil = Object.keys({ ...soils, ...lastTest }).sort().map((f) => [f, SOIL_NAME[soils[f]], lastTest[f] && test(lastTest[f])].filter(Boolean).join(' · '));
  const count = {};
  (g?.trees || []).forEach((t) => { count[t.kind] = (count[t.kind] || 0) + t.count; });
  // G2 (22 Dec): the kinds only, each once: "Coconut, Neem".
  const trees = Object.keys(count).join(', ');
  return { water, soil, trees };
}
const test = (t) => [`test ${day(t.at)}:`, t.ec != null && `EC ${num(t.ec)}`, t.ph != null && `pH ${num(t.ph)}`, t.esp != null && `ESP ${num(t.esp)}%`, t.rsc != null && `RSC ${num(t.rsc)}`].filter(Boolean).join(' ');

const field = { height: 48, borderRadius: R.button, border: 0, background: C.raised, color: C.text, padding: '0 16px', boxSizing: 'border-box',
  fontFamily: FONT, fontSize: 16, width: '100%' };
const btn = { height: 44, borderRadius: R.button, border: 0, background: C.raised, color: C.text, fontFamily: FONT, fontSize: 14, fontWeight: 700, cursor: 'pointer', width: '100%' };
const chip = (on) => ({ height: 36, padding: '0 14px', borderRadius: R.round, border: 0, cursor: 'pointer', fontFamily: FONT, fontSize: 14, fontWeight: 700,
  background: on ? C.text : C.raised, color: on ? C.ink : C.text });

function Chips({ options, value, onPick, many }) {
  const on = (o) => (many ? (value || []).includes(o) : value === o);
  const pick = (o) => onPick(many ? (on(o) ? value.filter((x) => x !== o) : [...(value || []), o]) : o);
  return <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>{options.map((o) => <button key={o} type="button" style={chip(on(o))} onClick={() => pick(o)}>{o}</button>)}</div>;
}
function Num({ label, value, onChange, hint }) {
  return (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <span style={{ fontWeight: 700 }}>{label}</span>
      <input style={field} inputMode="decimal" value={value ?? ''} onChange={(e) => onChange(e.target.value.replace(/[^\d.]/g, ''))} aria-label={label} />
      {hint && <span style={{ color: C.muted, fontSize: 13 }}>{hint}</span>}
    </label>
  );
}

/** 22 Dec (executive decision): the add form one step at a time, its hint in the info bar at each step. First the point:
 *  a tap on the map (or the phone's location) for a new one; for water, a tap on another land's water source asks only
 *  to confirm she uses it. Readings come from a photo of the pen's screen or the lab's letter, read by the node (Haiku);
 *  the photo is kept there by its hash. Depth is typed. */
const STEPS = {
  water: [
    ['point', 'Tap the map where the water source is, or tap a water source she already uses.'],
    ['type', 'Pick the kind of water source.'],
    ['depth', 'The depth of the well in feet.'],
  ],
  // 22 Dec: a water source's test comes later, as its own entry (like a soil test).
  water_test: [
    ['point', 'Tap the water source to test.'],
    ['test', 'Take a photo of the pen\'s screen in the water, or of the lab\'s letter.'],
  ],
  soil: [
    ['point', 'Tap the map where the sample was taken.'],
    ['test', 'Take a photo of the pen\'s screen (soil mixed with 2 parts water, after 30 minutes), or of the lab\'s letter.'],
  ],
  trees: [
    ['point', 'Tap the map where the trees stand.'],
    ['kind', 'Pick the kind of tree.'],
    ['count', 'How many trees of this kind.'],
  ],
};
const HERE = { water: 'Add the water source here?', soil: 'Add the soil test here?', trees: 'Add the trees here?' };
const TITLE = { water: 'Add a water source', water_test: 'Add a water test', soil: 'Add a soil test', trees: 'Add trees' };
const READ_NAME = { ec: ['EC', ' dS/m'], ph: ['pH', ''], rsc: ['RSC', ''], esp: ['Sodium (ESP)', ' %'] };
const b64 = (blob) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = rej; r.readAsDataURL(blob); });

/** The photo step: a button per source (pen, lab letter); the camera opens from it, with Cancel. */
function PhotoReads({ kind, landId, e, setE, onError }) {
  const api = usePlanClient();
  const [cam, setCam] = useState(null);       // 'pen' | 'water_lab' | 'soil_lab'
  const [busy, setBusy] = useState(false);
  const shoot = async (blob) => {
    setBusy(true);
    try {
      const r = await api.groundPhoto(landId, cam, await b64(blob));
      if (!Object.keys(r.values || {}).length) onError('Nothing read on the photo: take it again, closer and straight');
      else setE((x) => ({ ...x, ...r.values, photos: [...(x.photos || []), r.photo] }));
      setCam(null);
    } catch (err) { onError(err.message); } finally { setBusy(false); }
  };
  if (cam) return (<>
    <CameraView mode="photo" title={cam === 'pen' ? 'Photo of the pen' : 'Photo of the lab letter'} busy={busy} onPhoto={shoot} />
    {busy && <span style={{ color: C.muted, textAlign: 'center' }}>Reading…</span>}
    <button type="button" style={btn} disabled={busy} onClick={() => setCam(null)}>Cancel</button>
  </>);
  const lab = kind === 'soil' ? 'soil_lab' : 'water_lab';
  return (<>
    {Object.keys(READ_NAME).filter((k) => e[k] != null).map((k) => <Row key={k} k={READ_NAME[k][0]} v={`${num(e[k])}${READ_NAME[k][1]}`} />)}
    <button type="button" style={btn} onClick={() => setCam('pen')}>Photo of the pen</button>
    <button type="button" style={btn} onClick={() => setCam(lab)}>Photo of the lab letter</button>
  </>);
}

/** The add form for one kind; onSaved(text) after the node took it; onNote(text) puts a step's hint in the info bar.
 *  uses: another land's water source tapped on the map, to confirm only. */
function AddForm({ kind, landId, fields, onSaved, onError, onNote, add, point, i, setI, onTitle, well, field }) {
  const [e, setE] = useState({});
  const set = (k) => (v) => setE((x) => ({ ...x, [k]: v }));
  // The confirmed type (or kind, or the soil test's field) becomes the screen's title (22 Dec).
  const named = (kind === 'water_test' && well?.type) || e.type || e.kind || (kind === 'soil' && field ? `Soil test ${field}` : null);
  useEffect(() => { onTitle(named); }, [named]); // eslint-disable-line react-hooks/exhaustive-deps
  // Depth only for a well (22 Dec): 50 ft a step for a borewell, 5 ft for an open well.
  const WELLS = ['Borewell', 'Open well'];
  const stepsFor = (type) => STEPS[kind].filter(([w]) => w !== 'depth' || !type || WELLS.includes(type));
  const steps = stepsFor(e.type);
  const depthStep = e.type === 'Borewell' ? 50 : 5;
  const [what, hint] = steps[i];
  // A chip (type, kind, field) asks the same confirm popover; Confirm takes it and goes on (on the last step: saves).
  const [pending, setPending] = useState(null);
  const CHIP_STEPS = { type: 'type', kind: 'kind', field: 'field' };
  useEffect(() => { onNote(hint); }, [hint]); // eslint-disable-line react-hooks/exhaustive-deps
  const ready = { point: !!point, type: !!e.type, depth: Number(e.depth_ft) > 0, kind: !!e.kind, count: Number(e.count) > 0, field: !!e.field,
    test: !!(e.ec != null || e.ph != null || e.esp != null || e.rsc != null) }[what];
  const last = i === steps.length - 1;
  // The field (22 Dec): the one the tapped point lies in, for trees and a soil test.
  const save = (e2) => add.mutate({ kind, entry: kind === 'water_test' ? { ...(e2 || e), well: well.id } : point ? { ...(e2 || e), ...(field && kind !== 'water' ? { field } : {}), lat: +point.lat.toFixed(6), lng: +point.lng.toFixed(6) } : (e2 || e) }, {
    onSuccess: () => onSaved(kind === 'water_test' ? 'Water test saved' : kind === 'water' ? 'Water source saved' : kind === 'soil' ? (field ? `Soil test saved for ${field}` : 'Soil test saved') : 'Trees saved'),
    onError: (x) => onError(x.message) });
  if (what === 'point') return null;   // the point is set and confirmed on the map
  return (
    <Card>
      {what === 'type' && <Chips options={WATER_TYPES} value={e.type} onPick={setPending} />}
      {what === 'depth' && <Stepper value={Number(e.depth_ft) || 0} set={set('depth_ft')} step={depthStep} unit="ft" label="Depth" />}
      {what === 'test' && <PhotoReads kind={kind} landId={landId} e={e} setE={setE} onError={onError} />}
      {what === 'field' && <Chips options={fields} value={e.field} onPick={setPending} />}
      {what === 'kind' && <Chips options={TREE_KINDS} value={e.kind} onPick={setPending} />}
      {pending && (
        <ConfirmCard title={what === 'field' ? `Field ${pending}?` : `${pending}?`} ok={add.isPending ? 'Saving…' : 'Confirm'} okDisabled={add.isPending}
          onCancel={() => setPending(null)} onOk={() => {
            const v = pending; setPending(null);
            // Last after this pick? A tank, canal or rain only has no depth step.
            const isLast = what === 'type' ? i === stepsFor(v).length - 1 : last;
            if (isLast) save({ ...e, [CHIP_STEPS[what]]: v }); else { set(CHIP_STEPS[what])(v); setI(i + 1); }
          }} />
      )}
      {what === 'count' && <Num label="Number" value={e.count} onChange={set('count')} />}
      {what !== 'point' && <div style={{ display: 'flex', gap: 8 }}>
        <button type="button" style={btn} onClick={() => setI(i - 1)}>Back</button>
        {CHIP_STEPS[what] ? null : last
          ? <button type="button" style={{ ...btn, opacity: ready && !add.isPending ? 1 : 0.5 }} disabled={!ready || add.isPending} onClick={() => save()}>Save</button>
          : <button type="button" style={{ ...btn, opacity: ready ? 1 : 0.5 }} disabled={!ready} onClick={() => setI(i + 1)}>Next</button>}
      </div>}
    </Card>
  );
}

const chevron = { appearance: 'none', WebkitAppearance: 'none', backgroundRepeat: 'no-repeat', backgroundPosition: 'right 13px center', backgroundSize: '18px 18px',
  backgroundImage: `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='${C.text}' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'><path d='m6 9 6 6 6-6'/></svg>`)}")` };
const ADD = [['water', 'Water source'], ['water_test', 'Water test'], ['soil', 'Soil test'], ['trees', 'Trees']];

/** Her saved water sources, trees and tests as map pins (Resources and G2's map, 22 Dec). */
export function groundPins(g) {
  const at = (x) => x.lat != null && x.lng != null;
  return [
    ...(g?.water || []).filter(at).map((w) => ({ key: `w${w.id}`, lat: w.lat, lng: w.lng, icon: 'water', title: w.type })),
    ...(g?.uses || []).filter(at).map((w) => ({ key: `u${w.id}`, lat: w.lat, lng: w.lng, icon: 'water', title: w.type })),
    ...(g?.trees || []).filter(at).map((t) => ({ key: `t${t.id}`, lat: t.lat, lng: t.lng, icon: 'tree', title: `${t.kind} ${t.count}` })),
    ...(g?.soil || []).filter(at).map((t) => ({ key: `s${t.id}`, lat: t.lat, lng: t.lng, icon: 'soil', title: `Soil test ${t.field}` })),
  ];
}
/** The name of her field the point lies in (labels give the names), or null. */
function fieldAt(record, labels, p) {
  if (!p) return null;
  const inside = (ring) => {
    let hit = false;
    for (let a = 0, b = ring.length - 1; a < ring.length; b = a++) {
      const [xa, ya] = ring[a]; const [xb, yb] = ring[b];
      if ((ya > p.lat) !== (yb > p.lat) && p.lng < ((xb - xa) * (p.lat - ya)) / (yb - ya) + xa) hit = !hit;
    }
    return hit;
  };
  const z = (record?.zones || []).find((x) => {
    const g = x.geometry;
    const polys = g?.type === 'Polygon' ? [g.coordinates] : g?.type === 'MultiPolygon' ? g.coordinates : [];
    return polys.some((rings) => rings.length && inside(rings[0]) && !rings.slice(1).some(inside));
  });
  return z ? labels?.[z.zone_id]?.text || null : null;
}
const BLUE = '#4FA3E0'; const GREEN = '#7FB069'; const BROWN = '#C08A5B';
/** The middle of her first field ([lng, lat] rings), where the nearby water sources are looked up from. */
function middle(record) {
  const g = record?.zones?.[0]?.geometry;
  const ring = g?.type === 'Polygon' ? g.coordinates[0] : g?.type === 'MultiPolygon' ? g.coordinates[0][0] : null;
  if (!ring?.length) return null;
  return { lat: ring.reduce((a, p) => a + p[1], 0) / ring.length, lng: ring.reduce((a, p) => a + p[0], 0) / ring.length };
}

/** The screen: landId (her title), fields (her field names), record + labels (her fields on the soil map).
 *  22 Dec (executive decision): an Add dropdown on top (Water source / Soil test / Trees); every entry its own card and
 *  a dot on the map (blue water, green trees, brown a test). */
export default function LandFacts({ landId, fields = [], record, labels, onBack }) {
  const g = useGround(landId);
  const add = useAddGround(landId);
  const [form, setForm] = useState(null);
  const [point, setPoint] = useState(null);
  const [uses, setUses] = useState(null);
  const [step, setStep] = useState(0);
  const [asking, setAsking] = useState(false);   // the tap's popover is open
  const [named, setNamed] = useState(null);
  const [testOf, setTestOf] = useState(null);     // the water source a water test is for ({ id, type })
  const [note, setNote] = useState(null);
  const say = useCallback((text) => setNote({ text, n: Date.now() }), []);
  const open = (k) => { setPoint(null); setUses(null); setTestOf(null); setStep(0); setNamed(null); setForm(k); };
  const close = () => { setForm(null); setPoint(null); setUses(null); setTestOf(null); setAsking(false); };
  const near = useGroundNear(landId, form === 'water' ? middle(record) : null);
  const water = [...(g.data?.water || [])].reverse();
  const used = [...(g.data?.uses || [])].reverse();
  const lastTest = {};   // the latest water test per water source
  (g.data?.water_test || []).forEach((t) => { lastTest[t.well] = t; });
  const testRows = (t) => t && (<>
    {Object.keys(READ_NAME).filter((k) => t[k] != null).map((k) => <Row key={k} k={READ_NAME[k][0]} v={v(t[k], READ_NAME[k][1])} />)}
    <Row k="Tested" v={day(t.at)} />
  </>);
  const tests = [...(g.data?.soil || [])].reverse();
  const trees = [...(g.data?.trees || [])].reverse();
  const pinData = useMemo(() => {
    const at = (x) => x.lat != null && x.lng != null;
    const own = [
      ...(g.data?.water || []).filter(at).map((w) => ({ key: `w${w.id}`, lat: w.lat, lng: w.lng, colour: BLUE, icon: 'water', title: w.type })),
      ...(g.data?.uses || []).filter(at).map((w) => ({ key: `u${w.id}`, lat: w.lat, lng: w.lng, colour: BLUE, icon: 'water', title: w.type })),
      ...(g.data?.trees || []).filter(at).map((t) => ({ key: `t${t.id}`, lat: t.lat, lng: t.lng, colour: GREEN, icon: 'tree', title: `${t.kind} ${t.count}` })),
      ...(g.data?.soil || []).filter(at).map((t) => ({ key: `s${t.id}`, lat: t.lat, lng: t.lng, colour: BROWN, icon: 'soil', title: `Soil test ${t.field}` })),
    ];
    const usedIds = new Set((g.data?.uses || []).map((u) => u.well));
    const other = form === 'water' ? (near.data || []).filter((w) => !usedIds.has(w.id)).map((w) => ({ key: `n${w.id}`, lat: w.lat, lng: w.lng, colour: BLUE, icon: 'water', title: w.type })) : [];
    return [...own, ...other];
  }, [g.data, near.data, form]);
  const onPin = useCallback((key) => {
    if (key[0] === 'n') { const w = (near.data || []).find((x) => `n${x.id}` === key); if (w) { setUses(w); setPoint({ lat: w.lat, lng: w.lng }); setAsking(true); } return; }
    // A water test: a tap on one of her water sources (her own, or one she uses) asks to test it.
    if (form === 'water_test' && step === 0 && (key[0] === 'w' || key[0] === 'u')) {
      const src = key[0] === 'w' ? (g.data?.water || []).find((x) => `w${x.id}` === key) : (g.data?.uses || []).find((x) => `u${x.id}` === key);
      if (src) { setTestOf({ id: key[0] === 'w' ? src.id : src.well, type: src.type || 'Water source' }); setAsking(true); }
      return;
    }
    const p = pinData.find((x) => x.key === key);
    if (p) say(p.title);
  }, [near.data, pinData, say, form, step, g.data]);
  const tapMap = useCallback((p) => { setUses(null); setPoint(p); setAsking(true); }, []);
  const cancelPoint = () => { setAsking(false); setPoint(null); setUses(null); setTestOf(null); };
  // Confirm on the map (22 Dec): another land's water source is saved as used; a new point goes on to the next step.
  const confirm = useCallback(() => {
    if (testOf) { setAsking(false); setStep(1); return; }
    if (uses) add.mutate({ kind: 'uses', entry: { well: uses.id } }, { onSuccess: () => { setAsking(false); close(); say('Water source confirmed'); }, onError: (x) => say(x.message) });
    else { setAsking(false); setStep(1); }
  }, [uses, testOf, add, say]); // eslint-disable-line react-hooks/exhaustive-deps
  const empty = !water.length && !used.length && !tests.length && !trees.length;
  const v = (x, unit = '') => (x == null ? '—' : `${num(x)}${unit}`);
  // While a card is being added the card leaves the top half to the map, which takes the tap for its point.
  const half = Math.round(window.innerHeight * 0.5);
  // The soil map: her fields in their soil's colour, the Soil type legend top right (MapStage's LandKey).
  const map = <AreaMap record={record} labels={labels} landKey="soil" onPoint={form && form !== 'water_test' && step === 0 ? tapMap : undefined} point={form ? point : null}
    pointIcon={form === 'trees' ? 'tree' : form === 'soil' ? 'soil' : form === 'water' ? 'water' : null}
    pins={pinData} onPin={onPin} fitBottom={form ? window.innerHeight - half + 16 : undefined} />;
  return (
    <MapCard full={false} top={form ? half : undefined} map={map} toolsEnd={<StyleSwitch />} header={{ title: form ? named || TITLE[form] : 'Resources', onBack: form ? close : onBack }} style={{ fontFamily: FONT, color: C.text, fontSize: 14, lineHeight: 1.5 }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingBottom: 24 }}>
        {/* 22 Dec: a + on the right (the phone's own pick list), not a full-width Add. */}
        {!form && (
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            {/* The Segmented control's look (Cash's Funds ↓ / ↑): ink track, 1 px raised line, a 40 × 40 icon item; the
                phone's own pick list lies over it. */}
            <div style={{ position: 'relative', padding: 2, borderRadius: 12, background: C.ink, boxShadow: `inset 0 0 0 1px ${C.raised}` }}>
              <div style={{ width: 40, height: 40, borderRadius: 10, display: 'flex', alignItems: 'center', justifyContent: 'center', color: C.text }}>
                <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 5v14M5 12h14" /></svg>
              </div>
              <select aria-label="Add" value="" onChange={(e) => e.target.value && open(e.target.value)}
                style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: 0, cursor: 'pointer', fontSize: 16 }}>
                <option value="" disabled hidden>Add</option>
                {ADD.map(([k, name]) => <option key={k} value={k} disabled={k === 'water_test' && !water.length && !used.length}>{name}</option>)}
              </select>
            </div>
          </div>
        )}
        {form && <AddForm kind={form} landId={landId} fields={fields} add={add} point={point} i={step} setI={setStep} onTitle={setNamed} well={testOf} field={fieldAt(record, labels, point)}
          onError={say} onNote={say} onSaved={(t) => { close(); say(t); }} />}
        {water.map((w) => (
          <Card key={`w${w.id}`} title={w.type}>
            {w.depth_ft != null && <Row k="Depth" v={`${w.depth_ft} ft`} />}
            {testRows(lastTest[w.id] || (w.ec != null || w.ph != null ? w : null))}
          </Card>
        ))}
        {used.map((w) => (
          <Card key={`u${w.id}`} title={`${w.type || 'Water source'} on land ${w.of_land}`}>
            {testRows(lastTest[w.well])}
          </Card>
        ))}
        {tests.map((t) => (
          <Card key={`s${t.id}`} title={t.field ? `Soil test ${t.field}` : 'Soil test'}>
            {Object.keys(READ_NAME).filter((k) => t[k] != null).map((k) => <Row key={k} k={READ_NAME[k][0]} v={v(t[k], READ_NAME[k][1])} />)}
            <Row k="Tested" v={day(t.at)} />
          </Card>
        ))}
        {trees.map((t) => (
          <Card key={`t${t.id}`} title={t.kind}>
            <Row k="Number" v={String(t.count)} />
            {t.field && <Row k="Field" v={t.field} />}
          </Card>
        ))}
      </div>
      {/* The tap's popover (22 Dec): Cancel to tap again, Confirm to go on (or to record the use). */}
      {form && asking && (point || testOf) && (
        <ConfirmCard title={testOf ? `Test this ${testOf.type.toLowerCase()}?` : uses ? `Does the member use this ${(uses.type || 'water source').toLowerCase()} on land ${uses.land_id}?` : HERE[form]}
          ok={add.isPending ? 'Saving…' : 'Confirm'} okDisabled={add.isPending} onCancel={cancelPoint} onOk={confirm} />
      )}
      {note ? <NoteBar key={note.n}>{note.text}</NoteBar> : empty && !form && g.data && <NoteBar>Tap + to add a new resource.</NoteBar>}
      {g.isError && <NoteBar>{g.error?.message}</NoteBar>}
    </MapCard>
  );
}
