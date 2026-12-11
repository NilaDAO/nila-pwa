// The phone's keyboard (11 Dec): a focused field is brought into view once the keyboard is up. The browser does it
// itself only at times (a card on the map stage scrolls inside its own box, not the page), so the app does it: on focus,
// and again each time the visible area shrinks (the keyboard opening) while a field has the focus.
const typing = (el) => el && (el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && !['button', 'checkbox', 'radio', 'range', 'submit'].includes(el.type)));

export default function keepFocusInView() {
  const vv = window.visualViewport;
  const show = () => {
    const el = document.activeElement;
    if (!typing(el)) return;
    const r = el.getBoundingClientRect();
    const bottom = vv ? vv.offsetTop + vv.height : window.innerHeight;
    // Out of sight under the keyboard (or above the top): centred in what is left of the screen.
    if (r.bottom > bottom - 12 || r.top < (vv ? vv.offsetTop : 0)) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  };
  let t;
  const later = () => { clearTimeout(t); t = setTimeout(show, 250); };   // after the keyboard's own slide
  document.addEventListener('focusin', later);
  vv?.addEventListener('resize', later);
  return () => { clearTimeout(t); document.removeEventListener('focusin', later); vv?.removeEventListener('resize', later); };
}
