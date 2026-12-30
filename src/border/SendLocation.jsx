// R5–R7 and R14 — she sends a point for each field (boards SendLocation-v3np, SendLocation-af51-95is,
// SendLocationOffline, RegDone-fji8), as steps of registration (src/register/Registration.jsx; notes reg-recover:
// R5–R7 → R8 → R9 → R13 → R10 → R14). Points wait on the phone (R7, per account) until registration ends; then they
// are sent with her union (R9) and the node draws the shapes for a leader to check (L2a–L4). R14 waits for the mint.
// The boards ask a field name per point (R6, R7), no farm name: the title's name is given by the leader at L4.
import { useEffect, useMemo, useState } from 'react';
import { C, FONT, R } from '../shell/tokens';
import { UNION_START } from '../shell/MapStage';
import { useUnionOffice } from '../union/office';
import { useShellLook } from '../shell/stageCtx';
import { useFieldMapLoaded } from '../register/FieldMap';
import RegFrame, { Bouncing, MapFrame, btnDisabled, btnPrimary, btnSecondary, cardTitle, fieldInput, sheetText } from '../register/RegFrame';
import ClearButton from '../shell/ClearButton';
import { usePlanClient } from '../plan/hooks';
import { useUnionMembers } from '../leader/unionMembers';
import { InfoFooter } from '../plan/ActivePlan';

const EMPTY = { points: [], farm: '', finish: false };
// Per account: on a shared phone (assisted mode) one member's points never go out under the next member's login.
const keyOf = (evm) => `nila.border.points.${(evm || 'none').toLowerCase()}`;
export const readPoints = (evm) => { try { return JSON.parse(localStorage.getItem(keyOf(evm))) || EMPTY; } catch { return EMPTY; } };
const write = (evm, v) => { try { localStorage.setItem(keyOf(evm), JSON.stringify(v)); } catch { /* the queue lives in memory only */ } };
export const clearPoints = (evm) => { try { localStorage.removeItem(keyOf(evm)); } catch { /* nothing kept */ } };

export function useOnline() {
  const [on, setOn] = useState(navigator.onLine);
  useEffect(() => {
    const up = () => setOn(true); const down = () => setOn(false);
    window.addEventListener('online', up); window.addEventListener('offline', down);
    return () => { window.removeEventListener('online', up); window.removeEventListener('offline', down); };
  }, []);
  return on;
}

export const primary = { width: '100%', height: 44, borderRadius: R.button, border: 0, background: C.accent, color: C.ink, fontWeight: 700, fontSize: 14, fontFamily: FONT };
export const secondary = { ...primary, background: C.raised, color: C.text };

/** A registration step on the board frame (src/register/RegFrame.jsx): the card holds the title and the step. */
export function Page({ title, onBack, info, logo, drop, children }) {
  return (
    <RegFrame onBack={onBack} info={info} logo={logo} drop={drop}>
      {title && <h1 style={cardTitle}>{title}</h1>}
      {children}
    </RegFrame>
  );
}

/** R14 (board RegDone-fji8): her points are with the union; the title is minted after a leader checked the borders.
 *  DESIGN GAP: the offline, failed and error lines have no board. */
export function Waiting({ job, sending, error, onRetry }) {
  return (
    <Page info="Please wait for your union to finish.">
      <div style={cardTitle}>Your union will mint your land title</div>
      <Bouncing />
      {sending && <p role="status" style={{ ...sheetText, margin: 0, textAlign: 'center' }}>Your points are sent when you are online.</p>}
      {job?.status === 'failed' && <p role="alert" style={{ margin: 0, color: C.coral, fontSize: 14 }}>{job.mint?.error || 'Your fields could not be drawn.'} Send your field location again.</p>}
      {error && <p role="alert" style={{ margin: 0, color: C.coral, fontSize: 14 }}>{error}</p>}
      {(error || job?.status === 'failed') && onRetry && <button type="button" style={btnSecondary} onClick={onRetry}>Try again</button>}
    </Page>
  );
}

