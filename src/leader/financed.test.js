import { financedOf, healthOf, issueOf, issueText, outlookOf } from './financed';

const shares = { shares: [
  { token: 'a', crop: 'Paddy', crop_key: 'paddy', kg: 400, zones: ['1'], loan: { left: 20000 } },
  { token: 'b', crop: 'Groundnut', crop_key: 'groundnut', kg: 100, zones: ['2'], loan: null },
] };
const price = (crop) => ({ inrPerKg: { paddy: 22, groundnut: 70 }[crop] || 0 });
const record = {
  zones: [{ zone_id: 1, name: 'North' }, { zone_id: 2 }],
  current_cycle: [{ cluster_id: 1, health: 'stressed', health_summary: 'Below expected', water_advice: 'Irrigate' },
    { cluster_id: 2, health: 'on_track' }],
  cycles: [{ zone_id: 2, projection: { alert: 'stress_signal' } }],
};

test('expected sales below what is owed is hard to repay', () => {
  const fin = financedOf(shares);
  expect(fin.map((x) => x.token)).toEqual(['a']);
  const o = outlookOf(fin, price);
  expect(o.sales).toBe(8800);
  expect(o.ratio).toBeCloseTo(0.44);
  const h = healthOf(record, fin);
  expect(h).toHaveLength(1);
  expect(h[0]).toMatchObject({ name: 'North', issue: true, advice: [['Water', 'Irrigate']] });
  expect(issueOf(o, h)).toBe('repay');
  expect(issueText('repay', o, h)).toBe('Hard to repay: expected sales ₹8,800, ₹20,000 owed.');
});

test('a missing price gives no outlook; the stress signal is a health issue', () => {
  const fin = [{ token: 'c', crop_key: 'okra', kg: 50, zones: ['2'], loan: { left: 1000 } }];
  const o = outlookOf(fin, price);
  expect(o.ratio).toBeNull();
  const h = healthOf(record, fin);
  expect(issueOf(o, h)).toBe('health');
  expect(issueText('health', o, h)).toBe('Crop health: Area 2 off its crop curve.');
});
