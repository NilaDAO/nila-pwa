// Resources (22 Dec, executive decision: water, soil and trees): what the leader records on the ground for a member's land, opened
// from its summary on G2. Water sources (with a water test), soil tests per field (the soil type is the one picked with
// the field's border), trees. Kept by the node and written into her field record at its next save; entries are added,
// never edited (a new test is a new entry). Messages in the info bar.
import { useEffect, useState } from 'react';
import MapCard from '../shell/MapCard';
import { NoteBar } from '../loan/AssetParts';
import { C, FONT, R } from '../shell/tokens';
import { useAddGround, useGround } from '../plan/hooks';
import { Card, Row } from '../shell/SettingsParts';
import AreaMap from '../plan/AreaMap';
import { StyleSwitch } from './MapLegend';

export const SOIL_NAME = { 1: 'Red soil', 2: 'Black soil', 3: 'Sandy soil', 4: 'Clay / tank silt', 5: 'Gravelly soil' };
const WATER_TYPES = ['Borewell', 'Open well', 'Tank', 'Canal', 'Rain only'];
const TREE_KINDS = ['Coconut', 'Mango', 'Tamarind', 'Neem', 'Teak', 'Other'];
const day = (s) => new Date(s * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
const num = (v) => (v == null ? null : +Number(v).toFixed(2));

/** The summary lines (G2's section and this screen): water sources, soil per field, trees. */
export function groundLines(g, soils = {}) {
  const water = (g?.water || []).map((w) => [w.type, w.fields?.length ? `waters ${w.fields.join(', ')}` : null, w.depth_ft ? `${w.depth_ft} ft` : null].filter(Boolean).join(' · '));
  const lastTest = {};
  (g?.soil || []).forEach((t) => { lastTest[t.field] = t; });
  const soil = Object.keys({ ...soils, ...lastTest }).sort().map((f) => [f, SOIL_NAME[soils[f]], lastTest[f] && test(lastTest[f])].filter(Boolean).join(' · '));
  const count = {};
  (g?.trees || []).forEach((t) => { count[t.kind] = (count[t.kind] || 0) + t.count; });
  const trees = Object.entries(count).map(([k, n]) => `${k} ${n}`).join(' · ');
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

/** 22 Dec (executive decision): the add form one step at a time, its hint in the info bar at each step; the first step
 *  is the point (a tap on the map above, or the phone's location). */
const STEPS = {
  water: [
    ['point', 'Tap the map where the water source is, or use your location.'],
    ['type', 'Pick the kind of water source.'],
    ['fields', 'Pick the fields it waters.'],
    ['depth', 'The depth of the well in feet, if known.'],
    ['test', 'The water test from the meter; RSC only from a lab report. Skip if not tested.'],
  ],
  soil: [
    ['point', 'Tap the map where the sample was taken, or use your location.'],
    ['field', 'Pick the field of the sample.'],
    ['test', 'Soil mixed with 2 parts water, read after 30 minutes. ESP only from a lab report.'],
  ],
  trees: [
    ['point', 'Tap the map where the trees stand, or use your location.'],
    ['kind', 'Pick the kind of tree.'],
    ['count', 'How many trees of this kind.'],
    ['field', 'Pick the field they stand on.'],
  ],
};
const TITLE = { water: 'New water source', soil: 'New soil test', trees: 'New trees' };

/** The add form for one kind; onSaved(text) after the node took it; onNote(text) puts a step's hint in the info bar. */
function AddForm({ kind, fields, onCancel, onSaved, onError, onNote, add, point, setPoint }) {
  const [e, setE] = useState(fields.length === 1 ? (kind === 'water' ? { fields: [fields[0]] } : { field: fields[0] }) : {});
  const set = (k) => (v) => setE((x) => ({ ...x, [k]: v }));
  const steps = STEPS[kind];
  const [i, setI] = useState(0);
  const [what, hint] = steps[i];
  useEffect(() => { onNote(hint); }, [hint]); // eslint-disable-line react-hooks/exhaustive-deps
  const [locating, setLocating] = useState(false);
  const here = () => {
    if (!navigator.geolocation) { onError('This phone gives no location'); return; }
    setLocating(true);
    navigator.geolocation.getCurrentPosition((p) => { setLocating(false); setPoint({ lat: p.coords.latitude, lng: p.coords.longitude }); },
      () => { setLocating(false); onError('Location not found: tap the map instead'); }, { enableHighAccuracy: true, timeout: 20000 });
  };
  // What each step needs before Next; optional steps (depth, a water test) may go on empty.
  const ready = { point: !!point, type: !!e.type, fields: true, depth: true, kind: !!e.kind, count: Number(e.count) > 0, field: !!e.field,
    test: kind === 'soil' ? !!(e.ec || e.ph || e.esp) : true }[what];
  const last = i === steps.length - 1;
  const save = () => add.mutate({ kind, entry: point ? { ...e, lat: +point.lat.toFixed(6), lng: +point.lng.toFixed(6) } : e }, {
    onSuccess: () => onSaved(kind === 'water' ? 'Water source saved' : kind === 'soil' ? `Soil test saved for ${e.field}` : 'Trees saved'),
    onError: (x) => onError(x.message) });
  return (
    <Card title={`${TITLE[kind]} · ${i + 1} of ${steps.length}`}>
      {what === 'point' && (<>
        {point && <Row k="Point" v={`${point.lat.toFixed(5)}, ${point.lng.toFixed(5)}`} />}
        <button type="button" style={{ ...btn, opacity: locating ? 0.5 : 1 }} disabled={locating} onClick={here}>{locating ? 'Finding your location…' : 'Use my location'}</button>
      </>)}
      {what === 'type' && <Chips options={WATER_TYPES} value={e.type} onPick={set('type')} />}
      {what === 'fields' && <Chips many options={fields} value={e.fields || []} onPick={set('fields')} />}
      {what === 'depth' && <Num label="Depth (ft)" value={e.depth_ft} onChange={set('depth_ft')} />}
      {what === 'test' && kind === 'water' && (<>
        <Num label="EC (dS/m)" value={e.ec} onChange={set('ec')} />
        <Num label="pH" value={e.ph} onChange={set('ph')} />
        <Num label="RSC (from a lab)" value={e.rsc} onChange={set('rsc')} />
      </>)}
      {what === 'test' && kind === 'soil' && (<>
        <Num label="Soil EC (dS/m)" value={e.ec} onChange={set('ec')} />
        <Num label="Soil pH" value={e.ph} onChange={set('ph')} />
        <Num label="Sodium ESP % (from a lab)" value={e.esp} onChange={set('esp')} />
      </>)}
      {what === 'field' && <Chips options={fields} value={e.field} onPick={set('field')} />}
      {what === 'kind' && <Chips options={TREE_KINDS} value={e.kind} onPick={set('kind')} />}
      {what === 'count' && <Num label="Number" value={e.count} onChange={set('count')} />}
      <div style={{ display: 'flex', gap: 8 }}>
        <button type="button" style={btn} onClick={() => (i ? setI(i - 1) : onCancel())}>{i ? 'Back' : 'Cancel'}</button>
        {last
          ? <button type="button" style={{ ...btn, opacity: ready && !add.isPending ? 1 : 0.5 }} disabled={!ready || add.isPending} onClick={save}>Save</button>
          : <button type="button" style={{ ...btn, opacity: ready ? 1 : 0.5 }} disabled={!ready} onClick={() => setI(i + 1)}>Next</button>}
      </div>
    </Card>
  );
}

const chevron = { appearance: 'none', WebkitAppearance: 'none', backgroundRepeat: 'no-repeat', backgroundPosition: 'right 13px center', backgroundSize: '18px 18px',
  backgroundImage: `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='${C.text}' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'><path d='m6 9 6 6 6-6'/></svg>`)}")` };
const ADD = [['water', 'Water source'], ['soil', 'Soil test'], ['trees', 'Trees']];

/** The screen: landId (her title), fields (her field names), soils ({ field: 1–5 } from the title), the map.
 *  22 Dec (executive decision): an Add dropdown on top (Water source / Soil test / Trees); every entry its own card. */
export default function LandFacts({ landId, fields = [], soils = {}, record, labels, onBack }) {
  const g = useGround(landId);
  const add = useAddGround(landId);
  const [form, setForm] = useState(null);
  const [point, setPoint] = useState(null);
  const [note, setNote] = useState(null);
  const say = (text) => setNote({ text, n: Date.now() });
  const open = (k) => { setPoint(null); setForm(k); };
  const close = () => { setForm(null); setPoint(null); };
  // While a card is being added the card leaves the top half to the map, which takes the tap for its point.
  const half = Math.round(window.innerHeight * 0.5);
  // The soil map: her fields in their soil's colour, the Soil type legend top right (MapStage's LandKey).
  const map = <AreaMap record={record} labels={labels} landKey="soil" onPoint={form ? setPoint : undefined} point={form ? point : null}
    fitBottom={form ? window.innerHeight - half + 16 : undefined} />;
  const water = [...(g.data?.water || [])].reverse();
  const tests = [...(g.data?.soil || [])].reverse();
  const trees = [...(g.data?.trees || [])].reverse();
  const empty = !water.length && !tests.length && !trees.length;
  const v = (x, unit = '') => (x == null ? '—' : `${num(x)}${unit}`);
  return (
    <MapCard full={false} top={form ? half : undefined} map={map} toolsEnd={<StyleSwitch />} header={{ title: 'Resources', onBack: form ? close : onBack }} style={{ fontFamily: FONT, color: C.text, fontSize: 14, lineHeight: 1.5 }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingBottom: 24 }}>
        {!form && (
          <select aria-label="Add" value="" onChange={(e) => e.target.value && open(e.target.value)}
            style={{ height: 44, borderRadius: R.button, border: 0, backgroundColor: C.raised, color: C.text, fontFamily: FONT, fontSize: 14, fontWeight: 700, padding: '0 44px 0 12px', ...chevron }}>
            <option value="">Add</option>
            {ADD.map(([k, name]) => <option key={k} value={k} disabled={k !== 'water' && !fields.length}>{name}</option>)}
          </select>
        )}
        {form && <AddForm kind={form} fields={fields} add={add} point={point} setPoint={setPoint} onCancel={close} onError={say} onNote={say} onSaved={(t) => { close(); say(t); }} />}
        {water.map((w) => (
          <Card key={`w${w.id}`} title={w.type}>
            {w.fields?.length > 0 && <Row k="Waters" v={w.fields.join(', ')} />}
            {w.depth_ft != null && <Row k="Depth" v={`${w.depth_ft} ft`} />}
            {(w.ec != null || w.ph != null || w.rsc != null) && (<>
              <Row k="EC" v={v(w.ec, ' dS/m')} />
              <Row k="pH" v={v(w.ph)} />
              {w.rsc != null && <Row k="RSC" v={v(w.rsc)} />}
            </>)}
            <Row k="Added" v={day(w.at)} />
          </Card>
        ))}
        {tests.map((t) => (
          <Card key={`s${t.id}`} title={`Soil test · ${t.field}`}>
            <Row k="EC" v={v(t.ec, ' dS/m')} />
            <Row k="pH" v={v(t.ph)} />
            {t.esp != null && <Row k="Sodium (ESP)" v={v(t.esp, ' %')} />}
            <Row k="Tested" v={day(t.at)} />
          </Card>
        ))}
        {trees.map((t) => (
          <Card key={`t${t.id}`} title={`${t.kind} · ${t.count}`}>
            <Row k="Field" v={t.field || '—'} />
            <Row k="Added" v={day(t.at)} />
          </Card>
        ))}
        {empty && !form && <Card><span style={{ color: C.muted }}>Nothing added yet.</span></Card>}
      </div>
      {note && <NoteBar key={note.n}>{note.text}</NoteBar>}
      {g.isError && <NoteBar>{g.error?.message}</NoteBar>}
    </MapCard>
  );
}
