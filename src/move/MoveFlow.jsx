// The start for a member still on Polygon (chain '137'). The self-move M1–M4 is gone (executive decision 1 Nov, as
// 24 Oct): the operator prepares the account and the member waits for the union. The old Polygon app and its
// "Repay my loan" are gone (1 Dec): every Polygon loan is closed. Full screen, no tabs, no skip.
import FieldScene from '../register/FieldScene';

const T = { ink: '#121212', text: '#f1f5f9', muted: '#94a3b8', ground: '#8a9a2e' };

function Frame({ children, note }) {
  return (
    <div className="min-h-screen flex flex-col pb-2" style={{ background: T.ground, fontFamily: "'Inter', system-ui, sans-serif", position: 'relative', overflow: 'hidden' }}>
      <FieldScene />
      <div className="relative text-center font-bold text-lg pt-10" style={{ color: '#fff' }}>nila</div>
      <div className="relative flex justify-center py-8"><img src="/bw.svg" alt="" width="120" height="118" style={{ filter: 'invert(1)' }} /></div>
      <div className="flex-1" />
      <div className="relative mx-2 rounded-3xl p-5" style={{ background: T.ink, color: T.text }}>{children}</div>
      {note && (
        <div className="relative mx-2 mt-4 mb-2 rounded-3xl p-5 text-sm flex gap-3" style={{ background: T.ink, color: T.muted }}>
          <span aria-hidden>ⓘ</span><span>{note}</span>
        </div>
      )}
    </div>
  );
}

export default function MoveFlow() {
  // No self-move (executive decision 1 Nov, as 24 Oct): the operator prepares the account and sets the chain to
  // Stellar; the member then logs in as usual. Until then this screen says so. DESIGN GAP: no board.
  return (
    <Frame note="Questions? Ask your union leader.">
      <div className="text-center font-bold text-lg mb-2">Nila has moved to a new network</div>
      <p className="text-center text-sm" style={{ color: T.muted }}>Your union is moving your wallet. Open the app again later.</p>
    </Frame>
  );
}
