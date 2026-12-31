// The union checks on a crop agreement (board LeaderRedeem rows "Cash on hand", "Seed and machine stock",
// "Loan limit of the union"), read from the contracts. HARD caps: the ones fund_core.draw_loan enforces —
// - cash: the junior cash above its reserve (no ₹10,000 cap in code since 30 Oct: the crop plan and the leaders
//   hold it for the first cycle; max_loan is kept as that recommendation)
//   (claimable × (1 + safety_bp) + safety_floor; ReserveStop / InsufficientCash);
// - machine work: the same junior cash above its reserve ÷ the value of a tractor acre (since 23 Nov vouchers are
//   lent from junior money, senior only guarantees; NoSeniorBacking keeps its name in fund_core);
// - with the union's switch on, the attested amount and hours of her token (AboveFoodToken);
// - blockers: lending on hold (LendingOnHold), her investment below the gate (BelowGate), too many open
//   loans (TooManyLoans).
// Cash on hand (the rupees at the office: fx_pool's cash at hand; 11 Dec: not the union treasury) is a warning when short.
// Until the checks are loaded, no request can be made (the screens disable their button).
import { useQuery } from '@tanstack/react-query';
import { useStellarConfig } from '../stellar/hooks';
import { readContract, sv } from '../stellar/soroban';
import { readFreshCash } from './deskRoom';

const U = 10_000_000; // nIN 7 decimals
const num = (v) => Number(BigInt(v ?? 0)) / U;
const MAX_LOANS_PER_MEMBER = 32;
const GATE_ROUNDING = 10n; // stroops, as fund_core

export function useUnionChecks(member) {
  const { data: cfg } = useStellarConfig();
  return useQuery({
    queryKey: ['stellar', 'unionChecks', cfg?.union, member],
    enabled: !!cfg?.contracts?.fund_core && !!member,
    staleTime: 30_000,
    queryFn: async () => {
      const u = [sv.address(cfg.union)];
      const um = [...u, sv.address(member)];
      const [uc, junior, earmark, atHand, perHour, hold, pos, loans] = await Promise.all([
        readContract(cfg, 'fund_core', 'get_union_config', u),
        readContract(cfg, 'fund_core', 'get_junior_market', u),
        readContract(cfg, 'fund_core', 'senior_earmark', u),
        // A failed read is unknown, not 0 (SCF T2 row 25): "Not loaded", and the request waits (`unknown`).
        // 30 Dec: the fresh cash (last 7 days), which a loan's cash part may take.
        readFreshCash(cfg).catch(() => null),
        // A voucher hour is lent at the tractor hour's whole value (26 Oct), out of junior cash (23 Nov).
        cfg.contracts.machinery ? readContract(cfg, 'machinery', 'value_per_tractor_acre', u).catch(() => null) : 0n,
        readContract(cfg, 'fund_core', 'union_book', u).then((b) => b?.on_hold ?? 0),
        readContract(cfg, 'fund_core', 'position', um),
        readContract(cfg, 'fund_core', 'loans_of', um),
      ]);
      if (!uc) throw new Error('The union is not set up on Stellar yet.');
      const claimable = BigInt(junior?.claimable_principal ?? 0);
      const reserve = claimable + (claimable * BigInt(uc.safety_bp ?? 0)) / 10_000n + BigInt(uc.safety_floor ?? 0);
      const juniorCash = BigInt(junior?.cash ?? 0);
      const lendable = juniorCash > reserve ? juniorCash - reserve : 0n;
      const maxLoan = num(uc.max_loan);
      void earmark;
      const ph = perHour === null ? null : num(perHour);
      const blocked = [];
      if (Number(hold) > 0) blocked.push('Lending is on hold in the union.');
      if (BigInt(pos?.invested ?? 0) + GATE_ROUNDING < BigInt(uc.gate ?? 0)) blocked.push(`The member needs ₹${Math.round(num(uc.gate)).toLocaleString('en-IN')} invested in the union first.`);
      if ((loans?.length ?? 0) >= MAX_LOANS_PER_MEMBER) blocked.push('The member has too many open crop agreements.');
      return {
        maxLoan,
        // Whole rupees: the request is in whole rupees.
        cashCap: Math.max(0, Math.floor(num(lendable))),
        // No machine price set for the union → no machine work can be granted yet.
        // In units (centi tractor acres, 27 Oct): the junior cash above its reserve for the value of tractor acres.
        hoursCap: ph === null ? null : ph > 0 ? Math.max(0, Math.floor((num(lendable) * 100) / ph)) : 0,
        valuePerHour: ph,
        enforceToken: !!uc.enforce_token_amount,
        onHand: atHand === null ? null : num(atHand),
        // Cash at hand or the machine price did not load: no request until they do.
        unknown: atHand === null || perHour === null,
        rateBp: Number(uc.rate_bp),
        // 18 Nov: what the member still has to invest before a crop agreement (the gate), in whole rupees.
        gateShort: Math.max(0, Math.ceil(num(BigInt(uc.gate ?? 0) - BigInt(pos?.invested ?? 0)))),
        blocked,
      };
    },
  });
}

/** The caps for one food token: the union's, and with the switch on, the attested amount and hours. */
export function capsFor(c, ft) {
  if (!c) return { cash: 0, hours: 0 };
  const hours = c.hoursCap ?? 0;   // unknown: the request waits (c.unknown), the stepper offers none
  if (!c.enforceToken || !ft) return { cash: c.cashCap, hours };
  return { cash: Math.min(c.cashCap, Math.floor(num(ft.amount))), hours: Math.min(hours, Number(ft.hours)) };
}

/** Repay about: simple interest at the rate fund_core charges, from the draw to the due date. */
export function repayAbout(cash, rateBp, from, due) {
  const days = Math.max(0, (new Date(due) - new Date(from)) / 864e5);
  return Math.round(cash * (1 + (rateBp / 10_000) * (days / 365)));
}

/** 11 Dec: a check that passes shows a checkmark (`OK`), not "Enough" / "Within"; cash short shows the cash on hand with a
 *  cross (`{ cross }`), not "… short"; the other failing checks keep their red text. */
export const OK = 'ok';

/** The three rows, as the board words them. */
export function checkRows(c, cash, hours, caps = capsFor(c)) {
  if (!c) return [];
  const short = c.onHand === null ? 0 : cash - c.onHand;
  return [
    ['Cash on hand', c.onHand === null ? 'Not loaded' : short > 0 ? { cross: `₹${Math.round(c.onHand).toLocaleString('en-IN')}` } : OK, short > 0],
    ['Seed and machine stock', c.hoursCap === null ? 'Not loaded' : hours <= caps.hours ? OK : `${(Math.floor(caps.hours / 10) / 10).toFixed(1)} tractor acres`, c.hoursCap !== null && hours > caps.hours],
    ['Loan limit of the union', cash <= caps.cash ? OK : `₹${Math.round(caps.cash).toLocaleString('en-IN')}`, cash > caps.cash],
  ];
}
