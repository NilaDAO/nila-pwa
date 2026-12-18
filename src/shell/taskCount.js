// The "All tasks" count on A1 (board: the badge on All tasks): the same to-do items A2 shows.
// A leader: L1's To do (the union's to-do list, cash to settle, LPs here, field borders to check). A member: A2's
// To do rows (today only "Your crop plan"; the board's other member rows need her task list, a design gap).
// Only mounted for a leader (the reads are the leader's).
import { useEffect } from 'react';
import { usePlanClient } from '../plan/hooks';
import { useUnionOffers } from '../anchor/hooks';
import { useBorderJobs } from '../border/hooks';
import { useLeaderTodo, useUnionCash } from '../leader/hooks';

// 18 Dec (executive decision, lazy): the badge reads nothing itself. Tasks (live) counts and keeps the number on the
// phone; on every other screen the badge shows what is already loaded, else the number kept from the last Tasks.
const KEPT = 'nila.leader.taskCount';
export function useLeaderTaskCount({ live = false } = {}) {
  const api = usePlanClient();
  const cash = useUnionCash({ on: live, poll: live ? 30_000 : false }).data;
  const todo = useLeaderTodo(api, cash, { on: live });
  const offers = useUnionOffers({ on: live, poll: live }).data;
  const borders = useBorderJobs(live).data;
  const now = Date.now() / 1000;
  const loaded = !!todo.data && !!cash && !!offers && !!borders;
  const n = loaded ? todo.data.length + (cash.atHand > 0 ? 1 : 0)
    + offers.filter((o) => o.state === 1 && o.expires > now).length
    + borders.filter((j) => j.status !== 'minted').length : null;
  useEffect(() => { if (live && n != null) { try { localStorage.setItem(KEPT, String(n)); } catch { /* private mode */ } } }, [live, n]);
  if (n != null) return n;
  try { return Number(localStorage.getItem(KEPT) || 0); } catch { return 0; }
}

export const MEMBER_TODO_ROWS = 1;   // A2 "To do": Your crop plan
