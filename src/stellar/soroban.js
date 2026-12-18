// Soroban calls from the app (P5; design useSorobanTx). Her own transaction (she is the source), simulated
// and assembled here against the public RPC from /stellar/config, signed with her Privy Stellar wallet
// (a 32-byte hash), sent straight to the RPC and followed there until it lands. Reads are simulations with no
// signature. No node fee-bump (executive decision 4 Nov): the sending account pays the fee from its own XLM; a node
// beat keeps leaders and ID-checked accounts (self mode, machine owners, LPs) topped up. Assist and keypad members
// hold no XLM: a leader's app sends their calls (help QR session).
import { signAccountEntries, signatureVal } from './account';
import { Account, Address, Asset, BASE_FEE, Contract, Operation, TransactionBuilder, authorizeEntry, nativeToScVal, rpc, scValToNative, xdr } from '@stellar/stellar-sdk';

// Inclusion fee bid per operation, in stroops (7 Nov): mainnet Soroban calls need 200 or more at busy times, and a bid
// of 100 (the SDK's BASE_FEE) sits unconfirmed until it expires. The network charges the going rate, not the whole bid.
export const FEE = process.env.REACT_APP_STELLAR_FEE || '10000';

// The static demo build (src/demo/shim.js): her own calls return a canned success after a moment (N1 → N2), nothing is sent.
const DEMO_STATIC = process.env.REACT_APP_DEMO_STATIC === '1';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const b64 = (u8) => btoa(String.fromCharCode(...u8));

export const sv = {
  address: (a) => new Address(a).toScVal(),
  i128: (n) => nativeToScVal(BigInt(n), { type: 'i128' }),
  u32: (n) => nativeToScVal(Number(n), { type: 'u32' }),
  u64: (n) => nativeToScVal(BigInt(n), { type: 'u64' }),
  bytes32: (hex) => nativeToScVal(Uint8Array.from(hex.replace(/^0x/, '').padStart(64, '0').match(/../g).map((x) => parseInt(x, 16))), { type: 'bytes' }),
  bytes: (u8) => nativeToScVal(u8, { type: 'bytes' }),
  u32enum: (n) => nativeToScVal(Number(n), { type: 'u32' }),
  none: () => nativeToScVal(null),
  bool: (b) => nativeToScVal(!!b, { type: 'bool' }),
  string: (t) => nativeToScVal(String(t), { type: 'string' }),
};

/** A uint256 token id (decimal string) as 32 bytes, big-endian, hex. */
export const tokenHex = (decimal) => BigInt(decimal).toString(16).padStart(64, '0');

export const server = (cfg) => new rpc.Server(cfg.rpc_url, { allowHttp: cfg.rpc_url?.startsWith('http://') });

/** A read: simulate `fn` on `contract` (any funded account as source; the sponsor is). */
export async function readContract(cfg, contractName, fn, args = []) {
  const s = server(cfg);
  const id = contractId(cfg, contractName);
  if (!id) throw new Error(`no ${contractName} contract in the node config`);
  // A simulation checks no sequence number, so the source account is not loaded first (one RPC call per read, 22 Oct).
  const tx = new TransactionBuilder(new Account(cfg.sponsor, '0'), { fee: BASE_FEE, networkPassphrase: cfg.passphrase })
    .addOperation(new Contract(id).call(fn, ...args)).setTimeout(60).build();
  const sim = await s.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) throw new Error(sim.error);
  return sim.result?.retval ? scValToNative(sim.result.retval) : null;
}

// stellar-sdk 17 exposes XDR members as properties, older builds as methods.
const at = (o, k) => (typeof o[k] === 'function' ? o[k]() : o[k]);

/** Whether a contract (a smart account) is deployed: its instance entry on the ledger (one read). */
export async function isDeployed(cfg, id) {
  const key = xdr.LedgerKey.contractData(new xdr.LedgerKeyContractData({
    contract: new Address(id).toScAddress(), key: at(xdr.ScVal, 'scvLedgerKeyContractInstance'),
    durability: at(xdr.ContractDataDurability, 'persistent') }));
  return ((await server(cfg).getLedgerEntries(key)).entries || []).length > 0;
}

/** Many crop agreements at once (22 Oct): fund_core keeps each as persistent DataKey::FoodToken(union, token_id), so one
 *  getLedgerEntries call reads up to 200 of them instead of a simulation each. Returns { [hex]: FoodToken | null }. */
