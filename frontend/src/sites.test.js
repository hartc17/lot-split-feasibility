import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyPatch, firstLayout, headline, matchesSearch, mostLots, nextDrawnLabel, nextStep, rulesToCopy, siteCenter, siteStatus, sketch, sortSites, withSplitLines,
} from './sites.js';
import { ZONING_DEFAULTS } from './zoningFields.js';

const RULES = {
  ...ZONING_DEFAULTS, district_code: 'R-6',
  min_lot_area_sqft: '6000', min_lot_width_ft: '50',
  setback_front_ft: '10', setback_side_ft: '5', setback_rear_ft: '20',
};
const RESULTS = { score: { overall: 80 }, scenarios: [{ num_resulting_lots: 2 }, { num_resulting_lots: 3 }] };
const site = (fields = {}) => ({
  label: 'Site', notes: '', selectedEdgeIndices: [], zoningForm: ZONING_DEFAULTS, results: null, loading: false,
  updatedAt: 1, ...fields,
});

test('walks through each step until the site is completed', () => {
  assert.equal(nextStep(site()), 'ROAD_SIDE');
  assert.equal(nextStep(site({ selectedEdgeIndices: [0] })), 'ZONING_RULES');
  assert.equal(nextStep(site({ selectedEdgeIndices: [0], zoningForm: RULES })), 'RUN');
  assert.equal(nextStep(site({ selectedEdgeIndices: [0], zoningForm: RULES, loading: true })), 'WAIT');
  assert.equal(nextStep(site({ results: RESULTS })), null);
  assert.equal(siteStatus(site()), 'IN_PROGRESS');
  assert.equal(siteStatus(site({ results: RESULTS })), 'COMPLETED');
});

test('no layout that fits is 0 lots, and an unchecked site has no number', () => {
  assert.equal(mostLots(site({ results: RESULTS })), 3);
  assert.equal(mostLots(site({ results: { ...RESULTS, scenarios: [] } })), 0);
  assert.equal(mostLots(site()), null);
});

test('the headline is the number of lots, and says when buildings were not checked', () => {
  const lots = (...counts) => counts.map((n) => ({ num_resulting_lots: n }));
  assert.equal(headline({ scenarios: [], not_checked: [] }), 'No split fits');
  assert.equal(headline({ scenarios: lots(2, 2), not_checked: ['WETLANDS'] }), 'Fits 2 lots');
  assert.equal(headline({ scenarios: lots(2, 3), not_checked: ['EXISTING_BUILDINGS'] }), 'Fits up to 3 lots, if vacant');
});

test('results open on the layout with the most lots', () => {
  assert.equal(firstLayout({ scenarios: [2, 5, 5, 2].map((n) => ({ num_resulting_lots: n })) }), 1);
  assert.equal(firstLayout({ scenarios: [] }), 0);
});

test('offers complete rules from other sites once each, latest first', () => {
  const current = site({ id: 'a', zoningForm: RULES });
  const others = [
    site({ id: 'b', zoningForm: RULES, updatedAt: 2 }),
    site({ id: 'c', zoningForm: { ...RULES, district_code: 'R-10' }, updatedAt: 3 }),
    site({ id: 'd', zoningForm: RULES, updatedAt: 4 }),
    site({ id: 'e', updatedAt: 5 }),
  ];
  assert.deepEqual(rulesToCopy([current, ...others], current).map((s) => s.id), ['d', 'c']);
});

test('only changes by the user move the update time', () => {
  assert.equal(applyPatch(site(), { notes: 'Call the owner' }, 9).updatedAt, 9);
  assert.equal(applyPatch(site(), { results: null }, 9).updatedAt, 1);
  assert.equal(applyPatch(site(), { loading: true, footprints: [] }, 9).updatedAt, 1);
});

test('a removed drawing does not lead to two with the same name', () => {
  assert.equal(nextDrawnLabel([]), 'Drawn parcel 1');
  assert.equal(nextDrawnLabel([site({ label: 'Drawn parcel 2' }), site({ label: '12 Main St' })]), 'Drawn parcel 3');
});

test('search looks at the name, notes and district, in any order', () => {
  const s = site({ label: '212 MAYWOOD AVE', notes: 'Corner lot', zoningForm: RULES });
  assert.ok(matchesSearch(s, 'corner maywood'));
  assert.ok(matchesSearch(s, 'r-6'));
  assert.ok(matchesSearch(s, ''));
  assert.ok(!matchesSearch(s, 'maywood drive'));
});

test('sites without a score come last in both directions', () => {
  const low = site({ results: { ...RESULTS, score: { overall: 0 } } });
  const high = site({ results: RESULTS });
  const none = site();
  assert.deepEqual(sortSites([none, high, low], 'score', 'asc'), [low, high, none]);
  assert.deepEqual(sortSites([none, low, high], 'score', 'desc'), [high, low, none]);
});

test('names sort by number, not digit by digit', () => {
  const [a, b] = [site({ label: '9 Oak St' }), site({ label: '10 Oak St' })];
  assert.deepEqual(sortSites([b, a], 'label', 'asc'), [a, b]);
});

test('the center is inside the bounds of the parcel', () => {
  const polygon4326 = { coordinates: [[[-78, 35], [-76, 35], [-76, 36], [-78, 36], [-78, 35]]] };
  assert.deepEqual(siteCenter(site({ polygon4326 })), [-77, 35.5]);
});

test('the sketch keeps the true shape, with north up', () => {
  // At 60 degrees north, a degree of longitude is half as long as one of latitude, so this is a square.
  const ring = [[0, 59.5], [2, 59.5], [2, 60.5], [0, 60.5], [0, 59.5]];
  const west = [[0, 59.5], [1, 59.5], [1, 60.5], [0, 60.5], [0, 59.5]];
  const scenarios = [{ lots: [{ geometry: { coordinates: [west] } }] }];
  const s = site({ polygon4326: { coordinates: [ring] }, results: { ...RESULTS, scenarios }, selectedScenario: 0 });
  const { outline, lots } = sketch(s, 44, 2);
  assert.equal(outline, 'M2 42L42 42L42 2L2 2L2 42Z');
  assert.deepEqual(lots, ['M2 42L22 42L22 2L2 2L2 42Z']);
  assert.deepEqual(sketch(site({ polygon4326: s.polygon4326 }), 44).lots, []);
});

test('a shared request has the split lines drawn now, not those from the check', () => {
  const checked = { zoning: { min_lot_area_sqft: 6000 }, split_lines: ['old'] };
  assert.deepEqual(withSplitLines(checked, [{ id: 'a', geometry4326: 'new' }]), { zoning: checked.zoning, split_lines: ['new'] });
  assert.deepEqual(withSplitLines(checked, []), { zoning: checked.zoning });
});
