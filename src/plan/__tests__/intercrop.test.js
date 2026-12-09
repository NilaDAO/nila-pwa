import { interWhy, splitInter, withInter } from '../intercrop';
import { fill, toChanges } from '../yearRow';

const cat = {
  groundnut: { name: 'Groundnut', days: 110, sow_months: [6, 7, 10, 11, 12, 1, 2] },
  black_gram: { name: 'Black gram', days: 75, sow_months: [6, 7, 9, 10, 11, 12, 1, 2] },
  paddy: { name: 'Paddy', days: 130, sow_months: [6, 7, 8, 9, 10, 11, 12, 1] },
  sugarcane_ratoon: { name: 'Ratoon', days: 330, sow_months: [1], after: ['sugarcane_plant'], whole_year: true },
};

test('the rules, as the node (9 Dec)', () => {
  expect(interWhy('groundnut', 'black_gram', cat, 12)).toBeNull();
  expect(interWhy('black_gram', 'groundnut', cat, 12)).toBe('Longer than black gram');
  expect(interWhy('paddy', 'black_gram', cat, 12)).toBe('Not with paddy');
  expect(interWhy('groundnut', 'sugarcane_ratoon', cat, 12)).toBe('Not an intercrop');
  expect(interWhy('groundnut', 'black_gram', cat, 8)).toBe('Not sown then');
});

test('the key carries the intercrop and the row places the base crop', () => {
  expect(splitInter('groundnut&black_gram')).toEqual(['groundnut', 'black_gram']);
  expect(withInter('groundnut&black_gram', null)).toBe('groundnut');
  const seasons = [{ slot: 'S1', start: '2026-10-01' }, { slot: 'S2', start: '2027-03-01' }, { slot: 'S3', start: '2027-06-01' }];
  const { bars, dropped } = fill(['groundnut&black_gram'], { seasons, cat });
  expect(dropped).toEqual([]);
  expect(bars[0]).toMatchObject({ key: 'groundnut&black_gram', inter: 'black_gram', slot: 'S1' });
  expect(toChanges(bars, seasons).S1).toBe('groundnut&black_gram');
});

test('an intercrop is a money row of its own (9 Dec, two agreements)', () => {
  const { withInterRows } = require('../intercrop');
  const rows = withInterRows([{ crop: 'sugarcane_plant', zone: 'z1', finance: { cash: 100 },
    intercrop: { crop: 'groundnut', name: 'Groundnut', finance: { cash: 20, due: '2027-05-01' } } }, { crop: 'maize', finance: { cash: 5 } }]);
  expect(rows.map((r) => r.crop)).toEqual(['sugarcane_plant', 'groundnut', 'maize']);
  expect(rows[1]).toMatchObject({ intercropOf: 'sugarcane_plant', zone: 'z1', finance: { cash: 20 } });
});
