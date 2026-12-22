// Water, soil and trees (22 Dec, executive decision): what the leader records on the ground for a member's land, opened
// from its summary on G2. Water sources (with a water test), soil tests per field (the soil type is the one picked with
// the field's border), trees. Kept by the node and written into her field record at its next save; entries are added,
// never edited (a new test is a new entry). Messages in the info bar.
import { useState } from 'react';
import MapCard from '../shell/MapCard';
import { NoteBar } from '../loan/AssetParts';
import { C, FONT, R } from '../shell/tokens';
import { useAddGround, useGround } from '../plan/hooks';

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
const H = ({ children }) => <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>{children}</h2>;
const Line = ({ children }) => <div style={{ color: C.text }}>{children}</div>;
const Muted = ({ children }) => <div style={{ color: C.muted }}>{children}</div>;
const Section = ({ children }) => <section style={{ borderTop: `1px solid ${C.raised}`, paddingTop: 16, display: 'flex', flexDirection: 'column', gap: 8 }}>{children}</section>;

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

/** The add form for one kind; onSaved(text) after the node took it. */
function AddForm({ kind, fields, onCancel, onSaved, onError, add }) {
  const [e, setE] = useState(kind === 'soil' && fields.length === 1 ? { field: fields[0] } : {});
  const set = (k) => (v) => setE((x) => ({ ...x, [k]: v }));
  const ok = kind === 'water' ? !!e.type : kind === 'soil' ? !!e.field && (e.ec || e.ph || e.esp) : !!e.kind && Number(e.count) > 0 && !!e.field;
  const save = () => add.mutate({ kind, entry: e }, {
    onSuccess: () => onSaved(kind === 'water' ? 'Water source saved' : kind === 'soil' ? `Soil test saved for ${e.field}` : 'Trees saved'),
    onError: (x) => onError(x.message) });
  return (
    <Section>
      {kind === 'water' && (<>
        <H>Add water source</H>
        <span style={{ fontWeight: 700 }}>Type</span><Chips options={WATER_TYPES} value={e.type} onPick={set('type')} />
        {fields.length > 0 && (<><span style={{ fontWeight: 700 }}>Waters</span><Chips many options={fields} value={e.fields || []} onPick={set('fields')} /></>)}
        <Num label="Depth (ft)" value={e.depth_ft} onChange={set('depth_ft')} />
        <span style={{ fontWeight: 700 }}>Water test</span>
        <Num label="EC (dS/m)" value={e.ec} onChange={set('ec')} />
        <Num label="pH" value={e.ph} onChange={set('ph')} />
        <Num label="RSC (from a lab)" value={e.rsc} onChange={set('rsc')} />
      </>)}
      {kind === 'soil' && (<>
        <H>Add soil test</H>
        <span style={{ fontWeight: 700 }}>Field</span><Chips options={fields} value={e.field} onPick={set('field')} />
        <Num label="Soil EC (dS/m)" value={e.ec} onChange={set('ec')} hint="Soil mixed with 2 parts water, read after 30 minutes" />
        <Num label="Soil pH" value={e.ph} onChange={set('ph')} />
        <Num label="Sodium ESP % (from a lab)" value={e.esp} onChange={set('esp')} />
      </>)}
      {kind === 'trees' && (<>
        <H>Add trees</H>
        <span style={{ fontWeight: 700 }}>Kind</span><Chips options={TREE_KINDS} value={e.kind} onPick={set('kind')} />
        <Num label="Number" value={e.count} onChange={set('count')} />
        <span style={{ fontWeight: 700 }}>Field</span><Chips options={fields} value={e.field} onPick={set('field')} />
      </>)}
      <div style={{ display: 'flex', gap: 8 }}>
        <button type="button" style={btn} onClick={onCancel}>Cancel</button>
        <button type="button" style={{ ...btn, opacity: ok && !add.isPending ? 1 : 0.5 }} disabled={!ok || add.isPending} onClick={save}>Save</button>
      </div>
    </Section>
  );
}

/** The screen: landId (her title), fields (her field names), soils ({ field: 1–5 } from the title), the map. */
export default function LandFacts({ landId, fields = [], soils = {}, map, onBack }) {
  const g = useGround(landId);
  const add = useAddGround(landId);
  const [form, setForm] = useState(null);
  const [note, setNote] = useState(null);
  const lines = groundLines(g.data, soils);
  const say = (text) => setNote({ text, n: Date.now() });
  const tests = (g.data?.water || []).filter((w) => w.ec != null || w.ph != null || w.rsc != null);
  return (
    <MapCard full={false} map={map} header={{ title: 'Water, soil and trees', onBack }} style={{ fontFamily: FONT, color: C.text, fontSize: 14, lineHeight: 1.5 }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16, padding: '0 14px 24px' }}>
        {form ? <AddForm kind={form} fields={fields} add={add} onCancel={() => setForm(null)} onError={say} onSaved={(t) => { setForm(null); say(t); }} /> : (<>
          <Section>
            <H>Water</H>
            {lines.water.length ? lines.water.map((l, i) => <Line key={i}>{l}</Line>) : <Muted>—</Muted>}
            {tests.map((w) => <Muted key={w.id}>{w.type} {test(w)}</Muted>)}
            <button type="button" style={btn} onClick={() => setForm('water')}>Add water source</button>
          </Section>
          <Section>
            <H>Soil</H>
            {lines.soil.length ? lines.soil.map((l, i) => <Line key={i}>{l}</Line>) : <Muted>—</Muted>}
            <button type="button" style={btn} onClick={() => setForm('soil')} disabled={!fields.length}>Add soil test</button>
          </Section>
          <Section>
            <H>Trees</H>
            {lines.trees ? <Line>{lines.trees}</Line> : <Muted>—</Muted>}
            <button type="button" style={btn} onClick={() => setForm('trees')} disabled={!fields.length}>Add trees</button>
          </Section>
        </>)}
      </div>
      {note && <NoteBar key={note.n}>{note.text}</NoteBar>}
      {g.isError && <NoteBar>{g.error?.message}</NoteBar>}
    </MapCard>
  );
}
