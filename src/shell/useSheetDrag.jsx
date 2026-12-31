// The drag line on every map card (executive decision 21 Oct: all map screens behave as R5): drag down lowers the
// card — never off the screen, and never below the bottom tab bar where there is one; its top strip stays — drag up or a tap on the line brings it back; releasing snaps
// to the nearer end. `onLowered(bool)` lets a screen slide other parts (R5's info footer) with it.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';

const EASE = 'cubic-bezier(0.2,0.8,0.2,1)';
const KEEP = 72;   // px of the card that stay on screen when lowered
// 30 Dec: the card's offset as drawn now (mid-slide it is not yet the target offset), so a measure taken during the
// slide still finds the card's resting top.
const drawnOff = (el) => { try { return new DOMMatrixReadOnly(getComputedStyle(el).transform).m42 || 0; } catch { return 0; } };

// The bottom bar is the map's navigation while the card is down (24 Oct): a tab tapped with the card lowered opens
// the next screen lowered too, so only the map's filter and focus change.
let lastLow = false;
let tabLow = false;
export const keepLowOnTab = () => { tabLow = lastLow; };
// 11 Dec: where the last card was left ('up', 'mid' or 'low'), so a screen can open its card there again (Members back
// from G2); openNextLow: the next card opens all the way down.
let lastMid = false;
export const lastStop = () => (lastLow ? 'low' : lastMid ? 'mid' : 'up');
export const openNextLow = () => { tabLow = true; };

/** resetKey: when it changes the card comes back up (CP10: a picked area). startLow: the card opens lowered (A1 coming
 *  back to the state it was left in, map-central trial). want: true/false moves the card down/up from the screen. */
