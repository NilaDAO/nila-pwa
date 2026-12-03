import { decodeGeohash } from './geohash';

test('a geohash decodes to its middle', () => {
  const at = decodeGeohash('tf05sf');   // the union's nila.geo on mainnet (3 Dec)
  expect(at.lat).toBeCloseTo(11.879, 3);
  expect(at.lng).toBeCloseTo(78.964, 3);
});

test('an invalid geohash gives null', () => {
  expect(decodeGeohash('')).toBeNull();
  expect(decodeGeohash('tf0a')).toBeNull();   // a is not in the alphabet
});
