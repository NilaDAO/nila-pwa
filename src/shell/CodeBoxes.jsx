// The design book's code input (Comp11, type code; 11 Dec for every code the app asks): six 44 × 44 raised boxes, the
// next one outlined, a real numeric field invisible on top (so the phone offers the SMS code).
import { C } from './tokens';

const box = { width: 44, height: 44, borderRadius: 12, background: C.raised, color: C.text, display: 'flex', alignItems: 'center',
  justifyContent: 'center', fontSize: 16, fontWeight: 700 };

export default function CodeBoxes({ value, onChange, id, label = 'Code', autoFocus }) {
  return (
    <div style={{ position: 'relative' }}>
      <div aria-hidden="true" style={{ display: 'flex', justifyContent: 'center', gap: 8 }}>
        {[0, 1, 2, 3, 4, 5].map((i) => <span key={i} style={{ ...box, outline: i === value.length ? `2px solid ${C.accent}` : 'none' }}>{value[i] || ''}</span>)}
      </div>
      <input id={id} aria-label={id ? undefined : label} inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={value} autoFocus={autoFocus}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 6))}
        style={{ position: 'absolute', inset: 0, opacity: 0, width: '100%', height: '100%', border: 0 }} />
    </div>
  );
}
