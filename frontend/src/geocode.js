/** Finds places in the United States by name or address. */

const STARTS_WITH_HOUSE_NUMBER = /^\s*\d+\s+\S/;

export const NOTES = {
  none:        'Nothing found. Try the street and city only.',
  approximate: 'The first result is estimated from the street\'s address range, so the lot may be some houses away.',
  noHouse:     'That house number was not found. Pick the closest match, then find the lot by eye.',
};

async function searchOpenStreetMap(query, signal) {
  const params = new URLSearchParams({
    format: 'json', addressdetails: 1, countrycodes: 'us', limit: 5, q: query,
  });
  const res = await fetch(`https://nominatim.openstreetmap.org/search?${params}`, { signal });
  if (!res.ok) throw new Error(res.statusText);
  return (await res.json()).map((item) => {
    const [south, north, west, east] = item.boundingbox.map(Number);
    return {
      id: `osm-${item.place_id}`,
      label: item.display_name,
      lon: Number(item.lon),
      lat: Number(item.lat),
      // A whole street is too long to be a useful view of one lot.
      extent: item.class === 'highway' ? null : [west, south, east, north],
      isHouse: !!item.address?.house_number,
      approximate: false,
    };
  });
}

async function searchCensus(address, signal) {
  const res = await fetch('/v1/geocode', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ address }),
    signal,
  });
  if (!res.ok) throw new Error(res.statusText);
  return (await res.json()).matches.map(({ label, lon, lat }) => ({
    id: `census-${label}`, label, lon, lat, extent: null, isHouse: true, approximate: true,
  }));
}

/**
 * Asks OpenStreetMap first, because it places a house exactly when it knows it.
 * The Census knows more house numbers, but only roughly where they are.
 * Throws when no service answered.
 */
export async function findPlaces(query, signal) {
  const address = query.trim();
  const wantsHouse = STARTS_WITH_HOUSE_NUMBER.test(address);
  const [osm] = await Promise.allSettled([searchOpenStreetMap(address, signal)]);
  const known = osm.value ?? [];

  if (!wantsHouse || known.some((p) => p.isHouse)) {
    if (osm.reason) throw osm.reason;
    return { places: known, note: known.length ? null : NOTES.none };
  }

  const [census] = await Promise.allSettled([searchCensus(address, signal)]);
  if (osm.reason && census.reason) throw osm.reason;
  const estimated = census.value ?? [];
  const places = [...estimated, ...known];
  const note = estimated.length ? NOTES.approximate : known.length ? NOTES.noHouse : NOTES.none;
  return { places, note };
}
