// The registration frame (boards RegWallet-ss0b, RegPhone-a6bc, RegCode-nflo, SendLocation-*, SheetVerify-88ia,
// RegUnion-nj7b, RegAssist, RegNotify-52am, RegDone-fji8): the olive field ground, the 'nila' wordmark and the logo,
// one dark card at the bottom, and the info note under it. Markup and values copied from the boards.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { C, FONT } from '../shell/tokens';
import FieldScene from './FieldScene';
import FieldMap, { useFieldMapLoaded, usePinY } from './FieldMap';
import useSheetDrag from '../shell/useSheetDrag';
import { useShellLook, useStage } from '../shell/stageCtx';
import { STATUS, useStatusBar } from '../utils/metaTheme';
import { TAB_BAR_HEIGHT } from '../shell/tokens';
import { BackIcon } from '../shell/icons';

const LOGO = `${process.env.PUBLIC_URL || ''}/images/reg-logo.png`;

// Motion from the boards (Reg*, SendLocation*, SheetVerify-88ia): the card drops in (R1, R10), the info note slides
// up 120 ms later, the field sheet rises, confirms rise over a fading layer. Off with reduced motion.
const EASE = 'cubic-bezier(0.2,0.8,0.2,1)';
export const MOTION_CSS = `@keyframes card-drop{from{transform:translateY(-60px);opacity:0}to{transform:translateY(0);opacity:1}}
@keyframes card-swap{from{transform:translateY(100%)}to{transform:translateY(0)}}
@keyframes card-rise{from{transform:translateY(100vh)}to{transform:translateY(0)}}
@keyframes confirm-rise{from{transform:translateY(600px)}to{transform:translateY(0)}}
@keyframes scrim-in{from{opacity:0}to{opacity:1}}
@media (prefers-reduced-motion: reduce){.nila-motion{animation:none!important}}`;
export const anim = {
  drop: `card-drop 450ms ${EASE} both`, swap: `card-swap 450ms ${EASE} 120ms both`, rise: `card-rise 450ms ${EASE} both`,
  confirm: `confirm-rise 450ms ${EASE} both`, scrim: 'scrim-in 250ms ease both',
};

const InfoIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#F1F5F9" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="12" cy="12" r="10" /><path d="M12 16v-4" /><path d="M12 8h.01" />
  </svg>
);

export const cardTitle = { fontSize: 16, fontWeight: 700, lineHeight: 1.3, textAlign: 'center', padding: '8px 0', margin: 0 };
export const btnPrimary = { height: 44, borderRadius: 12, fontSize: 14, fontWeight: 700, fontFamily: 'inherit', padding: '0 24px',
  display: 'flex', alignItems: 'center', justifyContent: 'center', border: 0, color: '#121212', background: '#D4CF5A', width: '100%', cursor: 'pointer' };
export const btnSecondary = { ...btnPrimary, color: '#F1F5F9', background: '#1F2733' };
export const btnDisabled = { ...btnPrimary, color: '#94A3B8', background: '#1F2733', cursor: 'not-allowed' };
export const btnQuiet = { minHeight: 44, border: 0, background: 'transparent', padding: 0, fontFamily: 'inherit', fontSize: 14,
  lineHeight: 1.5, color: '#94A3B8', width: '100%', cursor: 'pointer' };