const WifiOff = () => (
  <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#94A3B8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 20h.01" /><path d="M8.5 16.43a5 5 0 0 1 7 0" /><path d="M5 12.86a10 10 0 0 1 5.17-2.69" /><path d="M19 12.86a10 10 0 0 0-2-1.52" />
    <path d="M2 8.82a15 15 0 0 1 4.18-2.64" /><path d="M22 8.82a15 15 0 0 0-11.29-3.76" /><path d="m2 2 20 20" />
  </svg>
);

// 30 Dec (leaders' feedback): "Next to: neighbour" on Choose on the map. The middle of a member's land on this phone's
// members list (fields, outlines, places): the middle of all its corners' bounds.
const coordsOf = (g) => (!g ? [] : g.type === 'Point' ? [g.coordinates] : (g.coordinates || []).flat(g.type === 'MultiPolygon' ? 2 : 1));
export function landMiddle(m) {
  const pts = [...(m.fields || []).map((f) => f.geometry), ...(m.outlines || []), ...(m.places || []).map((p) => p.geometry)]
    .flatMap(coordsOf).filter((c) => Array.isArray(c) && Number.isFinite(c[0]) && Number.isFinite(c[1]));
  if (!pts.length) return null;
  const lng = pts.map((c) => c[0]); const lat = pts.map((c) => c[1]);
  return { lat: (Math.min(...lat) + Math.max(...lat)) / 2, lng: (Math.min(...lng) + Math.max(...lng)) / 2 };
}

