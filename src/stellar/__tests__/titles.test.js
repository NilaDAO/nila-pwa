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
  const readTitle = async () => ({ holder: ME, union: 'GU', record_hash: Uint8Array.from([1, ...new Array(31).fill(0)]) });
  const down = async () => { throw new Error('down'); };
  localStorage.setItem(`nila.titles.${ME}`, JSON.stringify([{ title_id: 7, farm: 'Land 7' }]));
  const l = await loadTitles({ account: ME, indexer: 'http://ix', readTitle, fromNode: down });
  expect(l).toEqual([{ title_id: 7, union: 'GU', record_hash: `0x01${'0'.repeat(62)}`, farm: 'Land 7', shape: null }]);
  global.fetch = jest.fn().mockRejectedValue(new Error('offline'));
  expect(await loadTitles({ account: ME, indexer: 'http://ix', readTitle, fromNode: down })).toEqual(l);
});

test('no indexer: the node list as before', async () => {
  const l = await loadTitles({ account: ME, indexer: '', readTitle: null, fromNode: async () => [{ title_id: 2, farm: 'A', shape: null, record_hash: null }] });
  expect(l[0].farm).toBe('A');
});
