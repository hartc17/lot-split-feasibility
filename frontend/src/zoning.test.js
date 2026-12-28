import assert from 'node:assert/strict';
import { test } from 'node:test';
import { changedRules, fillRules, zoningWarnings } from './zoning.js';
import { ZONING_DEFAULTS, isZoningComplete, parseForm } from './zoningFields.js';

const district = (label, conditional = false) => ({ code: label, label, conditional });
const R6 = {
  place: 'Raleigh',
  districts: [district('R-6')],
  fully_covered: true,
  overlays: [],
  rules_apply: true,
  rules: {
    values: {
      min_lot_area_sqft: 6000, min_lot_width_ft: 50, setback_front_ft: 10, setback_side_ft: 5, setback_rear_ft: 20,
      requires_public_road_frontage: true, allows_flag_lots: false, minor_subdivision_threshold: 6,
      min_lot_depth_ft: 80, max_density_units_per_acre: null,
    },
  },
};
const R4 = { ...R6, districts: [district('R-4')], rules: { values: { ...R6.rules.values, min_lot_area_sqft: 10000 } } };
const OVERLAY = { name: 'Conservation: King Charles', effect: 'Own lot size.', url: 'https://x', changes_rules: true };

test('an empty form is filled in and ready to check', () => {
  const { form } = fillRules(ZONING_DEFAULTS, R6);
  assert.equal(isZoningComplete(form), true);
  assert.equal(form.district_code, 'R-6');
  assert.equal(form.minor_subdivision_threshold, '6');
  assert.equal(form.min_lot_depth_ft, '80');
  assert.equal(form.max_density_units_per_acre, '');
  assert.deepEqual(changedRules(parseForm(form), R6), []);
});

test('what the user typed is never replaced', () => {
  const { form, filled } = fillRules({ ...ZONING_DEFAULTS, min_lot_area_sqft: '7,500' }, R6);
  assert.equal(form.min_lot_area_sqft, '7,500');
  assert.equal('min_lot_area_sqft' in filled, false);
  assert.deepEqual(changedRules(parseForm(form), R6), ['Area']);
});

test('a density limit the code does not have counts as a change', () => {
  const { form } = fillRules(ZONING_DEFAULTS, R6);
  assert.deepEqual(changedRules(parseForm({ ...form, max_density_units_per_acre: '4', min_lot_depth_ft: '' }), R6), ['Depth', 'Most homes per acre']);
});

test('a new shape in another district updates only what was filled in', () => {
  const first = fillRules(ZONING_DEFAULTS, R6);
  const edited = { ...first.form, setback_rear_ft: '25' };
  const { form } = fillRules(edited, R4, first.filled);
  assert.deepEqual([form.district_code, form.min_lot_area_sqft, form.setback_rear_ft], ['R-4', '10000', '25']);
});

test('old rules are cleared when the new place has none', () => {
  const first = fillRules(ZONING_DEFAULTS, R6);
  assert.deepEqual(fillRules(first.form, null, first.filled).form, ZONING_DEFAULTS);
});

test('rules that may not apply are not filled in', () => {
  const { form } = fillRules(ZONING_DEFAULTS, { ...R4, overlays: [OVERLAY], rules_apply: false });
  assert.equal(form.district_code, 'R-4');
  assert.equal(form.min_lot_area_sqft, '');
});

test('warnings name every reason for doubt', () => {
  assert.deepEqual(zoningWarnings(null), []);
  assert.deepEqual(zoningWarnings(R6), []);
  const texts = zoningWarnings({
    ...R4, overlays: [OVERLAY], districts: [district('R-4'), district('OX-3-CU', true)], fully_covered: false,
  }).map((w) => w.text);
  assert.equal(texts.length, 4);
  assert.match(texts[0], /King Charles/);
  assert.match(texts[1], /2 zoning districts: R-4 and OX-3-CU/);
});
