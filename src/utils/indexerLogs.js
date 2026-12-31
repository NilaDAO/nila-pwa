// 18 Dec (executive decision): Polygon history from Nila's event indexer instead of eth_getLogs on Alchemy. The indexer
// keeps every log of the Nila contracts since their deploy, with its raw topics and data and the block's time, so the
// callers decode them as before. It reads about 10–15 minutes behind the chain. '' (the demo's fork): the RPC as before.

/** Every log of `contract` (the indexer's name: food_token, land_title, …) called `name`, as ethers-like logs with
 *  `ts` (unix seconds). `arg`: only logs with an argument equal to it (an address, or a token id in decimal). */
export async function indexerLogs(base, contract, name, { arg, fromBlock, toBlock } = {}) {
  const out = [];
  let after = null;
  for (;;) {
    const q = new URLSearchParams({ contract, name, limit: '500' });
    if (arg != null) q.set('address', String(arg));
    if (fromBlock != null) q.set('from_block', String(fromBlock));
    if (toBlock != null) q.set('to_block', String(toBlock));
    if (after) q.set('after', after);
    const r = await fetch(`${base}/polygon/events?${q}`);
    if (!r.ok) throw new Error(`indexer ${r.status}`);
    const body = await r.json();
    for (const e of body.events || []) {
      out.push({ topics: e.topics, data: e.data || '0x', transactionHash: e.tx, index: e.log_index, blockNumber: e.block, ts: e.ts || 0 });
    }
    after = body.next;
    if (!after) return out;
  }
}
