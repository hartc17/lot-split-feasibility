import assert from 'node:assert/strict';
import test, { afterEach, mock } from 'node:test';
import { NOTES, findPlaces, isSameAddress } from './geocode.js';

const osmPlace = (extra) => ({
  place_id: 1, display_name: 'Green Street, Raleigh', lon: '-78.6', lat: '35.7',
  boundingbox: ['35.6', '35.8', '-78.7', '-78.5'], class: 'highway', address: {}, ...extra,
});
const HOUSE = osmPlace({ class: 'building', address: { house_number: '1208' } });
const CENSUS = { matches: [{ label: '1208 GREEN ST', lon: -78.61, lat: 35.71 }] };

/** Answers each service with a body, or fails it when the body is null. */
function services({ osm, census }) {
  const fetchMock = mock.method(globalThis, 'fetch', async (url) => {
    const body = url.startsWith('/v1/geocode') ? census : osm;
    return { ok: body !== null, statusText: 'down', json: async () => body };
  });
  return () => fetchMock.mock.calls.map((c) => (c.arguments[0].startsWith('/v1') ? 'census' : 'osm'));
}

afterEach(() => mock.restoreAll());

test('an exact house is used without asking the Census', async () => {
  const asked = services({ osm: [HOUSE], census: CENSUS });
  const { places, note } = await findPlaces('1208 Green St, Raleigh');
  assert.deepEqual(asked(), ['osm']);
  assert.equal(places[0].approximate, false);
  assert.deepEqual(places[0].extent, [-78.7, 35.6, -78.5, 35.8]);
  assert.equal(note, null);
});

test('a house missing from OpenStreetMap comes from the Census, marked approximate', async () => {
  services({ osm: [osmPlace()], census: CENSUS });
  const { places, note } = await findPlaces('1208 Green St, Raleigh');
  assert.deepEqual(places.map((p) => p.approximate), [true, false]);
  assert.equal(note, NOTES.approximate);
});

test('only a parcel with the searched house number is the same address', async () => {
  services({ osm: [HOUSE], census: null });
  const [place] = (await findPlaces('1208 Green St, Raleigh')).places;
  assert.equal(isSameAddress(place, { address: '1208 GREEN ST' }), true);
  assert.equal(isSameAddress(place, { address: '1230 GREEN ST' }), false);
  assert.equal(isSameAddress(place, { address: null }), false);
  assert.equal(isSameAddress({ houseNumber: null }, { address: null }), false);
});

test('a place name does not go to the Census', async () => {
  const asked = services({ osm: [], census: CENSUS });
  assert.equal((await findPlaces('Raleigh, NC')).note, NOTES.none);
  assert.deepEqual(asked(), ['osm']);
});

test('one service being down still gives the other one\'s results', async () => {
  services({ osm: null, census: CENSUS });
  assert.equal((await findPlaces('1208 Green St')).places.length, 1);
  mock.restoreAll();
  services({ osm: [osmPlace()], census: null });
  assert.equal((await findPlaces('1208 Green St')).note, NOTES.noHouse);
});

test('fails when nothing answered', async () => {
  services({ osm: null, census: null });
  await assert.rejects(findPlaces('1208 Green St'));
  await assert.rejects(findPlaces('Raleigh'));
});
