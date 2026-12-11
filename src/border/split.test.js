import { cutLine } from './split';

test('the cut line halves the area (11 Dec)', () => {
  const sq = { type: 'Polygon', coordinates: [[[0, 0], [4, 0], [4, 2], [0, 2], [0, 0]]] };
  expect(cutLine(sq, 'v')[0][0]).toBeCloseTo(2, 6);
  expect(cutLine(sq, 'h')[0][1]).toBeCloseTo(1, 6);
  expect(cutLine(sq, 'x')).toBeNull();
});
