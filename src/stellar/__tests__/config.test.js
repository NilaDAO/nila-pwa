// The app starts without the node (18 Dec): the Stellar config from the node, else the phone's copy, else the shipped file.
import { getStellarConfig, keptStellarConfig } from '../api';

const CFG = { network: 'mainnet', contracts: { account_deployer: 'C1' } };
const json = (body, ok = true) => Promise.resolve({ ok, status: ok ? 200 : 502, json: async () => body });

beforeEach(() => { localStorage.clear(); global.fetch = jest.fn(); });

test('the node answers: used and kept on the phone', async () => {
  fetch.mockReturnValueOnce(json(CFG));
  expect(await getStellarConfig()).toEqual(CFG);
  expect(keptStellarConfig()).toEqual(CFG);
});

test('the node is down: the phone keeps the last answer', async () => {
  fetch.mockReturnValueOnce(json(CFG));
  await getStellarConfig();
  fetch.mockRejectedValueOnce(new Error('down'));
  expect(await getStellarConfig()).toEqual(CFG);
});

test('the node is down on a new phone: the shipped file', async () => {
  fetch.mockRejectedValueOnce(new Error('down')).mockReturnValueOnce(json(CFG));
  expect(await getStellarConfig()).toEqual(CFG);
  expect(fetch.mock.calls[1][0]).toMatch(/stellar-config\.json$/);
});

test('nothing anywhere: the node\'s error', async () => {
  fetch.mockRejectedValueOnce(new Error('down')).mockReturnValueOnce(json({}, false));
  await expect(getStellarConfig()).rejects.toThrow('down');
});
