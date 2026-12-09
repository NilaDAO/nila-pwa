// Receive from outside Nila (30 Nov, executive decision): wallets and exchanges pay USDC only to a plain G… account,
// while her account is a contract (C…). So an ID-checked account shows her key's own G as "Your account": its USDC
// trustline is added by the key itself (its own XLM, as every sender since 4 Nov), and USDC that lands there is moved
// into her account by the app (usdc.transfer, signed by the same key) the next time it opens. A scanned G stands for
// the account behind it (its smart account, or after a recovery the account whose signer it now is).
import { useEffect, useRef } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Asset, Operation, StrKey, TransactionBuilder } from '@stellar/stellar-sdk';
import { useNilaSigner } from '../wallet/signer';
import { useStellarConfig } from './hooks';
import { getAccount } from './api';
import { accountOf } from './account';
import { FEE, invokeContract, isDeployed, server, sv } from './soroban';
import { findAccountByKey, indexerUrl } from '../wallet/phoneKey';

const UNIT = 10_000_000n;   // USDC, 7 decimals
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const usdcLine = (a, cfg) => {
  const [code, issuer] = (cfg.usdc_asset || ':').split(':');
  return a?.balances?.find((b) => b.asset_code === code && b.asset_issuer === issuer);
};

/** Horizon's "45.1234567" → units (7 decimals), exact. */
export const toUnits = (s) => {
  const [w, f = ''] = String(s || '0').split('.');
  return BigInt(w) * UNIT + BigInt((f + '0000000').slice(0, 7));
};

/** The account a scanned address stands for: a C… as it is; a G… → its smart account when deployed, else the account
 *  whose signer it is now (a recovered account, indexer's signer_set); null when it has no Nila account. */
export async function scannedAccount(cfg, addr) {
  if (!addr) return null;
  if (/^C[A-Z2-7]{55}$/.test(addr)) return addr;
  if (!/^G[A-Z2-7]{55}$/.test(addr)) return null;
  const own = accountOf(cfg, addr);
  if (!own) return addr;                                   // a node without smart accounts: the key is the account
  if (await isDeployed(cfg, own).catch(() => false)) return own;
  const base = indexerUrl(cfg);
  if (!base) return null;
  const hex = Buffer.from(StrKey.decodeEd25519PublicKey(addr)).toString('hex');
  return (await findAccountByKey(base, hex).catch(() => undefined)) || null;
}

/** USDC on her key's own G: { line, usdc } (line false: no trustline yet). */
export function useUsdcOnKey(on = true) {
  const s = useNilaSigner();
  const { data: cfg } = useStellarConfig();
  const g = s?.senderAddress;
  return useQuery({
    queryKey: ['stellar', 'usdcOnKey', g], enabled: on && !!cfg?.usdc_asset && !!g && g !== s?.stellarAddress,
    staleTime: 30_000, refetchInterval: 60_000,
    queryFn: async () => {
      const line = usdcLine(await getAccount(cfg.horizon_url, g), cfg);
      return { line: !!line, usdc: line ? Number(line.balance) : 0, units: line ? toUnits(line.balance) : 0n };
    },
  });
}

/** Her key's USDC trustline, from its own XLM (no node). */
export function useAddUsdcLine() {
  const s = useNilaSigner();
  const { data: cfg } = useStellarConfig();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const g = s.senderAddress;
      const a = await getAccount(cfg.horizon_url, g);
      if (!a) throw new Error('no account');
      if (usdcLine(a, cfg)) return true;
      const [code, issuer] = cfg.usdc_asset.split(':');
      const acct = await server(cfg).getAccount(g);
      const tx = new TransactionBuilder(acct, { fee: FEE, networkPassphrase: cfg.passphrase })
        .addOperation(Operation.changeTrust({ asset: new Asset(code, issuer) })).setTimeout(300).build();
      tx.addSignature(g, btoa(String.fromCharCode(...(await s.signHash(tx.hash())))));
      const r = await server(cfg).sendTransaction(tx);
      if (r.status === 'ERROR') throw new Error('refused');
      for (let i = 0; i < 30; i++) {
        await sleep(2000);
        if (usdcLine(await getAccount(cfg.horizon_url, g).catch(() => null), cfg)) return true;
      }
      throw new Error('not on Stellar yet');
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['stellar', 'usdcOnKey'] }),
  });
}

/** Part of the identity check (9 Dec, executive decision): once her check is accepted, her key's USDC trustline is
 *  added (its own XLM), so USDC sent from outside (an exchange, CCTP) can arrive before she ever opens Your account.
 *  Then moves USDC that arrived on her key into her account, once per app start and whenever more arrives. Mounted for
 *  an ID-checked account only; silent (a failure waits for the next start; Your account shows it and tries again). */
export function UsdcSweep() {
  const s = useNilaSigner();
  const { data: cfg } = useStellarConfig();
  const qc = useQueryClient();
  const onKey = useUsdcOnKey();
  const addLine = useAddUsdcLine();
  const needsLine = !!onKey.data && !onKey.data.line && !!s?.signHash;
  useEffect(() => { if (needsLine && addLine.isIdle) addLine.mutate(); }, [needsLine, addLine]);
  const busy = useRef(false);
  const units = onKey.data?.units || 0n;
  useEffect(() => {
    if (!cfg || units <= 0n || busy.current || !s?.signHash) return;
    busy.current = true;
    invokeContract({ cfg, source: s.senderAddress, signHash: s.signHash, contractName: 'usdc', fn: 'transfer',
      args: [sv.address(s.senderAddress), sv.address(s.stellarAddress), sv.i128(units)] })
      .catch(() => null)
      .finally(() => {
        busy.current = false;
        qc.invalidateQueries({ queryKey: ['stellar', 'usdcOnKey'] });
        qc.invalidateQueries({ queryKey: ['stellar', 'lp'] });
      });
  }, [cfg, units, s, qc]);
  return null;
}
