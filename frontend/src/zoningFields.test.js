import assert from 'node:assert/strict';
import test from 'node:test';
import { FIELDS, ZONING_DEFAULTS, describeOtherRules, formatRule, getErrors, isZoningComplete, parseForm } from './zoningFields.js';

const COMPLETE = {
  ...ZONING_DEFAULTS,
  min_lot_area_sqft: '6000', min_lot_width_ft: '50',
  setback_front_ft: '10', setback_side_ft: '5', setback_rear_ft: '20',
};

test('reads thousands separators the way zoning codes write them', () => {
  const form = { ...COMPLETE, min_lot_area_sqft: '43,560' };
  assert.equal(isZoningComplete(form), true);
  assert.equal(parseForm(form).min_lot_area_sqft, 43560);
});

test('refuses text that only starts with a number', () => {
  for (const text of ['6000 sq ft', '1/2 acre', '7,5', 'abc']) {
    assert.equal(getErrors({ ...COMPLETE, min_lot_area_sqft: text }).min_lot_area_sqft, 'Enter a number', text);
  }
});

test('refuses a part of a lot in the hearing limit', () => {
  assert.ok(getErrors({ ...COMPLETE, minor_subdivision_threshold: '3.5' }).minor_subdivision_threshold);
});

test('an empty optional field falls back to its default', () => {
  const form = { ...COMPLETE, allows_flag_lots: true, flag_lot_min_access_strip_ft: '', minor_subdivision_threshold: '' };
  assert.equal(isZoningComplete(form), true);
  assert.equal(parseForm(form).flag_lot_min_access_strip_ft, 20);
  assert.equal(parseForm(form).minor_subdivision_threshold, 4);
});

test('no lot depth or density means there is no such rule', () => {
  assert.equal(parseForm(COMPLETE).min_lot_depth_ft, null);
  assert.equal(parseForm(COMPLETE).max_density_units_per_acre, null);
  assert.equal(parseForm({ ...COMPLETE, min_lot_depth_ft: '100' }).min_lot_depth_ft, 100);
  assert.ok(getErrors({ ...COMPLETE, min_lot_depth_ft: '0' }).min_lot_depth_ft);
});

test('a report shows a dash for a rule that was not set', () => {
  const show = (key, value) => formatRule(FIELDS.find((f) => f.key === key), value);
  // The API sends null, and reports saved before a rule existed have nothing at all.
  for (const missing of [null, undefined, '']) {
    assert.equal(show('min_lot_depth_ft', missing), '-');
    assert.equal(show('max_density_units_per_acre', missing), '-');
  }
  assert.equal(show('min_lot_depth_ft', 80), '80 ft');
  assert.equal(show('allows_flag_lots', false), 'No');
});

test('the folded rules say what is assumed', () => {
  assert.equal(describeOtherRules(COMPLETE), 'Staff can approve up to 4 lots, every lot must touch a public road, no flag lots');
  assert.match(describeOtherRules({ ...COMPLETE, allows_flag_lots: true }), /flag lots allowed with a 20 ft driveway/);
  assert.match(describeOtherRules({ ...COMPLETE, max_density_units_per_acre: '1' }), /at most 1 home per acre$/);
});