export async function readFoodTokens(cfg, union, hexes) {
  const id = contractId(cfg, 'fund_core');
  if (!id) throw new Error('no fund_core contract in the node config');
  const contract = new Address(id).toScAddress();
  const uniq = [...new Set(hexes.map((h) => h.replace(/^0x/, '').toLowerCase().padStart(64, '0')))];
  const keyOf = (name, hex) => xdr.LedgerKey.contractData(new xdr.LedgerKeyContractData({
    contract, durability: at(xdr.ContractDataDurability, 'persistent'),
    key: xdr.ScVal.scvVec([xdr.ScVal.scvSymbol(name), sv.address(union), sv.bytes32(hex)]),
  }));
  const out = Object.fromEntries(uniq.map((h) => [h, null]));
  const fin = {};
  const s = server(cfg);
  // Each token's fact and its last draw date (FoodTokenFinal, 25 Oct; absent for one attested before): 100 a call.
  for (let i = 0; i < uniq.length; i += 100) {
    const part = uniq.slice(i, i + 100);
    const keys = part.flatMap((h) => [keyOf('FoodToken', h), keyOf('FoodTokenFinal', h)]);
    const r = await s.getLedgerEntries(...keys);
    for (const e of r.entries || []) {
      const want = e.key.toXDR('base64');
      const k = keys.findIndex((x) => x.toXDR('base64') === want);
      if (k < 0) continue;
      const v = scValToNative(at(at(e.val, 'contractData'), 'val'));
      if (k % 2 === 0) out[part[k / 2]] = v; else fin[part[(k - 1) / 2]] = v;
    }
  }
  // As fund_core.food_token returns it: final_date 0 when there is none, lapsed false.
  for (const h of uniq) if (out[h]) out[h] = { ...out[h], final_date: fin[h]?.final_date ?? 0, lapsed: !!fin[h]?.lapsed };
  return out;
}

/** Many land titles at once (18 Dec): land_title keeps each as persistent DataKey::Title(id), so one getLedgerEntries
 *  call reads up to 200 (not a simulation each: the public RPC refuses bursts). Returns { [id]: Title | null }. */
export async function readTitles(cfg, ids) {
  const id = contractId(cfg, 'land_title');
  if (!id) throw new Error('no land_title contract in the node config');
  const contract = new Address(id).toScAddress();
  const uniq = [...new Set(ids.map(Number))];
  const keyOf = (t) => xdr.LedgerKey.contractData(new xdr.LedgerKeyContractData({
    contract, durability: at(xdr.ContractDataDurability, 'persistent'),
    key: xdr.ScVal.scvVec([xdr.ScVal.scvSymbol('Title'), sv.u64(t)]),
  }));
  const out = Object.fromEntries(uniq.map((t) => [t, null]));
  const s = server(cfg);
  for (let i = 0; i < uniq.length; i += 200) {
    const part = uniq.slice(i, i + 200);
    const keys = part.map(keyOf);
    const want = keys.map((k) => k.toXDR('base64'));
    const r = await s.getLedgerEntries(...keys);
    for (const e of r.entries || []) {
      const k = want.indexOf(e.key.toXDR('base64'));
      if (k >= 0) out[part[k]] = scValToNative(at(at(e.val, 'contractData'), 'val'));
    }
  }
  return out;
}

export const NO_XLM = 'This account has no XLM for the fee yet. Nila tops it up within the hour; try again later.';

/** The result code of a refused transaction (sendTransaction status ERROR), e.g. 'txInsufficientBalance'. */
const resultCode = (r) => {
  try {
    const res = at(r.errorResult, 'result');
    return typeof res.switch === 'function' ? res.switch().name : String(res.type || '');
  } catch { return ''; }
};

/** Sends a signed transaction to the RPC (4 Nov, no node fee-bump): PENDING or DUPLICATE → its hash; TRY_AGAIN_LATER
 *  (the RPC's queue is full) is sent again a few times; ERROR throws a plain reason. */
async function send(s, tx) {
  for (let i = 0; ; i++) {
    const r = await s.sendTransaction(tx);
    if (r.status === 'PENDING' || r.status === 'DUPLICATE') return r.hash;
    if (r.status === 'TRY_AGAIN_LATER' && i < 4) { await sleep(3000 * (i + 1)); continue; }
    if (r.status === 'ERROR') {
      const code = resultCode(r);
      if (/InsufficientFee|InsufficientBalance|NoAccount/.test(code)) throw Object.assign(new Error(NO_XLM), { code });
      throw Object.assign(new Error(`The Stellar network refused this transaction${code ? ` (${code})` : ''}.`), { hash: r.hash, code });
    }
    throw new Error('The Stellar network is busy. Try again in a minute.');
  }
}