export default function useSheetDrag(onLowered, resetKey, startLow, want, wantKey) {
  const ref = useRef(null);
  const drag = useRef(null);
  const [off, setOff] = useState(0);
  const [moving, setMoving] = useState(false);
  const offRef = useRef(0);
  offRef.current = off;
  const maxOff = () => {
    const el = ref.current;
    if (!el) return 0;
    const top = el.getBoundingClientRect().top - drawnOff(el);      // the card's top when not lowered
    // With a bottom tab bar (the app's map screens) the card stops above it; without one (R5–R8), above the screen's
    // bottom edge (executive decision 21 Oct).
    const nav = document.querySelector('nav[aria-label="Main"]');
    const floor = nav ? nav.getBoundingClientRect().top : window.innerHeight;
    // A card with a header strip (map-central, [data-sheet-head]) keeps all of it above the bar, plus a small gap.
    const head = el.querySelector('[data-sheet-head]');
    const keep = head ? Math.ceil(head.getBoundingClientRect().bottom - el.getBoundingClientRect().top) + 8 : KEEP;
    return Math.max(0, Math.round(floor - keep - top));
  };
  // The tab bar goes compact while the card is down (map-central trial, 'nila-sheet-low').
  const tell = (v) => window.dispatchEvent(new CustomEvent('nila-sheet-low', { detail: v }));
  const loweredAt = useRef(0);
  // Half open (14 Nov): a third stop with the card's top at the middle of the screen, when the card is tall enough for
  // it to differ from both ends. At it the card counts as up (not lowered).
  const atMid = useRef(false);
  const midOff = () => {
    const el = ref.current;
    if (!el) return null;
    const top = el.getBoundingClientRect().top - drawnOff(el);
    const m = Math.round(window.innerHeight * 0.5 - top);
    return m > 60 && m < maxOff() - 60 ? m : null;
  };
  const setLow = (v) => {
    atMid.current = false;
    // Lowering starts from the top of the page, so the card's floor is measured where it will rest.
    if (v && window.scrollY > 0) window.scrollTo(0, 0);
    if (v) loweredAt.current = Date.now();
    lastLow = v; lastMid = false;
    setOff(v ? maxOff() : 0); onLowered?.(v); tell(v);
  };
  // 17 Dec: a tap on the line of a lowered card opens it half (when the card has that stop); a scroll then takes it all
  // the way up (below). A tap on a raised or half-open card lowers it.
  const toMid = () => {
    // From the top of the page, so the stop is measured where the card rests (a stop measured on a scrolled page put
    // the card under the tab bar once the page went back up, 17 Dec).
    loweredAt.current = Date.now();
    if (window.scrollY > 0) window.scrollTo(0, 0);
    const m = midOff();
    if (m == null) { setLow(false); return; }
    loweredAt.current = Date.now();   // the tap is not a scroll
    atMid.current = true; lastLow = false; lastMid = true;
    setOff(m); onLowered?.(false); tell(false);
  };
  const tap = () => { if (offRef.current > 24 && !atMid.current) toMid(); else setLow(true); };
  // 17 Dec: a raised card at the top of its page, pulled further down (a finger 80 px, a wheel or trackpad 120 px), goes
  // to the half-open stop; a card without that stop stays. Only on the card itself, not on the map.
  useEffect(() => {
    const atTop = (t) => {
      for (let el = t; el && el !== document.body; el = el.parentElement) if (el.scrollTop > 0) return false;
      return window.scrollY <= 0;
    };
    const ok = (t) => !drag.current && offRef.current === 0 && !!ref.current?.contains(t) && atTop(t) && midOff() != null;
    let y0 = null; let pulled = 0;
    const start = (e) => { y0 = e.touches.length === 1 && ok(e.target) ? e.touches[0].clientY : null; };
    const moveT = (e) => { if (y0 != null && e.touches[0].clientY - y0 > 80) { y0 = null; toMid(); } };
    const wheel = (e) => {
      if (e.deltaY >= 0 || !ok(e.target)) { pulled = 0; return; }
      pulled -= e.deltaY;
      if (pulled > 120) { pulled = 0; toMid(); }
    };
    window.addEventListener('touchstart', start, { passive: true });
    window.addEventListener('touchmove', moveT, { passive: true });
    window.addEventListener('wheel', wheel, { passive: true });
    return () => {
      window.removeEventListener('touchstart', start); window.removeEventListener('touchmove', moveT); window.removeEventListener('wheel', wheel);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // Any scroll while the card is down brings it back up with its content (map-central trial, 22 Oct): a lowered card
  // never rides up the screen with its body hidden.
  // 17 Dec: from down a scroll opens the card half; a half-open card goes all the way up only after 120 px more.
  useEffect(() => {
    const from = new WeakMap();
    const on = (e) => {
      // Never under the tab bar or off the screen: a moved card is held at its floor at every scroll.
      if (!drag.current && offRef.current > 0) { const max = maxOff(); if (offRef.current > max) setOff(max); }
      if (drag.current || offRef.current <= 0 || Date.now() - loweredAt.current < 500) return;
      if (atMid.current) {
        const el = e.target === document || e.target === window ? document.scrollingElement : e.target;
        if (!el || typeof el.scrollTop !== 'number') return;
        const key = `${loweredAt.current}`;
        const seen = from.get(el);
        if (!seen || seen.key !== key) { from.set(el, { key, top: el.scrollTop }); return; }
        if (Math.abs(el.scrollTop - seen.top) < 120) return;
        from.delete(el);
      } else if (midOff() != null) { toMid(); return; }   // 17 Dec: from down, a scroll stops at half open first
      atMid.current = false;
      // 18 Dec: the page scrolled with the card (half open); back to the page's top with the card held where it is on
      // screen, then it glides up. A card raised on a scrolled page put its header (sticky) into the card's body.
      const y = window.scrollY; const el = ref.current;
      if (y > 0 && el) {
        loweredAt.current = Date.now();   // the scroll to the top below is not a new scroll
        el.style.transition = 'none';
        el.style.transform = `translateY(${offRef.current - y}px)`;
        window.scrollTo(0, 0);
        void el.offsetHeight;   // the held place is drawn before the glide starts
        el.style.transition = `transform 300ms ${EASE}`;
        el.style.transform = 'translateY(0px)';
      }
      offRef.current = 0;
      setOff(0); onLowered?.(false); tell(false);
    };
    window.addEventListener('scroll', on, { capture: true, passive: true });
    return () => window.removeEventListener('scroll', on, { capture: true });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // 17 Nov: a screen can ask for the half-open stop ('nila-sheet-mid'; the approved plan's job grid, a tapped tile shows
  // its areas on the map above the card). From the top of the page, so the stop is measured where the card rests.
  useEffect(() => {
    const on = () => {
      if (drag.current) return;
      loweredAt.current = Date.now();   // the scroll to the top below must not bring the card back up
      if (window.scrollY > 0) window.scrollTo(0, 0);
      const m = midOff();
      if (m == null) return;
      atMid.current = true;
      lastLow = false; lastMid = true;
      setOff(m); onLowered?.(false); tell(false);
    };
    window.addEventListener('nila-sheet-mid', on);
    return () => window.removeEventListener('nila-sheet-mid', on);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // The bar's height changes (compact or not): a lowered card is glued to its new top once the bar has moved.
  useEffect(() => {
    let t;
    const on = () => { clearTimeout(t); t = setTimeout(() => { if (!drag.current && offRef.current > 0) setOff(atMid.current ? Math.min(offRef.current, maxOff()) : maxOff()); }, 220); };
    window.addEventListener('nila-tabbar', on);
    return () => { clearTimeout(t); window.removeEventListener('nila-tabbar', on); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // The card's height changes with its content (CP10: overview ↔ area card): a lowered card is clamped again, so its
  // top strip and drag line always stay above the tab bar (21 Oct).
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(() => {
      if (drag.current || offRef.current <= 0) return;
      const max = maxOff();
      if (offRef.current > max) setOff(max);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // A new resetKey brings the card back up; not on mount (a card opening lowered stays down).
  const firstKey = useRef(true);
  useEffect(() => { if (firstKey.current) { firstKey.current = false; return; } atMid.current = false; setOff(0); onLowered?.(false); }, [resetKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => tell(false), []); // eslint-disable-line react-hooks/exhaustive-deps
  // want (14 Nov): the screen moves the card itself — true lowers it, false brings it up, undefined leaves it to the
  // drag line (the field points: down while she moves the map to the pin's Save, up to name the field).
  // wantKey (17 Nov): a new key repeats the move, also when `want` is unchanged (the card was dragged meanwhile).
  useEffect(() => { if (want !== undefined) setLow(want); }, [want, wantKey]); // eslint-disable-line react-hooks/exhaustive-deps
  // Opening lowered (A1 coming back, or a tab tapped with the card down, 24 Oct): placed down before the first paint,
  // with no movement; the content still loads inside, hidden.
  const [startedLow] = useState(() => { const v = !!(startLow || tabLow); tabLow = false; return v; });
  const [instant, setInstant] = useState(startedLow);   // no transition while it is placed down
  useLayoutEffect(() => {
    if (!startedLow) { lastLow = false; lastMid = false; return; }
    lastLow = true;
    loweredAt.current = Date.now();   // the scroll reset of the tab change does not raise it
    setOff(maxOff()); onLowered?.(true); tell(true);
    requestAnimationFrame(() => requestAnimationFrame(() => setInstant(false)));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const down = (e) => { drag.current = { y: e.clientY, off, max: maxOff(), moved: false, low: off > 24 }; setMoving(true); e.currentTarget.setPointerCapture?.(e.pointerId); };
  const move = (e) => {
    const d = drag.current; if (!d) return;
    const dy = e.clientY - d.y;
    if (Math.abs(dy) > 4) d.moved = true;
    const v = Math.min(d.max, Math.max(0, d.off + dy));
    setOff(v);
    if ((v > 24) !== d.low) { d.low = v > 24; onLowered?.(d.low); }   // once per change, not at every move
  };
  const up = () => {
    const d = drag.current; drag.current = null; setMoving(false);
    if (!d) return;
    if (!d.moved) { tap(); return; }                            // a tap: down → half open, else down
    // 11 Dec (executive decision): dragged down a fifth of the screen or more, it goes all the way down.
    if (off - d.off >= window.innerHeight * 0.2) { setLow(true); return; }
    // Released: to the nearest stop — up, half open (when there is one) or down.
    const m = midOff();
    const stops = m == null ? [0, d.max] : [0, m, d.max];
    const to = stops.reduce((a, b) => (Math.abs(b - off) < Math.abs(a - off) ? b : a));
    if (to === m && m != null) { atMid.current = true; lastLow = false; lastMid = true; setOff(m); onLowered?.(false); tell(false); return; }
    setLow(to === d.max);
  };
  const style = { transform: `translateY(${off}px)`, transition: moving || instant ? 'none' : `transform 300ms ${EASE}` };
  const handle = (
    <div role="button" tabIndex={0} aria-label="Drag to move the card up or down"
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') tap(); }}
      style={{ alignSelf: 'center', display: 'flex', justifyContent: 'center', padding: '8px 60px', margin: '-4px auto -6px', cursor: 'grab', touchAction: 'none' }}>
      <div style={{ width: 40, height: 4, borderRadius: 2, background: 'rgba(255,255,255,0.35)' }} />
    </div>
  );
  // low: the card is (being) lowered; a sheet fades its body then, so only the top strip shows (map-central trial).
  // pinned (18 Dec): the card is all the way up and still, so its header may stick at the top while the page scrolls;
  // anywhere else the header is part of the card and moves with it as one piece.
  return { ref, style, handle, low: off > 24 && !moving && !atMid.current, pinned: off === 0 && !moving, startedLow };
}
