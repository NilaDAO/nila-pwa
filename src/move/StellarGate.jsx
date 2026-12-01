// The start (1 Dec, executive decision: the old Polygon app is gone):
// - A moved wallet ('stellar') and a union leader: the Stellar app.
// - A member's Polygon wallet ('137'): waits for the union to move her wallet (MoveFlow).
import { useEffect, useState } from 'react';
import { useLeader, writeLeaderFlag } from '../shell/leader';
import { UNIONS_ONE, saveUnionRecord } from '../register/Registration';
import { useDataContext } from '../utils/NavigationContext';
import { useNilaSigner } from '../wallet/signer';
import { useStellarConfig } from '../stellar/hooks';
import MoveFlow from './MoveFlow';
import Shell from '../shell/Shell';
import RegFrame from '../register/RegFrame';
import { BootLoading } from '../register/Boot';
import { movedToStellar } from './chainRefresh';
import { getUserAttributes } from '../utils/cognito_helpers';
import { freshAccessToken } from '../utils/getEncryptedKey';
import { readAllItems, setDBitem } from '../utils/db';
import { appToOpen } from '../shell/start';

/** A moved wallet waits for its signer; after 20 s it says what to do. */
function Holding() {
  const [late, setLate] = useState(false);
  useEffect(() => { const t = setTimeout(() => setLate(true), 20_000); return () => clearTimeout(t); }, []);
  // On the registration ground, so R3 → R5 stays one flow. DESIGN GAP: the late line has no board.
  // Names the step that stalled (8 Nov): the same words on three loaders hid which one it was.
  return late ? <RegFrame><p style={{ margin: 0, textAlign: 'center', color: '#94A3B8', fontSize: 14 }}>Still waiting for: your wallet. Check your internet and open the app again.</p></RegFrame>
    : <BootLoading />;
}

export default function StellarGate() {
  const { db } = useDataContext();
  const signer = useNilaSigner();
  const addr = db?.address;
  // Moved by the operator while logged in here (custom:chain set to Stellar after this phone stored '137'): read
  // Cognito once at this start and, if it now says Stellar, store it and start again in the Stellar app.
  useEffect(() => {
    let live = true;
    movedToStellar(db?.chain, async () => (await getUserAttributes(await freshAccessToken(await readAllItems('Init'))))
      .UserAttributes)
      .then(async (chain) => {
        if (!live || !chain) return;
        await setDBitem('chain', chain, 'Init');
        window.location.reload();
      })
      .catch((e) => console.warn('[move] chain not re-read', e));
    return () => { live = false; };
  }, [db?.chain]);

  // The leader flag: shell/leader.js (the roles contract; the Init record only while it has not answered). A yes the
  // record lacks is written back with the union (as R9), a no corrects a record that says leader.
  const record = db?.union;
  const saveRecord = (l) => (record ? writeLeaderFlag(record)(l) : l ? saveUnionRecord(async () => true, UNIONS_ONE(), addr) : Promise.resolve());
  // The Stellar app (chain 'stellar'): the Stellar roles contract for the member's account (2 Nov); a Polygon wallet
  // keeps the Polygon RolesRegistry (a leader not moved yet opens the Stellar app).
  const { data: cfg } = useStellarConfig();
  const stellar = db?.chain === 'stellar' ? { cfg, account: signer?.stellarAddress } : null;
  // The Init record's flag came from Polygon at R9 or recovery, so the Stellar app waits for the chain instead (one read).
  const { leader } = useLeader(record?.address || UNIONS_ONE().polygon, addr, stellar ? undefined : record?.leader, saveRecord, stellar);

  // Which app: shell/start.js.
  const open = appToOpen({ chain: db?.chain, signer: !!signer, leader });
  // A leader still on Polygon: the Stellar account is made on first use (as the old start's "New Nila" did).
  const setupNeeded = open === 'app' && db?.chain !== 'stellar';
  useEffect(() => { if (setupNeeded) signer?.stellarSetup?.run?.(); }, [setupNeeded]); // eslint-disable-line react-hooks/exhaustive-deps
  if (open === 'holding') return <Holding />;
  if (open === 'app') return <Shell leader={leader} />;
  return <MoveFlow />;
}
