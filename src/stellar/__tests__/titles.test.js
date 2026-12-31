import { loadTitles, titleFromChain, titleIdsFromIndexer } from '../titles';

const ME = 'CME';
const page = (events, next) => ({ ok: true, json: async () => ({ events, next }) });
const ev = (id, holder) => ({ topics: ['title_set', id, 'GUNION'], value: { holder } });

beforeEach(() => localStorage.clear());

test('the indexer gives the ids set to her account, over pages', async () => {
  const f = jest.fn().mockResolvedValueOnce(page([ev(1, ME), ev(2, 'COTHER')], 'c1')).mockResolvedValueOnce(page([ev(3, ME), ev(1, ME)]));
  expect(await titleIdsFromIndexer('http://ix', ME, f)).toEqual([1, 3]);
  expect(f.mock.calls[1][0]).toContain('after=c1');
});

test('a title no longer hers (burned or moved) is left out; a zero record hash is null', () => {
  expect(titleFromChain(1, null, ME)).toBeNull();
  expect(titleFromChain(1, { holder: 'COTHER' }, ME)).toBeNull();
  expect(titleFromChain(4, { holder: ME, union: 'GU', record_hash: new Uint8Array(32) }, ME))
    .toEqual({ title_id: 4, union: 'GU', record_hash: null, farm: null, shape: null });
});

test('node down: chain list with the kept name; nothing answers: the kept list', async () => {
  global.fetch = jest.fn().mockResolvedValue(page([ev(7, ME)]));
  const readTitles = async (ids) => Object.fromEntries(ids.map((id) => [id, { holder: ME, union: 'GU', record_hash: Uint8Array.from([1, ...new Array(31).fill(0)]) }]));
  const down = async () => { throw new Error('down'); };
  localStorage.setItem(`nila.titles.${ME}`, JSON.stringify([{ title_id: 7, farm: 'Land 7' }]));
  const l = await loadTitles({ account: ME, indexer: 'http://ix', readTitles, fromNode: down });
  expect(l).toEqual([{ title_id: 7, union: 'GU', record_hash: `0x01${'0'.repeat(62)}`, farm: 'Land 7', shape: null }]);
  global.fetch = jest.fn().mockRejectedValue(new Error('offline'));
  expect(await loadTitles({ account: ME, indexer: 'http://ix', readTitles, fromNode: down })).toEqual(l);
});

test('no indexer: the node list as before', async () => {
  const l = await loadTitles({ account: ME, indexer: '', readTitles: null, fromNode: async () => [{ title_id: 2, farm: 'A', shape: null, record_hash: null }] });
  expect(l[0].farm).toBe('A');
});

test('union titles: the latest title_set per title for this union, checked on chain', async () => {
  const { loadUnionTitles } = require('../titles');
  const ev2 = (id, union, holder) => ({ topics: ['title_set', id, union], value: { holder } });
  global.fetch = jest.fn().mockResolvedValue(page([ev2(1, 'GU', 'CA'), ev2(2, 'GX', 'CB'), ev2(1, 'GU', 'CC'), ev2(3, 'GU', 'CD')]));
  const chain = { 1: { holder: 'CC', union: 'GU' }, 3: null };
  const l = await loadUnionTitles({ union: 'GU', indexer: 'http://ix', readTitles: async (ids) => Object.fromEntries(ids.map((id) => [id, chain[id] ?? null])), fromNode: async () => [{ title_id: 1, farm: 'Land 1' }] });
  expect(l).toEqual([{ title_id: 1, holder: 'CC', farm: 'Land 1', record_hash: null, shape: null }]);
});

test('signers from Horizon as the node gave them', async () => {
  const { unionSignersFromHorizon } = require('../titles');
  const f = async () => ({ ok: true, json: async () => ({ signers: [{ key: 'GA', weight: 1, type: 'ed25519_public_key' }, { key: 'GB', weight: 0, type: 'ed25519_public_key' }], thresholds: { med_threshold: 2, high_threshold: 2 } }) });
  expect(await unionSignersFromHorizon('https://h/', 'GU', f)).toEqual({ union: 'GU', signers: [{ key: 'GA', weight: 1 }], threshold: 2, high: 2 });
});