/** The address an authorization entry signs for (legacy and CAP-71 address credentials). */
const entryAddress = (a) => {
  const c = typeof a.credentials === 'function' ? a.credentials() : a.credentials;
  const ac = typeof c.address === 'function' ? c.address() : (c.address || c.addressV2);
  const sc = typeof ac.address === 'function' ? ac.address() : ac.address;
  return Address.fromScAddress(sc).toString();
};

/** The RPC comes from the node's config: sign only the call she asked for. One op from her own account,
 * the same contract, function and arguments, and auth only by her account as source (no entry that
 * would sign for another address). */
// stellar-sdk 17 exposes XDR fields as properties (union: `.type`); older builds as methods (`.switch()`).
const randomNonce = () => xdr.Int64.fromString(String(BigInt.asIntN(64,
  BigInt(`0x${[...crypto.getRandomValues(new Uint8Array(8))].map((b) => b.toString(16).padStart(2, '0')).join('')}`))));
const credType = (a) => (typeof a.credentials === 'function' ? a.credentials().switch().name : a.credentials?.type);

/** An address entry in the first (ADDRESS) form (26 Oct): a protocol 29 network records ADDRESS_V2 entries, which the
 *  node's Stellar library (Python stellar-sdk 13) could not read, so it refused to fee-bump the call (no node fee-bump
 *  since 4 Nov; kept). ADDRESS is still valid there; the entry is turned back before it is signed, so its signature covers the ADDRESS form. */
const legacy = (e) => (credType(e) !== 'sorobanCredentialsAddressV2' ? e : new xdr.SorobanAuthorizationEntry({
  credentials: xdr.SorobanCredentials.sorobanCredentialsAddress(e.credentials.addressV2),
  rootInvocation: e.rootInvocation,
}));

function checkPrepared(raw, tx, source, given = []) {
  const ops = tx.operations;
  const bad = () => { throw new Error('The network returned a different transaction. Nothing was signed.'); };
  if (tx.source !== source || ops.length !== 1 || ops[0].type !== 'invokeHostFunction' || (ops[0].source && ops[0].source !== source)) bad();
  if (ops[0].func.toXDR('base64') !== raw.operations[0].func.toXDR('base64')) bad();
  // Another address's entry only when it is exactly one she was given (a leader's signed entry, 22 Oct).
  const ok = new Set(given.map((e) => e.toXDR('base64')));
  if ((ops[0].auth || []).some((a) => credType(a) !== 'sorobanCredentialsSourceAccount' && !ok.has(a.toXDR('base64')))) bad();
}

/** A sent transaction's status on the RPC: SUCCESS | FAILED | NOT_FOUND (null when the RPC fails). */
export async function txStatus(cfg, hash) {
  const r = await server(cfg).getTransaction(hash).catch(() => null);
  return r?.status ?? null;
}

/** A Nila contract by name, or 'usdc': the USDC Stellar asset contract (a leader's USDC send, 22 Oct). */
export function contractId(cfg, name) {
  if (name === 'usdc' || name === 'nin') {
    const [code, issuer] = ((name === 'usdc' ? cfg.usdc_asset : cfg.nin_asset) || ':').split(':');
    return code && issuer ? new Asset(code, issuer).contractId(cfg.passphrase) : undefined;
  }
  // A contract by its id (a member's smart account, 26 Oct).
  if (/^C[A-Z2-7]{55}$/.test(name)) return name;
  return cfg.contracts[name];
}

/** Her call: build → simulate → sign (her Privy wallet) → send to the RPC (her own XLM pays the fee) → wait.
 *  Returns { hash, result }. */
