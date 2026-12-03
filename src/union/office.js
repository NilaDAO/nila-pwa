// The union office's place (3 Dec): `nila.geo` on the union's own Stellar account (a geohash; decision 008, details
// on its own account), read from Horizon. The anchor's union directory is not needed for it (and answered 404).
// Read once (3 Dec, executive decision: the office never moves): kept on this phone and never asked again.
import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getAccount } from '../stellar/api';
import { useStellarConfig } from '../stellar/hooks';
import { decodeGeohash } from './geohash';

const KEPT = 'nila.unionOffice';

function readKept(union) {
  try { const v = JSON.parse(localStorage.getItem(KEPT)); return v?.union === union ? v.at : undefined; } catch { return undefined; }
}

/** The office ({ lat, lng }) of the union this app belongs to (cfg.union), or null when its account names no place. */
export function useUnionOffice() {
  const { data: cfg } = useStellarConfig();
  const union = cfg?.union;
  const kept = readKept(union);
  const q = useQuery({
    queryKey: ['stellar', 'unionOffice', union || ''],
    enabled: !!cfg?.horizon_url && !!union && kept === undefined,
    staleTime: Infinity,
    retry: 1,
    queryFn: async () => {
      const a = await getAccount(cfg.horizon_url, union);
      const raw = a?.data?.['nila.geo'];
      const at = raw ? decodeGeohash(atob(raw)) : null;
      // Kept only once the union's account names its place: a union without one yet is read again on the next start.
      if (at) try { localStorage.setItem(KEPT, JSON.stringify({ union, at })); } catch { /* read again next time */ }
      return at;
    },
  });
  const at = kept || q.data || null;
  // One object while the place is the same: a route's GPS watch depends on it (RouteToField).
  return useMemo(() => (at ? { lat: at.lat, lng: at.lng } : null), [at?.lat, at?.lng]); // eslint-disable-line react-hooks/exhaustive-deps
}
