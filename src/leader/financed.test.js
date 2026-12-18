import { financedOf, healthOf, issueOf, issueText, outlookOf, sowOf } from './financed';

const shares = { shares: [
  { token: 'a', crop: 'Paddy', crop_key: 'paddy', kg: 400, zones: ['1'], loan: { left: 20000 } },
  { token: 'b', crop: 'Groundnut', crop_key: 'groundnut', kg: 100, zones: ['2'], loan: null },
] };
const price = (crop) => ({ inrPerKg: { paddy: 22, groundnut: 70 }[crop] || 0 });
const record = {
  zones: [{ zone_id: 1, name: 'North' }, { zone_id: 2 }],
  current_cycle: [{ cluster_id: 1, crop_type: 'paddy', sos: '2026-10-10', health: 'stressed', health_summary: 'Below expected', water_advice: 'Irrigate' },
    { cluster_id: 2, crop_type: 'okra', sos: '2026-11-01', health: 'on_track' }],
  cycles: [{ zone_id: 2, projection: { alert: 'stress_signal' } }],
};

test('expected sales below what is owed is hard to repay', () => {
  const fin = financedOf(shares);
  expect(fin.map((x) => x.token)).toEqual(['a']);
  const o = outlookOf(fin, price);
  expect(o.sales).toBe(8800);
  expect(o.ratio).toBeCloseTo(0.44);
  const h = healthOf(record, fin.map((x) => ({ ...x, sow: '2026-10-01' })));
  expect(h).toHaveLength(1);
  expect(h[0]).toMatchObject({ name: 'North', issue: true, advice: [['Water', 'Irrigate']] });
  expect(issueOf(o, h)).toBe('repay');
  expect(issueText('repay', o, h)).toBe('Hard to repay: expected sales ₹8,800, ₹20,000 owed.');
});

test('a missing price gives no outlook; the stress signal is a health issue', () => {
  const fin = [{ token: 'c', crop: 'okra', crop_key: 'okra', kg: 50, zones: ['2'], sow: '2026-11-15', loan: { left: 1000 } }];
  const o = outlookOf(fin, price);
  expect(o.ratio).toBeNull();
  const h = healthOf(record, fin);
  expect(issueOf(o, h)).toBe('health');
  expect(issueText('health', o, h)).toBe('Crop health: Area 2 off its crop curve.');
});

test('the satellite seeing another crop or another sowing date is not checked', () => {
  const h = healthOf(record, [{ zones: ['1'], crop: 'sugarcane', sow: '2026-10-10' }, { zones: ['2'], crop: 'okra', sow: '2026-12-31' }]);
  expect(h.map((x) => [x.matched, x.issue, x.advice.length])).toEqual([[false, false, 0], [false, false, 0]]);
});

test('the sowing day comes from the token id', () => {
  const t = (BigInt(1793491200) << 172n) | (100n << 224n);
  expect(sowOf(t.toString())).toBe('2026-11-01');
});
