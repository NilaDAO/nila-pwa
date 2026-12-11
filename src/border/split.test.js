import { cutLine } from './split';

const near = (a, b) => expect(Math.abs(a - b)).toBeLessThan(1e-6);

test('the cut line halves a field along its own axis (11 Dec)', () => {
  // A 4 × 2 box on the equator (no scaling): Across is square to the long side, Lengthwise along it.
  const sq = { type: 'Polygon', coordinates: [[[0, 0], [4, 0], [4, 2], [0, 2], [0, 0]]] };
  const across = cutLine(sq, 'h');
  near(across[0][0], 2); near(across[1][0], 2);
  const along = cutLine(sq, 'v');
  near(along[0][1], 1); near(along[1][1], 1);
  expect(cutLine(sq, 'x')).toBeNull();
});

test('a tilted field is cut square to its long side, through its middle', () => {
  // The same 4 × 2 box turned 30°: Across runs at 120°, through the centre.
  const t = Math.PI / 6; const r = ([x, y]) => [x * Math.cos(t) - y * Math.sin(t), x * Math.sin(t) + y * Math.cos(t)];
  const g = { type: 'Polygon', coordinates: [[[0, 0], [4, 0], [4, 2], [0, 2], [0, 0]].map(r)] };
  const [[x1, y1], [x2, y2]] = cutLine(g, 'h');
  const ang = Math.atan2(y2 - y1, x2 - x1);
  near(Math.abs(Math.cos(ang - (t + Math.PI / 2))), 1);
  const [cx, cy] = r([2, 1]);
  near(((cx - x1) * (y2 - y1) - (cy - y1) * (x2 - x1)), 0);
});
