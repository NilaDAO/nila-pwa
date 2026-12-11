// The one X (11 Dec, executive decision): white on its own square button beside the input (a split button), on every
// search and name field. The browser's own search × is hidden app-wide (index.css).
import { C } from './tokens';

export default function ClearButton({ label = 'Clear', onClick, disabled, style }) {
  return (
    <button type="button" aria-label={label} disabled={disabled} onClick={onClick}
      style={{ width: 44, height: 44, flexShrink: 0, borderRadius: 12, border: 0, background: C.raised, padding: 0,
        display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: disabled ? 'default' : 'pointer', ...style }}>
      <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={C.text} strokeWidth="2.4" strokeLinecap="round">
        <path d="M6 6l12 12M18 6 6 18" />
      </svg>
    </button>
  );
}