/** The neighbour search (leaders only: the members list is on the leader's phone): her contact name or a land name. */
function NeighbourSearch({ onPick, onHits }) {
  const [focused, setFocused] = useState(false);
  const api = usePlanClient();
  const members = useUnionMembers(api);
  const [q, setQ] = useState('');
  const t = q.trim().toLowerCase();
  const found = t ? (members.data || []).map((m) => {
    const lands = [...new Set((m.fields || []).map((f) => f.land).filter(Boolean))];
    const hit = [m.name, m.label, ...lands].some((x) => x && String(x).toLowerCase().includes(t));
    const at = hit ? landMiddle(m) : null;
    const first = m.name || m.label;   // 30 Dec: a member without a name is her land's name: not twice
    return at ? { key: m.key, label: [first, ...lands.filter((l) => l !== first)].slice(0, 2).join(' · '), at } : null;
  }).filter(Boolean).slice(0, 6) : [];
  // 30 Dec: the card (lowered while the pin is the Save) rises by the matches' height to show them.
  // A tap in the field already lifts it (the matches' row keeps its room while the field is in use).
  useEffect(() => { onHits?.(`${focused}:${found.length}`); }, [focused, found.length]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!members.data?.length) return null;
  return (
    <>
      <div style={{ display: 'flex', gap: 8 }}>
        <input type="search" aria-label="Next to a neighbour" placeholder="Next to: neighbour's name or land" value={q}
          onChange={(e) => setQ(e.target.value)} onFocus={() => setFocused(true)} onBlur={() => { if (!q.trim()) setFocused(false); }}
          style={{ ...fieldInput, flex: 1 }} />
        {q && <ClearButton label="Clear the search" onClick={() => { setQ(''); setFocused(false); }} />}
      </div>
      {/* 30 Dec: the matches' row keeps its room from the start (the room under the field showed only once tapped). */}
      {(
        <div role="list" aria-label="Neighbours" style={{ display: 'flex', flexWrap: 'wrap', gap: 8, minHeight: 32, paddingBottom: found.length ? 12 : 0 /* 30 Dec: room under the chips */ }}>
          {found.map((f) => (
            <button key={f.key} type="button" role="listitem" onClick={() => { onPick({ ...f.at, at: Date.now() }); setQ(''); setFocused(false); }}
              style={{ height: 32, padding: '0 10px', borderRadius: 9999, border: 0, background: '#1F2733', color: '#F1F5F9',
                fontFamily: 'inherit', fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>{f.label}</button>
          ))}
        </div>
      )}
      {t && !found.length && <InfoFooter tone="warn" text="No neighbour found" onClose={() => setQ('')} />}
    </>
  );
}

/** R5 / R6 / R7 (boards SendLocation-v3np, SendLocation-af51-95is, SendLocationOffline; executive decisions 20 Oct).
 *  Before the first point: "Share my location" asks the phone; "Choose on the map" lets her move the map instead
 *  (today's off-site mode, the pin is her point). Then for every field: "Save this location" puts the point on the
 *  map (R6's marker: black inside, amber border); the buttons wait until she names it; the name shows on the map as a
 *  chip (A4: tap = selected, accent) and in the list under the name input. Once a name is typed, the primary turns
 *  "Next point" and stores it. "Take a second point": when she cannot stand in the middle of the field, a second point
 *  and the field's point becomes the middle of the two. The name input shows only for a new point (with × to drop it) or a selected one; a selected chip shows × to remove its point (14 Nov).
 *  "All my fields have a point" ends it (executive decisions 20 Oct). */
export function PointsStep({ evm, onDone, forName, onBack, startAt = null, shapes = null }) {
  // startAt / shapes (28 Oct): adding points to an open border job starts "Choose on the map" on a point the job
  // already has, and draws its accepted fields.
  // forName (26 Oct): the leader takes a keypad member's points on the leader's phone; the texts name the member.
  const online = useOnline();
  const [q, setQ] = useState(() => readPoints(evm));
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [loc, setLoc] = useState('ask');                 // ask | on | off (her location shared?)
  const [blocked, setBlocked] = useState(false);
  const [me, setMe] = useState(null);
  const [centre, setCentre] = useState(null);
  const [selected, setSelected] = useState(null);
  const [goTo, setGoTo] = useState(null);         // 30 Dec: the neighbour picked in the search
  const [hits, setHits] = useState(0);
  // 30 Dec: the leader's phone shows the union's properties with their names on this map (the members list it keeps).
  const planApi = usePlanClient();
  const members = useUnionMembers(forName ? planApi : null);
  const lands = useMemo(() => (members.data || []).flatMap((m) => {
    // Only the property outlines (30 Dec: no fields); a title without a record yet: its place.
    const geos = (m.outlines?.length ? m.outlines : (m.places || []).map((p) => p.geometry)).filter(Boolean);
    const at = geos.length ? landMiddle(m) : null;
    return geos.map((geometry, i) => ({ geometry, label: i === 0 ? m.label : null, at }));
  }), [members.data]);
  const save = (v) => { setQ(v); write(evm, v); };
  const pan = !!q.pan;
  const n = q.points.length;
  const unnamed = n > 0 && !q.points[n - 1].name;       // the last saved point still waits for its name

  const fix = (ok, fail) => navigator.geolocation?.getCurrentPosition(
    (p) => ok({ lat: p.coords.latitude, lng: p.coords.longitude, acc: Math.round(p.coords.accuracy), ts: Math.floor(p.timestamp / 1000) }),
    (e) => fail?.(e), { enableHighAccuracy: true, timeout: 30_000, maximumAge: 0 });
  const share = () => {
    if (pan) save({ ...q, pan: false });
    fix((m) => { setMe(m); setBlocked(false); setLoc('on'); }, (e) => { setBlocked(e.code === 1); setLoc('off'); });
  };
  // "Choose on the map" starts at the union's location in every build (executive decision 13 Nov; was the demo only).
  // 25 Nov: the union's own place (3 Dec: its nila.geo read from its account, useUnionOffice), else UNION_START; no
  // longer the middle of its members' land, which one stray border job (points taken at a desk) pulled far away.
  const office = useUnionOffice();
  const choose = () => {
    save({ ...q, pan: true });
    if (startAt) { setMe(startAt); return; }
    setMe(office ? { ...office, acc: 0 } : { ...UNION_START, acc: 0 });
  };
  useEffect(() => {
    let live = true;
    navigator.permissions?.query({ name: 'geolocation' }).then((r) => { if (live && r.state === 'granted') share(); }).catch(() => {});
    return () => { live = false; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // 2 Dec (as the old app's usePosition): with her location shared the phone's GPS runs (high accuracy) and her dot
  // follows her while she walks to a field; it stops when she saves the point and starts again at Next point (and while
  // she walks to the opposite edge).
  const [second, setSecond] = useState(false);
  const tracking = loc === 'on' && !pan && (!unnamed || second);
  useEffect(() => {
    if (!tracking || !navigator.geolocation?.watchPosition) return undefined;
    // [gps] in the console: start, each fix, errors and stop, to check the tracker in the field.
    const id = navigator.geolocation.watchPosition(
      (p) => {
        console.log('[gps] fix', { lat: p.coords.latitude.toFixed(6), lng: p.coords.longitude.toFixed(6), acc: Math.round(p.coords.accuracy) });
        setMe({ lat: p.coords.latitude, lng: p.coords.longitude, acc: Math.round(p.coords.accuracy), ts: Math.floor(p.timestamp / 1000) });
      },
      (e) => { console.log('[gps] error', e.code, e.message); if (e.code === 1) { setBlocked(true); setLoc('off'); } },
      { enableHighAccuracy: true, maximumAge: 0 });
    console.log('[gps] started', id, { points: n, second });
    return () => { navigator.geolocation.clearWatch(id); console.log('[gps] stopped', id); };
  }, [tracking]);

  const add = (pt) => { save({ ...q, points: [...q.points, pt] }); setName(''); };
  const saveHere = () => {
    setError(null);
    if (pan) { if (centre) add({ lat: centre.lat, lng: centre.lng, acc: 0, manual: true, ts: Math.floor(Date.now() / 1000) }); return; }
    setBusy(true);
    fix((m) => { setMe(m); add(m); setBusy(false); },
      (e) => { setBusy(false); setError(e.code === 1 ? 'Allow location for this app in your phone settings.' : 'Your location was not found. Try again outside.'); });
  };
  const storeName = () => {
    const v = name.trim();
    if (!v || !unnamed) return;
    const pts = q.points.slice(); pts[n - 1] = { ...pts[n - 1], name: v.slice(0, 40) };
    save({ ...q, points: pts }); setName('');
  };
  // A second point for the same field: the field's point is the middle of the two (she cannot stand in the middle).
  // Two steps (21 Oct): "Add a second point" starts it — she walks (or moves the map) to the opposite edge — then
  // "Save the second point" takes it there and the field's point moves to the middle of the two.
  const secondPoint = () => {
    setError(null); setSecond(false);
    const mid = (b) => {
      const pts = q.points.slice(); const a = pts[n - 1];
      const first = a.parts ? a.parts[0] : a;
      pts[n - 1] = { ...a, lat: (first.lat + b.lat) / 2, lng: (first.lng + b.lng) / 2, two: true, parts: [first, b], acc: Math.max(first.acc || 0, b.acc || 0) };
      save({ ...q, points: pts });
    };
    if (pan) { if (centre) mid({ lat: centre.lat, lng: centre.lng, acc: 0, manual: true }); return; }
    setBusy(true);
    fix((m) => { setMe(m); mid(m); setBusy(false); },
      (e) => { setBusy(false); setError(e.code === 1 ? 'Allow location for this app in your phone settings.' : 'Your location was not found. Try again outside.'); });
  };
  const remove = (i) => { save({ ...q, points: q.points.filter((_, k) => k !== i) }); setSelected(null); };
  // Done while the last point waits for its name (26 Oct): it keeps the typed name, else its number.
  const finish = () => {
    const pts = q.points.slice();
    if (unnamed) pts[n - 1] = { ...pts[n - 1], name: (name.trim() || String(n)).slice(0, 40) };
    save({ ...q, points: pts, finish: true }); setName(''); onDone();
  };

  // 30 Dec: on Choose on the map the step's line and the neighbour search sit in the strip a lowered card keeps.
  const searching = !!forName && pan && !unnamed && !second;
  const stepLine = n === 0 ? 'Walk with the member to their first field' : 'Walk to the center of the next field';
  const ready = pan ? !!centre : loc === 'on';           // she can save a point now
  // The info note explains the second point while a field waits for its name (executive decision 21 Oct; the text
  // is not on a board yet). Otherwise the R5 board's line.
  const last = n > 0 ? q.points[n - 1] : null;
  const info = unnamed && last?.two
    ? 'This field\'s point is now the middle of your two points. Give the field a name.'
    : unnamed
      ? 'Can\'t stand in the center? Take a second point at the opposite edge. Nila uses the middle of the two.'
      : undefined;
  const wait = unnamed || busy;
  // Choose on the map, on a phone (14 Nov): the card goes down while she moves the map, the pin carries the Save; it
  // comes up to name the field and goes down again after Next. Same for the opposite point.
  // With the map loaded the pin is the only Save (14 Nov): no Save button on the card; without the map (offline, the
  // field scene) the card keeps it.
  const { ok: mapOk } = useFieldMapLoaded();
  const onMap = pan && mapOk;
  const pinning = pan && (!unnamed || second);
  useShellLook({ noBar: true }, onMap && pinning);   // 11 Dec: no bottom bar while the pin is the Save
  const pinLabel = pinning && centre && !busy ? (second ? 'Tap to save the opposite point' : 'Tap to save') : null;
  // The leader's own points (14 Nov): the step is the header row's title, next to Back.
  const ownTitle = `${pan ? 'Move' : 'Walk'} to your ${n === 0 ? 'first' : 'next'} field`;
  return (
    <MapFrame header={forName ? `Fields of ${forName}` : ownTitle /* own points: the step in the header row (14 Nov) */} onBack={onBack} map={q.points} me={pan || (unnamed && !second) ? null : me /* R7 (26 Oct): while the field is named, only the saved point; 2 Dec: her dot while she walks to the opposite edge */} start={me} shapes={shapes} pan={pinning /* no pin while the field is named, only for its opposite point */} onCenter={setCentre} info={info}
      selected={selected} onSelect={setSelected} pinLabel={pinLabel} onPin={second ? secondPoint : saveHere} low={pinning} goTo={goTo} noBar={onMap && pinning}
      lands={forName ? lands : null}
      headTop={searching ? <><div style={cardTitle}>{stepLine}</div><NeighbourSearch onPick={setGoTo} onHits={setHits} /></> : null} lowKey={hits /* 30 Dec: Choose on the map only, in the strip the lowered card keeps */}>
      {forName
        ? (!searching && <div style={cardTitle}>{stepLine}</div>)
        : <div style={{ ...sheetText, textAlign: 'center' }}>Try to stand in the middle of your field.</div>}
      {!online && (
        <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start', ...sheetText }}>
          <div style={{ width: 20, height: 21, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}><WifiOff /></div>
          <span>You are offline. Your points stay on this phone and are sent when you are online.</span>
        </div>
      )}
      {!pan && loc === 'off' && n === 0 && (
        <div style={{ ...sheetText, textAlign: 'center' }}>{blocked
          ? 'Allow location for this app in your phone settings.'
          : 'Your location is off. Nila needs it to place a point in your field.'}</div>
      )}
      {/* The name input: only for a new point, or for the point she selected (map or list) — then it holds its name
          (edits go straight in); the selected chip carries the remove ×. */}
      {unnamed && (
        <div style={{ display: 'flex', gap: 8 }}>
          <input type="text" aria-label="Field name" placeholder="Field name" value={name} maxLength={40} autoFocus
            onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') storeName(); }} style={{ ...fieldInput, flex: 1 }} />
          {/* A point saved by accident (14 Nov): × drops it before it gets a name. */}
          <ClearButton label="Remove this point" disabled={busy} onClick={() => { remove(n - 1); setSecond(false); setName(''); }} />
        </div>
      )}
      {!unnamed && selected != null && q.points[selected] && (
        <input type="text" aria-label="Field name" placeholder="Field name" maxLength={40} value={q.points[selected].name || ''}
          onChange={(e) => { const pts = q.points.slice(); pts[selected] = { ...pts[selected], name: e.target.value.slice(0, 40) }; save({ ...q, points: pts }); }}
          style={fieldInput} />
      )}
      {q.points.some((p) => p.name) && (
        <div role="list" aria-label="Your fields" style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {q.points.map((p, i) => (p.name ? (
            <span key={i} role="listitem" style={{ display: 'inline-flex', alignItems: 'center', height: 32, borderRadius: 9999,
              background: selected === i ? '#D4CF5A' : '#1F2733', color: selected === i ? '#121212' : '#F1F5F9' }}>
              <button type="button" onClick={() => setSelected(selected === i ? null : i)}
                style={{ padding: '0 10px', height: 32, border: 0, background: 'transparent', color: 'inherit',
                  fontFamily: 'inherit', fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>{p.name}</button>
              {/* Tap a field = selected; its × removes the point (14 Nov). */}
              {selected === i && (
                <button type="button" aria-label={`Remove ${p.name}`} onClick={() => remove(i)}
                  style={{ width: 28, height: 32, marginLeft: -6, padding: 0, border: 0, background: 'transparent', color: 'inherit',
                    fontFamily: 'inherit', fontSize: 18, fontWeight: 700, lineHeight: 1, cursor: 'pointer' }}>×</button>
              )}
            </span>
          ) : null))}
        </div>
      )}
      {/* 30 Dec: Choose on the map, the leader's phone: move the map next to a neighbour's land. */}
      {error && <div role="alert" style={{ ...sheetText, color: C.coral, textAlign: 'center' }}>{error}</div>}
      {second && (
        <div role="status" style={{ ...sheetText, color: '#F1F5F9', textAlign: 'center' }}>{pan
          ? 'Move the map to the opposite edge of this field.'
          : 'Walk across to the opposite edge of this field.'}</div>
      )}
      {second
        ? (!onMap && <button type="button" style={busy || (pan && !centre) ? btnDisabled : btnPrimary} disabled={busy || (pan && !centre)} onClick={secondPoint}>Save the opposite point</button>)
        : unnamed && name.trim()
        ? <button type="button" style={btnPrimary} onClick={storeName}>Next point</button>
        : onMap
        ? (unnamed && <button type="button" style={btnDisabled} disabled>Next point</button>)
        : (ready
          ? <button type="button" style={wait ? btnDisabled : btnPrimary} disabled={wait} onClick={saveHere}>Save this location</button>
          : <button type="button" style={btnPrimary} onClick={share}>Share my location</button>)}
      {unnamed && !q.points[n - 1].two && (second
        ? <button type="button" style={btnSecondary} onClick={() => setSecond(false)}>Cancel</button>
        : <button type="button" style={busy ? btnDisabled : btnSecondary} disabled={busy} onClick={() => setSecond(true)}>Can't reach the center? Take the opposite point</button>)}
      {n === 0 && (pan
        ? <button type="button" style={btnSecondary} onClick={share}>Share my location</button>
        : <button type="button" style={btnSecondary} onClick={choose}>Choose on the map</button>)}
      {n > 0 && <button type="button" style={busy || second ? btnDisabled : btnSecondary} disabled={busy || second} onClick={finish}>{forName ? 'All fields have a point' : 'All my fields have a point'}</button>}
    </MapFrame>
  );
}