/** onBack: the round back button (R3, R4); info: the note under the card; logo=false for long cards (R5 list). */
export default function RegFrame({ onBack, backLabel = 'Back', info, logo = true, drop = false, zoom = false, children }) {
  useStatusBar(STATUS.reg);   // the top bar in the frame's olive (13 Nov)
  const [pull, setPull] = useState(null);
  const grab = useRef(null);
  return (
    <div style={{ minHeight: '100dvh', boxSizing: 'border-box', background: '#8a9a2e', display: 'flex', flexDirection: 'column',
      fontFamily: FONT, color: C.text, position: 'relative', overflow: 'hidden' }}>
      <style>{MOTION_CSS}</style>
      <FieldScene mode={zoom ? 'zoom' : 'close'} pull={pull} />
      {onBack && (
        <button type="button" onClick={onBack} aria-label={backLabel} style={{ position: 'absolute', left: 8, top: 52, zIndex: 5,
          width: 40, height: 40, borderRadius: 9999, background: '#1F2733', border: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#F1F5F9" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M19 12H5" /><path d="m12 19-7-7 7-7" /></svg>
        </button>
      )}
      <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center', paddingTop: 44, gap: 60 }}>
        <div style={{ fontSize: 19, fontWeight: 700, color: '#FFFFFF' }}>nila</div>
        {logo && (
          // A small game: drag the logo down and the field scene zooms out; let go and both spring back.
          <img src={LOGO} alt="Nila" draggable={false}
            onPointerDown={(e) => { grab.current = e.clientY; e.currentTarget.setPointerCapture?.(e.pointerId); setPull(0); }}
            onPointerMove={(e) => { if (grab.current != null) setPull(Math.min(1, Math.max(0, (e.clientY - grab.current) / 260))); }}
            onPointerUp={() => { grab.current = null; setPull(null); }} onPointerCancel={() => { grab.current = null; setPull(null); }}
            style={{ width: 120, height: 120, touchAction: 'none', cursor: 'grab', userSelect: 'none',
              transform: `translateY(${pull == null ? 0 : pull * 220}px)`, transition: pull == null ? 'transform 700ms cubic-bezier(.2,.8,.2,1)' : 'none' }} />
        )}
      </div>
      <div style={{ flexGrow: 1, minHeight: 24 }} />
      <div className="nila-motion" style={{ animation: drop ? anim.drop : undefined, position: 'relative', margin: '0 8px', background: '#121212', borderRadius: 24,
        boxShadow: 'rgba(0,0,0,0.15) 0 12px 10px 0, rgba(0,0,0,0.06) 0 5px 12px 2px', padding: '18px 22px',
        display: 'flex', flexDirection: 'column', gap: 14 }}>
        {children}
      </div>
      <div style={{ height: 28 }} />
      {info ? (
        <div className="nila-motion" style={{ animation: anim.swap, position: 'relative', margin: '16px 8px 0 8px', background: '#121212', padding: '14px 16px', display: 'flex',
          gap: 12, alignItems: 'flex-start', borderTopLeftRadius: 24, borderTopRightRadius: 24 }}>
          <div style={{ width: 32, height: 32, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}><InfoIcon /></div>
          <div style={{ fontSize: 14, color: '#F1F5F9', lineHeight: 1.5, paddingBottom: 16 }}>{info}</div>
        </div>
      ) : <div style={{ height: 16 }} />}
    </div>
  );
}

// ── R5–R8 (boards SendLocation-*, SheetVerify-88ia) ──
// The field scene, close, under a 45 % black layer; her saved points as gold dots (the last one with a halo), or the
// plastic sheet and its marker; one bottom sheet with a drag line, 72 px above the bottom (notes reg-recover).
const DOTS = [[150, 365], [260, 290], [110, 250], [290, 420], [200, 200], [70, 400]];

function FieldGround({ points = 0, sheet = false }) {
  return (
    <FieldScene dim>
      {sheet ? (
        <>
          <rect x="128" y="218" width="44" height="44" rx="2" fill="#F1F5F9" transform="rotate(-8 150 240)" />
          <circle cx="186" cy="214" r="9" fill="#D4A634" stroke="#121212" strokeWidth="3" />
        </>
      ) : DOTS.slice(0, points).map(([x, y], i) => (i === points - 1 ? (
        <g key={i}><circle cx={x} cy={y} r="22" fill="rgba(212,166,52,0.25)" /><circle cx={x} cy={y} r="9" fill="#D4A634" stroke="#121212" strokeWidth="3" /></g>
      ) : <circle key={i} cx={x} cy={y} r="9" fill="#121212" stroke="#D4A634" strokeWidth="3" />))}
    </FieldScene>
  );
}

export const sheetText = { fontSize: 14, color: '#94A3B8', lineHeight: 1.5 };
export const fieldInput = { display: 'block', width: '100%', height: 44, borderRadius: 12, background: '#1F2733', padding: '0 14px',
  fontSize: 16, color: '#F1F5F9', border: 0, boxSizing: 'border-box', fontFamily: 'inherit', outline: 'none', flexShrink: 0 };

/** R5–R7: the satellite map (FieldMap) once Google Maps is loaded; until then, offline or without a key, the scene. */
function MapOrScene({ map, points, me, pan, onCenter, start, selected, onSelect, shapes, pinLabel, onPin, goTo = null, lands = null }) {
  const { ok } = useFieldMapLoaded();
  const pinY = usePinY(ok && pan);
  // No map (offline, or a key the site is not allowed to use, 28 Oct): "Choose on the map" takes the start spot as the
  // point, so the fields can still be sent (else Save this location waits for a centre that never comes).
  const here = goTo || start || me;   // goTo (30 Dec): the neighbour picked in the search
  useEffect(() => {
    if (ok || !pan || !here || !onCenter) return undefined;
    // A tick later: the step's own handler (MapFrame) is connected after this effect runs.
    const t = setTimeout(() => onCenter({ lat: here.lat, lng: here.lng }), 0);
    return () => clearTimeout(t);
  }, [ok, pan, here?.lat, here?.lng]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!ok) return <FieldGround points={points} />;
  return (
    <>
      <FieldMap points={map} me={me} pan={pan} onCenter={onCenter} start={start} selected={selected} onSelect={onSelect} pinY={pinY} shapes={shapes} goTo={goTo} lands={lands} />
      {pan && <PanPin y={pinY} label={pinLabel} onTap={onPin} />}
    </>
  );
}

/** Choose on the map: the pin in the middle of the map above the card marks where the point goes (26 Oct). With a
 *  label (14 Nov) the pin itself is the Save: a crosshair whose centre is exactly the point, a soft pulse that says it
 *  can be tapped, and a small quiet line under it. On a phone the point is saved where she placed it, without pulling
 *  the card up first (the map moved under her finger and points landed beside their field). */
const PIN_CSS = `@keyframes nila-pin-pulse{0%{transform:scale(.6);opacity:.7}100%{transform:scale(1.25);opacity:0}}
@media (prefers-reduced-motion: reduce){.nila-pin-pulse{animation:none!important;opacity:0}}`;
function PanPin({ y, label, onTap }) {
  const top = y != null ? y : '50%';
  const S = 56;   // the tap target; the point is its exact centre
  const mark = (
    <svg width={S} height={S} viewBox="0 0 56 56" aria-hidden="true" style={{ display: 'block', overflow: 'visible' }}>
      <circle cx="28" cy="28" r="17" fill="rgba(18,18,18,0.18)" stroke="#D4CF5A" strokeWidth="2.5" />
      {/* crosshair ticks: inside the ring, clear of the centre */}
      <path d="M28 7v8M28 41v8M7 28h8M41 28h8" stroke="#121212" strokeWidth="4" strokeLinecap="round" />
      <path d="M28 7v8M28 41v8M7 28h8M41 28h8" stroke="#D4CF5A" strokeWidth="2" strokeLinecap="round" />
      <circle cx="28" cy="28" r="3.5" fill="#D4CF5A" stroke="#121212" strokeWidth="1.5" />
    </svg>
  );
  if (!label) {
    return (
      <div aria-hidden="true" style={{ position: 'absolute', left: '50%', top, transform: 'translate(-50%, -50%)', pointerEvents: 'none', zIndex: 2 }}>{mark}</div>
    );
  }
  return (
    <>
      <style>{PIN_CSS}</style>
      <button type="button" aria-label={label} onClick={onTap} style={{ position: 'absolute', left: '50%', top, transform: 'translate(-50%, -50%)', zIndex: 3,
        width: S, height: S, padding: 0, border: 0, background: 'transparent', cursor: 'pointer', WebkitTapHighlightColor: 'transparent' }}>
        <span className="nila-pin-pulse" aria-hidden="true" style={{ position: 'absolute', inset: 0, borderRadius: '50%', border: '2px solid #D4CF5A',
          animation: 'nila-pin-pulse 1.8s ease-out infinite', pointerEvents: 'none' }} />
        {mark}
      </button>
      <div aria-hidden="true" style={{ position: 'absolute', left: '50%', top, transform: `translate(-50%, ${S / 2 + 4}px)`, zIndex: 2, pointerEvents: 'none',
        padding: '2px 8px', borderRadius: 9999, background: 'rgba(18,18,18,0.55)', color: '#F1F5F9', fontSize: 12, fontWeight: 600,
        lineHeight: '18px', whiteSpace: 'nowrap' }}>{label}</div>
    </>
  );
}

/** R5–R8 are one screen (executive decision 20 Oct): the satellite map and the info footer are
 *  mounted once by MapStage; each step (R5, R6, R7, R8) only swaps its card. A step says what the map shows through
 *  MapFrame, which inside a MapStage renders just the card. Background: the Google satellite map (today's field
 *  registration settings), the field scene when Maps cannot load. Boards SendLocation-v3np (R5, artifact v1755). */
const MapCtx = createContext(null);
const INFO_R5 = 'Stand in the middle of your field. Send a point for each field where you have the right to cultivate.';

export function MapStage({ header = 'Mint your land title', children }) {
  const [view, setView] = useState({ map: [], me: null, start: null, pan: false, info: INFO_R5 });
  const centre = useRef(null);
  const onCenter = useCallback((c) => centre.current?.(c), []);
  const select = useRef(null);
  const onSelect = useCallback((i) => select.current?.(i), []);
  const pin = useRef(null);
  const onPin = useCallback(() => pin.current?.(), []);
  const [lowered, setLowered] = useState(false);         // the card dragged down: the info footer slides out
  const ctx = useMemo(() => ({ setView, centre, select, pin, setLowered, header }), [header]);
  // Inside the app's shell (a leader's own points, + Add a point): the card clears the tab bar itself.
  const inShell = !!useStage();
  useShellLook({ flush: true }, inShell);
  // 30 Dec: the step hid the tab bar (noBar: the pin is the Save): no room kept for it under the info footer.
  const bar = inShell && !view.noBar;
  return (
    <MapCtx.Provider value={ctx}>
      <div style={{ minHeight: '100dvh', boxSizing: 'border-box', background: '#4a6632', display: 'flex', flexDirection: 'column',
        fontFamily: FONT, color: C.text, position: 'relative', overflow: 'hidden' }}>
        <style>{MOTION_CSS}</style>
        <MapOrScene map={view.map} points={view.map.length} me={view.me} start={view.start} shapes={view.shapes} pan={view.pan} onCenter={onCenter}
          selected={view.selected} onSelect={onSelect} pinLabel={view.pinLabel} onPin={onPin} goTo={view.goTo} lands={view.lands} />
        <div aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 160, pointerEvents: 'none',
          background: 'linear-gradient(180deg, rgba(0,0,0,0.55) 0%, rgba(0,0,0,0) 100%)' }} />
        <div style={{ height: 92 }} />
        <div style={{ flexGrow: 1, minHeight: 24 }} />
        {children}
        <div style={{ height: 28 }} />
        {view.info && (
          <div style={{ transform: lowered ? `translateY(calc(110% + ${bar ? TAB_BAR_HEIGHT : 0}px))` : 'translateY(0)', /* in the shell: also past the tab bar (13 Nov) */
            transition: `transform 450ms ${EASE}`, marginBottom: bar ? -32 : 0 /* 11 Dec: reaches under the tab bar's rounded top */ }}>
          <div className="nila-motion" style={{ animation: anim.swap, position: 'relative', margin: '16px 8px 0 8px', background: '#121212',
            padding: '14px 16px 30px', display: 'flex', gap: 12, alignItems: 'flex-start', borderTopLeftRadius: 24, borderTopRightRadius: 24 }}>
            <div style={{ width: 32, height: 32, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}><InfoIcon /></div>
            <div style={{ fontSize: 14, color: '#F1F5F9', lineHeight: 1.5, alignSelf: 'center' }}>{view.info}</div>
          </div>
          </div>
        )}
        {bar && <div style={{ height: TAB_BAR_HEIGHT }} />}
      </div>
    </MapCtx.Provider>
  );
}

/** A step on the map screen: tells the stage what to show and renders its card (and an optional overlay). Outside a
 *  MapStage it brings its own stage. */
export function MapFrame({ header, onBack, map = [], me = null, start = null, shapes = null, info = INFO_R5, overlay, pan = false, onCenter, selected = null, onSelect,
  pinLabel = null, onPin, low, goTo = null, noBar = false, headTop = null, lowKey, lands = null, children }) {
  // pinLabel / onPin (14 Nov): a Save button on the pan pin; low: the step moves the card down (true) or up (false).
  const ctx = useContext(MapCtx);
  // lands (30 Dec): kept out of the key (large); a new list is a new array from the step's memo.
  const key = JSON.stringify([header, map, me, start, shapes, info, pan, selected, pinLabel, goTo, noBar]);
  useEffect(() => { if (ctx) ctx.setView({ header, map, me, start, shapes, info, pan, selected, pinLabel, goTo, noBar, lands }); }, [ctx, key, lands]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (ctx) { ctx.centre.current = onCenter; ctx.select.current = onSelect; ctx.pin.current = onPin; } }, [ctx, onCenter, onSelect, onPin]);
  const card = (
    <>
      {/* header null: no title in the row, only Back (the leader's own points, 13 Nov) */}
      <DragCard title={header === null ? null : (header || ctx?.header || 'Mint your land title')} onBack={onBack} low={low} lowKey={lowKey} top={headTop}>{children}</DragCard>
      {overlay}
    </>
  );
  if (ctx) return card;
  return <MapStage header={header}><StandaloneView view={{ header, map, me, start, shapes, info, pan, selected, pinLabel, goTo, noBar, lands }} onCenter={onCenter} onSelect={onSelect} onPin={onPin}>{card}</StandaloneView></MapStage>;
}

/** The map card with the standard drag line (map cards): drag down lowers the card — never off the screen, the top
 *  strip stays — and the info footer slides out (the reverse of its slide in); drag up or a tap on the line brings
 *  both back. Releasing snaps to the nearer end. */
function DragCard({ title, onBack, low, lowKey, top, children }) {
  // The stage is read here, inside its provider: a standalone MapFrame (in the shell) builds the card before its own
  // MapStage exists, so the info footer never heard the card go down (13 Nov).
  const ctx = useContext(MapCtx);
  // 30 Dec: a lowered card measures its rest again a moment later: the step hides the tab bar in the same turn
  // (noBar), and the first measure still stopped above the bar, leaving the card's next button half on screen.
  const [again, setAgain] = useState(0);
  useEffect(() => {
    if (!low) return undefined;
    const t = setTimeout(() => setAgain((x) => x + 1), 80);
    return () => clearTimeout(t);
  }, [low, lowKey]);
  const { ref, style, handle } = useSheetDrag((v) => ctx?.setLowered(v), undefined, false, low, `${lowKey}:${again}`);
  // The header is a row inside the card, as on every map card (28 Oct): Back, the title.
  const row = (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
    {onBack ? <button type="button" aria-label="Back" onClick={onBack} style={{ width: 40, height: 40, borderRadius: 9999, background: '#1F2733', border: 0,
      color: '#F1F5F9', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0 }}><BackIcon color="#F1F5F9" /></button> : <span style={{ width: 40 }} />}
    {title ? <h1 style={{ flexGrow: 1, margin: 0, textAlign: 'center', fontSize: 16, fontWeight: 700, lineHeight: 1.3 }}>{title}</h1>
      : <span style={{ flexGrow: 1 }} />}
    <span style={{ width: 40 }} />
    </div>
  );
  return (
    <div ref={ref} data-reg-card="" style={{ position: 'relative', zIndex: 4, ...style }}>
    <div className="nila-motion" style={{ animation: anim.drop, position: 'relative', margin: '0 8px', background: '#121212', borderRadius: 24,
      boxShadow: 'rgba(0,0,0,0.15) 0 12px 10px 0, rgba(0,0,0,0.06) 0 5px 12px 2px', padding: '10px 22px 18px',
      display: 'flex', flexDirection: 'column', gap: 14 }}>
      {handle}
      {/* top (30 Dec): under the header, in the strip a lowered card keeps on screen ([data-sheet-head]). */}
      {top ? <div data-sheet-head="" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>{row}{top}</div> : row}
      {children}
    </div>
    </div>
  );
}

function StandaloneView({ view, onCenter, onSelect, onPin, children }) {
  const ctx = useContext(MapCtx);
  const key = JSON.stringify({ ...view, lands: undefined });   // 30 Dec: the lands list by identity, not by text
  useEffect(() => { ctx.setView(view); }, [key, view.lands]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { ctx.centre.current = onCenter; ctx.select.current = onSelect; ctx.pin.current = onPin; }, [ctx, onCenter, onSelect, onPin]);
  return children;
}

export function FieldFrame({ points, sheet, map, pan, onCenter, children }) {
  useStatusBar(STATUS.reg);
  return (
    <div style={{ minHeight: '100dvh', boxSizing: 'border-box', background: '#8a9a2e', display: 'flex', flexDirection: 'column',
      fontFamily: FONT, color: C.text, position: 'relative', overflow: 'hidden' }}>
      <style>{MOTION_CSS}</style>
      {map ? <MapOrScene map={map} points={points} pan={pan} onCenter={onCenter} /> : <FieldGround points={points} sheet={sheet} />}
      <div className="nila-motion" style={{ animation: anim.rise, position: 'relative', marginTop: 'auto', marginBottom: 72, background: '#121212', borderRadius: 24,
        boxShadow: 'rgba(0,0,0,0.15) 0 12px 10px 0, rgba(0,0,0,0.06) 0 5px 12px 2px', padding: '18px 22px',
        display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div aria-hidden="true" style={{ width: 40, height: 4, borderRadius: 2, background: 'rgba(255,255,255,0.35)', alignSelf: 'center' }} />
        {children}
      </div>
    </div>
  );
}

// The bouncing logo (boards RegDone-fji8, RegCode-nflo sending): keyframes from the boards, off with reduced motion.
const KEYFRAMES = `@keyframes nila-bounce{0%,100%{transform:translateY(0)}50%{transform:translateY(-18px)}}
@keyframes nila-shadow{0%,100%{transform:scaleX(1);opacity:1}50%{transform:scaleX(0.6);opacity:0.5}}
@media (prefers-reduced-motion: reduce){.nila-bounce,.nila-shadow{animation:none!important}}`;

// The logo at play (19 Nov), for a wait inside a row (a field's shapes being drawn): a squash, a hop with a full
// turn in the air, a landing and a wobble, then a rest, about every 2.8 s. Small enough for a row; its label is what
// a screen reader says (the row's old text). Still with reduced motion.
const PLAY_CSS = `@keyframes nila-play{0%{transform:translateY(0) rotate(0) scale(1,1)}
10%{transform:translateY(0) rotate(0) scale(1.18,0.8)}
22%{transform:translateY(-9px) rotate(0) scale(0.92,1.1)}
38%{transform:translateY(-11px) rotate(360deg) scale(1,1)}
50%{transform:translateY(0) rotate(360deg) scale(1.15,0.84)}
58%{transform:translateY(0) rotate(360deg) scale(1,1)}
66%{transform:translateY(0) rotate(345deg) scale(1,1)}
74%{transform:translateY(0) rotate(375deg) scale(1,1)}
82%,100%{transform:translateY(0) rotate(360deg) scale(1,1)}}
@keyframes nila-play-shadow{0%,10%,58%,100%{transform:scaleX(1);opacity:.9}22%{transform:scaleX(.7);opacity:.5}38%{transform:scaleX(.55);opacity:.35}50%{transform:scaleX(1.15);opacity:1}}
@media (prefers-reduced-motion: reduce){.nila-play,.nila-play-shadow{animation:none!important}}`;

export function PlayingLogo({ size = 28, label = 'Loading' }) {
  return (
    <span role="status" aria-label={label} style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'center', gap: 2, flexShrink: 0 }}>
      <style>{PLAY_CSS}</style>
      <img className="nila-play" src={LOGO} alt="" style={{ width: size, height: size, transformOrigin: '50% 50%', animation: 'nila-play 2.8s ease-in-out infinite' }} />
      <span className="nila-play-shadow" style={{ width: Math.round(size * 0.6), height: 4, borderRadius: '50%', background: 'rgba(255,255,255,0.22)', animation: 'nila-play-shadow 2.8s ease-in-out infinite' }} />
    </span>
  );
}

export function Bouncing({ pad = 64, size = 48, top, bottom, label = 'Loading' }) {
  return (
    // Room above the logo for its 18 px bounce (it rose into the card's title before). top / bottom: exact padding
    // for a screen that sets its own (CP8).
    <div role="status" aria-label={label} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6,
      paddingTop: top ?? pad + 80, paddingBottom: bottom ?? pad + 24 }}>
      <style>{KEYFRAMES}</style>
      <img className="nila-bounce" src={LOGO} alt="" style={{ width: size, height: size, animation: 'nila-bounce 1s ease-in-out infinite' }} />
      <div className="nila-shadow" style={{ width: size === 56 ? 36 : 32, height: 6, borderRadius: '50%', background: 'rgba(255,255,255,0.18)', animation: 'nila-shadow 1s ease-in-out infinite' }} />
    </div>
  );
}
