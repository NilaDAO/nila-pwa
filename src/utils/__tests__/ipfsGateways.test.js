const { TextEncoder, TextDecoder } = require('util');
Object.assign(global, { TextEncoder, TextDecoder });
const { fetchRecordFromIPFS } = require('../ipfsCid.ts');

const body = new TextEncoder().encode('{"land_id":7}');
let hash;
beforeAll(() => {
  hash = `0x${require('crypto').createHash('sha256').update(Buffer.from(body)).digest('hex')}`;
  Object.defineProperty(global, 'crypto', { value: require('crypto').webcrypto, configurable: true });
});
const ok = () => ({ ok: true, status: 200, headers: { get: () => 'application/octet-stream' }, arrayBuffer: async () => body.buffer.slice(0) });

test('own gateway first; the next one when it fails; full URLs kept', async () => {
  global.fetch = jest.fn().mockRejectedValueOnce(new Error('down')).mockResolvedValueOnce(ok());
  expect(await fetchRecordFromIPFS(hash, ['http://localhost:5088', 'gateway.pinata.cloud'])).toEqual({ land_id: 7 });
  expect(global.fetch.mock.calls[0][0]).toMatch(/^http:\/\/localhost:5088\/ipfs\/b/);
  expect(global.fetch.mock.calls[1][0]).toMatch(/^https:\/\/gateway\.pinata\.cloud\/ipfs\/b/);
});

test('bytes that do not match the hash are refused', async () => {
  global.fetch = jest.fn().mockResolvedValue(ok());
  await expect(fetchRecordFromIPFS(`0x${'1'.repeat(64)}`, ['ipfs.nila.land'])).rejects.toThrow(/integrity/);
});
