import { decodePolyline, direction, fmtDistance, fmtDuration, inField, insidePoint, metres, nearestEdge } from '../walk';

const LAT = 11.7; const LNG = 78.9; const D = 0.001;   // ~110 m
const sq = (x, y, w) => ({ type: 'Polygon', coordinates: [[[x, y], [x + w, y], [x + w, y + w], [x, y + w], [x, y]]] });

test('in the field, and the nearest edge from outside', () => {
  const f = sq(LNG, LAT, D);
  expect(inField({ lat: LAT + D / 2, lng: LNG + D / 2 }, f)).toBe(true);
  const e = nearestEdge({ lat: LAT + D / 2, lng: LNG - D / 2 }, f);         // ~55 m west of the field
  expect(e.lng).toBeCloseTo(LNG, 6);
  expect(e.m).toBeGreaterThan(50); expect(e.m).toBeLessThan(60);
  expect(nearestEdge({ lat: LAT + D / 2, lng: LNG + D / 2 }, f).m).toBe(0);
});

test('a point inside an L-shaped field, where its centre is outside', () => {
  const L = { type: 'Polygon', coordinates: [[[0, 0], [3, 0], [3, 1], [1, 1], [1, 3], [0, 3], [0, 0]]] };
  expect(inField(insidePoint(L), L)).toBe(true);
});

test('direction, distance and duration in words', () => {
  expect(direction({ lat: LAT, lng: LNG }, { lat: LAT + D, lng: LNG + D })).toBe('north-east');
  expect(direction({ lat: LAT, lng: LNG }, { lat: LAT - D, lng: LNG })).toBe('south');
  expect(Math.round(metres({ lat: LAT, lng: LNG }, { lat: LAT + D, lng: LNG }))).toBe(111);
  expect(fmtDistance(180)).toBe('180 m'); expect(fmtDistance(6240)).toBe('6.2 km');
  expect(fmtDuration(840)).toBe('14 min'); expect(fmtDuration(4800)).toBe('1 h 20 min');
});

test("Google's encoded polyline", () => {
  expect(decodePolyline('_p~iF~ps|U_ulLnnqC_mqNvxq`@')).toEqual([
    { lat: 38.5, lng: -120.2 }, { lat: 40.7, lng: -120.95 }, { lat: 43.252, lng: -126.453 }]);
});
