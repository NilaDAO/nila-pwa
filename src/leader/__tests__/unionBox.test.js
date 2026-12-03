import { unionBox } from '../landBox';

// A square property of ~100 m at (lat, lng).
const at = (lat, lng) => ({ places: [{ geometry: { type: 'Polygon', coordinates: [[[lng, lat], [lng + 0.001, lat], [lng + 0.001, lat + 0.001], [lng, lat + 0.001], [lng, lat]]] } }] });
const village = (lat, lng, n) => Array.from({ length: n }, (_, i) => at(lat + i * 0.002, lng));

test('a lone stray far away does not widen the box', () => {
  const box = unionBox([...village(11.87, 78.96, 10), at(11.97, 78.96)]);   // ~11 km north
  expect(box.north).toBeLessThan(11.9);
});

test('a second cluster large enough is covered too', () => {
  const box = unionBox([...village(11.87, 78.96, 10), ...village(11.97, 78.96, 3)]);
  expect(box.north).toBeGreaterThan(11.97);
});

test('no land gives no box', () => {
  expect(unionBox([{ places: [] }])).toBeNull();
});
