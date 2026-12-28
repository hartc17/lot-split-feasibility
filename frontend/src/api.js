import { snakeToTitle } from './config';
import { parseForm } from './zoningFields';

// Invalid form values come back as a list with one entry per field.
function errorMessage(detail) {
  if (!Array.isArray(detail)) return detail;
  return detail.map((e) => `${snakeToTitle(String(e.loc.at(-1)))}: ${e.msg}`).join('. ');
}

async function handleResponse(res) {
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(errorMessage(err.detail) || res.statusText);
  }
  return res.json();
}

export async function parseFile(file) {
  const name = file.name.toLowerCase();

  if (name.endsWith('.geojson') || name.endsWith('.json')) {
    let geojson;
    try {
      geojson = JSON.parse(await file.text());
    } catch {
      throw new Error('This is not a valid GeoJSON file.');
    }
    return parseGeojson(geojson);
  }

  if (name.endsWith('.kml')) {
    const fd = new FormData();
    fd.append('file', file);
    return handleResponse(await fetch('/v1/parse/kml', { method: 'POST', body: fd }));
  }

  if (name.endsWith('.zip')) {
    const fd = new FormData();
    fd.append('file', file);
    return handleResponse(await fetch('/v1/parse/shapefile', { method: 'POST', body: fd }));
  }

  throw new Error('Unsupported file type. Use .geojson, .kml, or .zip (shapefile).');
}

export async function parseGeojson(geojson) {
  return handleResponse(
    await fetch('/v1/parse/geojson', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(geojson),
    }),
  );
}

export async function lookupParcel(lon, lat) {
  return handleResponse(
    await fetch('/v1/parcels/lookup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lon, lat }),
    }),
  );
}

export async function fetchBuildings(polygon4326) {
  return handleResponse(
    await fetch('/v1/buildings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ polygon: polygon4326 }),
    }),
  );
}

export async function lookUpZoning(polygon4326) {
  return handleResponse(
    await fetch('/v1/zoning/lookup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ polygon: polygon4326 }),
    }),
  );
}

export function feasibilityRequest({ geometry, frontageEdgeIndices, zoning, splitLines, footprints, zoningContext }) {
  return {
    geometry,
    frontage_edge_indices: frontageEdgeIndices,
    zoning,
    ...(splitLines.length ? { split_lines: splitLines } : {}),
    // An empty list means "checked, none found"; omitting it means "not checked".
    ...(footprints ? { existing_footprints: footprints } : {}),
    ...(zoningContext ? { zoning_context: zoningContext } : {}),
  };
}

export async function runFeasibility(request) {
  return handleResponse(
    await fetch('/v1/feasibility', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
    }),
  );
}

export async function createReport(label, request) {
  return handleResponse(
    await fetch('/v1/reports', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...request, label: label.slice(0, 100) }),
    }),
  );
}

export async function fetchReport(id) {
  return handleResponse(await fetch(`/v1/reports/${encodeURIComponent(id)}`));
}

export async function computeSplit(geometry, frontageEdgeIndices, zoningForm, splitLines, footprints = null) {
  return handleResponse(
    await fetch('/v1/split/compute', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        geometry,
        frontage_edge_indices: frontageEdgeIndices,
        zoning: parseForm(zoningForm),
        split_lines: splitLines,
        ...(footprints ? { existing_footprints: footprints } : {}),
      }),
    }),
  );
}
