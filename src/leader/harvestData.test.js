jest.mock('../wallet/signer', () => ({}));
jest.mock('../stellar/hooks', () => ({}));
jest.mock('../stellar/soroban', () => ({}));
jest.mock('../stellar/errors', () => ({}));
jest.mock('../plan/api', () => ({}));
import { harvestGroups } from './harvestData';

test('sugarcane and its ratoon are one crop on Harvests, merged by harvest (11 Dec)', () => {
  const shares = { GA: { shares: [
    { crop_key: 'sugarcane_ratoon', crop: 'Sugarcane ratoon', harvest: '2027-03-05', kg: 100, loan: 1, token: 't1' },
    { crop_key: 'sugarcane_plant', crop: 'Sugarcane', harvest: '2027-03-08', kg: 200, loan: 1, token: 't2' },
    { crop_key: 'paddy', crop: 'Paddy', harvest: '2027-03-08', kg: 50, loan: 1, token: 't3' },
  ] } };
  const g = harvestGroups([{ address: 'GA', label: 'A' }], shares, Date.UTC(2026, 11, 11) / 1000);
  const cane = g.find((c) => c.name === 'Sugarcane');
  expect(g).toHaveLength(2);
  expect(cane.crop).toBe('sugarcane_plant');
  expect(cane.groups).toHaveLength(1);
  expect(cane.groups[0].shares.map((s) => s.token).sort()).toEqual(['t1', 't2']);
});

test('an agreement read from the chain alone takes its colour from the catalogue (15 Dec)', () => {
  const shares = { GA: { shares: [
    { crop_key: 'paddy', crop: 'Paddy', harvest: '2027-03-08', kg: 50, loan: 1, token: 't1' },
    { crop_key: 'maize', crop: 'Maize', harvest: '2027-03-08', kg: 50, loan: 1, token: 't2', colour: '#123456' },
  ] } };
  const g = harvestGroups([{ address: 'GA', label: 'A' }], shares, Date.UTC(2026, 11, 11) / 1000, new Set(),
    { paddy: '#00aa00', maize: '#ffcc00' });
  expect(g.find((c) => c.name === 'Paddy').colour).toBe('#00aa00');
  expect(g.find((c) => c.name === 'Maize').colour).toBe('#123456');   // the node's colour first
});
