import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { parcelSides, roadSides } from './sides.js';

const FT_PER_DEGREE = 364000;

/** A parcel at the equator from corners in feet, x to the east and y to the north. */
function parcel(corners) {
  const ring = [...corners, corners[0]];
  return [
    { type: 'Polygon', coordinates: [ring.map(([x, y]) => [x / FT_PER_DEGREE, y / FT_PER_DEGREE])] },
    corners.map(([x, y], index) => ({ index, length_ft: Math.hypot(ring[index + 1][0] - x, ring[index + 1][1] - y) })),
  ];
}

const summary = (sides) => sides.map((s) => `${s.name} ${Math.round(s.lengthFt)}`).sort();

test('a side drawn in two pieces is one side', () => {
  const corners = [[0, 0], [75, 0], [75, 160], [25, 160], [0, 160]];
  assert.deepEqual(summary(parcelSides(...parcel(corners))), ['East side 160', 'North side 75', 'South side 75', 'West side 160']);
});

test('names do not depend on which way the parcel is drawn or where the drawing starts', () => {
  const corners = [[30, 0], [75, 0], [75, 160], [0, 160], [0, 0]];
  const expected = ['East side 160', 'North side 75', 'South side 75', 'West side 160'];
  assert.deepEqual(summary(parcelSides(...parcel(corners))), expected);
  assert.deepEqual(summary(parcelSides(...parcel(corners.toReversed()))), expected);
});

test('a sliver in a straight side does not break it', () => {
  const corners = [[0, 0], [40, 0], [40, 0.5], [75, 0.5], [75, 160], [0, 160]];
  assert.equal(parcelSides(...parcel(corners)).length, 4);
});

test('a round lot still has sides to choose from', () => {
  const corners = Array.from({ length: 36 }, (_, i) => [50 * Math.cos((i * Math.PI) / 18), 50 * Math.sin((i * Math.PI) / 18)]);
  const sides = parcelSides(...parcel(corners));
  assert.ok(sides.length >= 6 && sides.length <= 9, `${sides.length} sides`);
  assert.deepEqual(sides.flatMap((s) => s.edges).sort((a, b) => a - b), corners.map((_, i) => i));
});

test('the sample parcel has four sides, and its road side is the west one', () => {
  const { geometry, ...rest } = JSON.parse(readFileSync(new URL('../../data/raleigh_parcels/1703425523.geojson', import.meta.url)));
  const polygon = geometry ?? rest.features[0].geometry;
  const [x0, y0] = polygon.coordinates[0][0];
  const flat = Math.cos((y0 * Math.PI) / 180);
  const ring = polygon.coordinates[0].map(([x, y]) => [(x - x0) * flat * FT_PER_DEGREE, (y - y0) * FT_PER_DEGREE]);
  const sides = parcelSides(...parcel(ring.slice(0, -1)));
  assert.equal(sides.length, 4);
  assert.deepEqual(roadSides(sides, [6, 7, 8]).map((s) => s.name), ['West side']);
});