export async function invokeContract({ cfg, source, account, signHash, contractName, fn, args, auth, session, sessionKind = 'Leader', onSent }) {
  if (DEMO_STATIC) { const hash = '0'.repeat(64); onSent?.(hash); await sleep(1500); return { hash, result: null }; }
  const s = server(cfg);
  const id = contractId(cfg, contractName);
  if (!id) throw new Error(`no ${contractName} contract in the node config`);
  const acct = await s.getAccount(source);
  // `auth`: entries already signed by another address (base64 XDR; the leader's at the desk, 22 Oct; hers from her QR,
  // 23 Oct). Her own part is the source-account entries a first simulation records for the call; the second
  // (prepare) then checks them all with the given ones.
  const given = (auth || []).map((a) => xdr.SorobanAuthorizationEntry.fromXDR(a, 'base64'));
  // A copy each time: building advances the account's sequence.
  const build = (op) => new TransactionBuilder(new Account(acct.accountId(), acct.sequenceNumber()), { fee: FEE, networkPassphrase: cfg.passphrase })
    .addOperation(op).setTimeout(300).build();
  let op = new Contract(id).call(fn, ...args);
  // `account`: her smart account (26 Oct), which the call names; `source` (her Privy key's plain account) sends it.
  // The account's entries the simulation records are signed with the same key (Signature::Ed25519).
  const mine = account && account !== source;
  let signed = [];
  if (given.length || mine || session) {
    const sim = await s.simulateTransaction(build(op));
    if (rpc.Api.isSimulationError(sim)) throw new Error(sim.error);
    const recorded = (sim.result?.auth || []).map(legacy);
    let own = recorded.filter((a) => credType(a) === 'sorobanCredentialsSourceAccount');
    if (mine) {
      const forAccount = recorded.filter((a) => credType(a) !== 'sorobanCredentialsSourceAccount' && entryAddress(a) === account);
      signed = await signAccountEntries(cfg, forAccount, account, signHash, 'Ed25519', sim.latestLedger + 120);
      own = [...own, ...signed];
    }
    // A leader session (A2, 26 Oct): the member's entries are signed Leader(<this leader's account>); the leader's
    // account approves each one inside the member's check (require_auth_for_args of its payload), an entry of its own.
    // Plan 058: the same for a machine owner under the member's claim grant (`sessionKind` 'Owner').
    if (session) {
      const ledger = sim.latestLedger + 120;
      for (const e of recorded.filter((a) => credType(a) !== 'sorobanCredentialsSourceAccount' && entryAddress(a) === session)) {
        let payload;
        signed.push(await authorizeEntry(e, async (_p, pl) => { payload = pl; return { signatureScVal: signatureVal(sessionKind, account), address: session }; },
          ledger, cfg.passphrase, session));
        const nested = new xdr.SorobanAuthorizationEntry({
          credentials: xdr.SorobanCredentials.sorobanCredentialsAddress(new xdr.SorobanAddressCredentials({
            address: new Address(account).toScAddress(), nonce: randomNonce(), signatureExpirationLedger: ledger, signature: xdr.ScVal.scvVoid() })),
          rootInvocation: new xdr.SorobanAuthorizedInvocation({
            function: xdr.SorobanAuthorizedFunction.sorobanAuthorizedFunctionTypeContractFn(new xdr.InvokeContractArgs({
              contractAddress: new Address(session).toScAddress(), functionName: '__check_auth', args: [nativeToScVal(Buffer.from(payload), { type: 'bytes' })] })),
            subInvocations: [] }),
        });
        signed.push(...(await signAccountEntries(cfg, [nested], account, signHash, 'Ed25519', ledger)));
      }
      own = [...own, ...signed.filter((e) => !own.includes(e))];
    }
    op = Operation.invokeContractFunction({ contract: id, function: fn, args, auth: [...own, ...given] });
  }
  const raw = build(op);
  const tx = await s.prepareTransaction(raw);           // simulate + footprint + resource fee + auth
  checkPrepared(raw, tx, source, [...given, ...signed]);
  tx.addSignature(source, b64(await signHash(tx.hash())));
  const hash = await send(s, tx);
  onSent?.(hash);
  for (let i = 0; i < 60; i++) {
    const r = await s.getTransaction(hash).catch(() => null);
    if (r && r.status === 'SUCCESS') return { hash, result: r.returnValue ? scValToNative(r.returnValue) : null };
    if (r && r.status === 'FAILED') throw Object.assign(new Error('The Stellar network did not accept this transaction.'), { hash });
    await sleep(1000);
  }
  throw Object.assign(new Error('No answer from the Stellar network yet.'), { hash });
}

