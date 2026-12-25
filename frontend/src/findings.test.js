import assert from 'node:assert/strict';
import test from 'node:test';
import { floodFinding, headlineProblems, layoutFindings, margin } from './findings.js';

const scenario = (fields = {}) => ({
  requires_variance: false, requires_rezone: false, requires_flag_lot_provision: false,
  subdivision_review_tier: 'ADMINISTRATIVE_MINOR', risk_flags: [], ...fields,
});
const titles = (findings) => findings.map((f) => f.title);

test('a clean split is clear on every check', () => {
  const findings = layoutFindings(scenario(), ['WETLANDS']);
  assert.deepEqual(titles(findings), ['Zoning rules', 'Approval', 'Existing buildings']);
  assert.ok(findings.every((f) => f.isClear));
});

test('buildings that were not checked are never listed as checked', () => {
  assert.ok(!titles(layoutFindings(scenario(), ['EXISTING_BUILDINGS'])).includes('Existing buildings'));
});

test('a variance, a hearing and other risks are not clear', () => {
  const findings = layoutFindings(scenario({
    requires_variance: true, subdivision_review_tier: 'PLANNING_COMMISSION_MAJOR',
    risk_flags: [{ category: 'STEEP_SLOPE', message: 'Steep.' }, { category: 'FLOOD_ZONE_EXPOSURE', message: 'Wet.' }],
  }), ['EXISTING_BUILDINGS']);
  assert.deepEqual(findings.map((f) => f.isClear), [false, false, false]);
  assert.match(findings[0].detail, /needs a variance/);
  assert.equal(findings[2].detail, 'Steep.');
});

test('separates flood zones on the parcel from those nearby, worst first', () => {
  const zones = [
    { risk: 'HIGH', parcel_pct: 0.05 }, { risk: 'HIGH', parcel_pct: 0.02 },
    { risk: 'MODERATE', parcel_pct: 0 }, { risk: 'FLOODWAY', parcel_pct: 0.5 },
  ];
  const { onParcel, nearby } = floodFinding(zones, ['FLOODWAY', 'HIGH', 'MODERATE'], []);
  assert.deepEqual(onParcel.map((z) => [z.risk, Math.round(z.share * 100)]), [['FLOODWAY', 50], ['HIGH', 7]]);
  assert.deepEqual(nearby.map((z) => z.risk), ['MODERATE']);
});

test('the worst flooding comes first among the problems, and a clean split has none', () => {
  const dry = floodFinding([{ risk: 'HIGH', parcel_pct: 0 }], ['FLOODWAY', 'HIGH'], []);
  assert.deepEqual(headlineProblems(layoutFindings(scenario(), []), dry), []);
  const wet = floodFinding([{ risk: 'HIGH', parcel_pct: 0.004 }, { risk: 'FLOODWAY', parcel_pct: 0.87 }], ['FLOODWAY', 'HIGH'], []);
  const problems = headlineProblems(layoutFindings(scenario({ subdivision_review_tier: 'PLANNING_COMMISSION_MAJOR' }), []), wet);
  assert.match(problems[0], /^87% of the parcel is in a FEMA floodway/);
  assert.match(problems[1], /^Under 1% of the parcel is in a high-risk/);
  assert.match(problems[2], /public hearing/);
});

test('says how far a lot is from the minimum', () => {
  assert.equal(margin(7296, 6000), '1,296 to spare');
  assert.equal(margin(4800.4, 6000), '1,200 short');
  assert.equal(margin(50.2, 50), 'just enough');
});
