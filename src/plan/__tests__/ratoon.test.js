import { fill, iso, rowOf, whyNoRoom } from '../yearRow';

// Sugarcane ratoon (29 Nov, executive decision): only straight after sugarcane, any month, at most two in a row.
const seasons = [{ slot: 'S1', start: '2026-10-01' }, { slot: 'S2', start: '2027-03-01' }, { slot: 'S3', start: '2027-06-01' }];
const ALL = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const cat = {
  sugarcane_plant: { name: 'Sugarcane', days: 360, sow_months: [12, 1, 2], whole_year: true },
  sugarcane_ratoon: { name: 'Sugarcane ratoon', days: 330, sow_months: ALL, whole_year: true,
    after: ['sugarcane_plant', 'sugarcane_ratoon'], max_ratoons: 2 },
  black_gram: { name: 'Black gram', days: 75, sow_months: [10, 11, 12, 2, 3, 6, 7] },
};
const opts = (o) => ({ seasons, cat, ...o });

test('the ratoon follows the standing cane on its harvest day, in March', () => {
  const { bars, dropped } = fill(['sugarcane_ratoon'], opts({ free0: '2027-03-10', prev0: 'sugarcane_plant' }));
  expect(dropped).toEqual([]);
  expect(bars[0].slot).toBe('S2');
  expect(iso(bars[0].sow)).toBe('2027-03-10');
});

test('a new planting in March is still refused (Dec–Feb only)', () => {
  expect(fill(['sugarcane_plant'], opts({ free0: '2027-03-10', prev0: 'sugarcane_plant' })).dropped).toEqual(['sugarcane_plant']);
});

test('no ratoon without cane before it', () => {
  const o = opts({ free0: '2027-01-20', prev0: 'black_gram' });
  expect(fill(['sugarcane_ratoon'], o).dropped).toEqual(['sugarcane_ratoon']);
  expect(whyNoRoom('sugarcane_ratoon', [], o)).toBe('Follows sugarcane only');
  // nor after a crop of her own on the row
  expect(whyNoRoom('sugarcane_ratoon', ['black_gram'], opts({}))).toBe('Follows sugarcane only');
});

test('at most two ratoons in a row', () => {
  const o = opts({ free0: '2027-03-10', prev0: 'sugarcane_ratoon', ratoons0: 2 });
  expect(whyNoRoom('sugarcane_ratoon', [], o)).toBe('Ratooned 2 times: plant new cane');
  expect(fill(['sugarcane_ratoon'], opts({ free0: '2027-03-10', prev0: 'sugarcane_ratoon', ratoons0: 1 })).dropped).toEqual([]);
});

test('the stubble does not wait: more than a month after the harvest it is refused', () => {
  const o = opts({ free0: '2026-06-10', prev0: 'sugarcane_plant' });   // harvested in June, the year row starts in October
  expect(fill(['sugarcane_ratoon'], o).dropped).toEqual(['sugarcane_ratoon']);
  expect(whyNoRoom('sugarcane_ratoon', [], o)).toBe('Starts within a month of the sugarcane harvest');
});

test('the plan row reads the crop before: standing cane, else the plan\'s before', () => {
  const standing = { plan: { standing: [{ zone: 'z1', crop: 'sugarcane_plant', until: '2027-03-10' }], seasons: [],
    before: { z1: { crop: 'sugarcane_plant', ratoons: 0 } } } };
  expect(rowOf(standing, 'z1')).toMatchObject({ free0: '2027-03-10', prev0: 'sugarcane_plant', ratoons0: 0 });
  const ratooned = { plan: { seasons: [], before: { z1: { crop: 'sugarcane_ratoon', ratoons: 2 } } } };
  expect(rowOf(ratooned, 'z1')).toMatchObject({ prev0: 'sugarcane_ratoon', ratoons0: 2 });
});