/** The leader's side of a call another account submits (22 Oct, the desk: claim_junior_cash): the call is simulated
 *  with `source` (the member) as the transaction's account, and the entry for `signer` (the leader) is signed with
 *  her Privy wallet, valid for `ledgers` ledgers (~5 s each). Returns the signed entry as base64 XDR. */
export async function signAuthFor({ cfg, source, signer, signHash, contractName, fn, args, ledgers = 720 }) {
  if (DEMO_STATIC) return 'AAAAAA==';                   // static demo: a placeholder entry, never submitted
  const s = server(cfg);
  const id = contractId(cfg, contractName);
  if (!id) throw new Error(`no ${contractName} contract in the node config`);
  const acct = await s.getAccount(source);
  const tx = new TransactionBuilder(acct, { fee: FEE, networkPassphrase: cfg.passphrase })
    .addOperation(new Contract(id).call(fn, ...args)).setTimeout(60).build();
  const sim = await s.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) throw new Error(sim.error);
  const until = (await s.getLatestLedger()).sequence + ledgers;
  const sign = async (_preimage, payload) => Uint8Array.from(await signHash(payload));
  // The entry with a credential node for her address (the sdk checks it: forAddress); a source-account entry is the
  // member's own.
  let signed;
  for (const e of (sim.result?.auth || []).map(legacy)) {
    if (credType(e) === 'sorobanCredentialsSourceAccount') continue;
    try { signed = await authorizeEntry(e, sign, until, cfg.passphrase, signer); break; } catch (err) {
      if (!/no credential node/.test(err.message)) throw err;
    }
  }
  if (!signed) throw new Error('This call needs no signature from you.');
  return signed.toXDR('base64');
}


// Plan 057 (11 Dec): about 7 days of ledgers (5 s each) for a signed update to wait for its recovery and the union's wait.
const UPDATE_LEDGERS = 7 * 24 * 720;

/** Plan 057: `account.upgrade(cfg.account_code)` for a member's smart account, signed with the key a recovery is about
 *  to make its signer (`sign(payload)` → 64 bytes, of `kind` 'Ed25519' or 'P256'). The smart account checks a signature
 *  when the call runs, so the node can send it once the recovery is done. Only this call, nothing under it. Base64
 *  XDR, or '' while the node has no new code set (or no smart account). */
export async function signedUpdate(cfg, account, sign, kind) {
  const code = cfg?.account_code;
  if (!code || !/^C[A-Z2-7]{55}$/.test(account || '')) return '';
  return signedOwnCall(cfg, account, 'upgrade', [nativeToScVal(Buffer.from(code, 'hex'), { type: 'bytes' })], sign, kind);
}

/** Plan 058: `account.allow_sms_claims()`, signed with the same one-time key as the update, for the node to send once
 *  the smart account runs the new code: machine owners may then claim with the code Nila texts the member. */
export async function signedAllowSmsClaims(cfg, account, sign, kind) {
  if (!cfg?.account_code || !/^C[A-Z2-7]{55}$/.test(account || '')) return '';
  return signedOwnCall(cfg, account, 'allow_sms_claims', [], sign, kind);
}

/** One call on the smart account itself, signed by `sign` for later (about 7 days). Base64 XDR. */
async function signedOwnCall(cfg, account, fn, args, sign, kind) {
  const until = (await server(cfg).getLatestLedger()).sequence + UPDATE_LEDGERS;
  const nonce = BigInt.asIntN(64, BigInt(`0x${Buffer.from(crypto.getRandomValues(new Uint8Array(8))).toString('hex')}`));
  const invocation = new xdr.SorobanAuthorizedInvocation({
    function: xdr.SorobanAuthorizedFunction.sorobanAuthorizedFunctionTypeContractFn(new xdr.InvokeContractArgs({
      contractAddress: new Address(account).toScAddress(), functionName: fn, args })),
    subInvocations: [],
  });
  const entry = new xdr.SorobanAuthorizationEntry({
    credentials: xdr.SorobanCredentials.sorobanCredentialsAddress(new xdr.SorobanAddressCredentials({
      address: new Address(account).toScAddress(), nonce: xdr.Int64.fromString(nonce.toString()),
      signatureExpirationLedger: 0, signature: xdr.ScVal.scvVoid() })),
    rootInvocation: invocation,
  });
  const signed = await authorizeEntry(entry, async (_preimage, payload) => ({
    signatureScVal: signatureVal(kind, await sign(payload)), address: account }), until, cfg.passphrase, account);
  return signed.toXDR('base64');
}
