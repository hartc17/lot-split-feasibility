import { useState, useCallback, useEffect } from 'react';

// Rename this when the shape of a parcel changes, so old saved work is dropped instead of misread.
const STORAGE_KEY = 'parcels-1';

function loadSaved() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(STORAGE_KEY));
    // Requests that were running when the page closed never finish.
    return saved && {
      ...saved,
      parcels: saved.parcels.map((p) => ({ ...p, loading: false, splitSectionsLoading: false })),
    };
  } catch {
    return null;
  }
}

function save(work) {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(work));
  } catch {
    // Storage can be full or blocked. The app works without it.
  }
}

/**
 * Manages the collection of parcels in the workspace.
 *
 * Each parcel carries its own polygon, edges, edge selection, zoning form
 * values, and feasibility results. One parcel is "active" at a time; the
 * sidebar operates on the active parcel. The work survives a refresh of the
 * same browser tab.
 *
 * @param {object} defaultZoningForm  Initial zoning form values for new parcels.
 *   Pass ZONING_DEFAULTS from ZoningPanel so new parcels start with sensible values.
 */
export function useParcels(defaultZoningForm) {
  const [saved] = useState(loadSaved);
  const [parcels, setParcels] = useState(saved?.parcels ?? []);
  const [activeParcelId, setActiveParcelId] = useState(saved?.activeParcelId ?? null);

  useEffect(() => save({ parcels, activeParcelId }), [parcels, activeParcelId]);

  const add = useCallback((source, label, parsed, initial = {}) => {
    const id = crypto.randomUUID();
    setParcels((prev) => [
      ...prev,
      {
        id,
        source,   // 'upload' | 'draw' | 'sample' | 'lookup'
        credit: parsed.source ?? null,   // the public parcel layer it came from
        label,
        polygon4326: parsed.polygon,
        edges: parsed.edges,
        areaSqft: parsed.area_sqft,
        selectedEdgeIndices: initial.selectedEdgeIndices ?? [],
        zoningForm: { ...defaultZoningForm, ...initial.zoningForm },
        results: null,
        request: null,          // what results was computed from, sent again to share it
        reportId: null,         // set once results has been shared
        selectedScenario: 0,    // index into results.scenarios, drawn on the map
        loading: false,
        splitLines: [],         // [{id, geometry4326}] WGS84 GeoJSON LineStrings
        splitSections: null,    // ManualSplitEvaluation | null
        splitSectionsLoading: false,
        footprints: [],         // GeoJSON Polygon[] WGS84 building footprints
        footprintsLoading: false,
        footprintsDataGap: false,
      },
    ]);
    setActiveParcelId(id);
    return id;
  }, [defaultZoningForm]);

  const update = useCallback((id, patch) => {
    setParcels((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  }, []);

  const remove = useCallback((id) => {
    setParcels((prev) => {
      const next = prev.filter((p) => p.id !== id);
      setActiveParcelId((current) => {
        if (current !== id) return current;
        return next.length > 0 ? next[next.length - 1].id : null;
      });
      return next;
    });
  }, []);

  const clearAll = useCallback(() => {
    setParcels([]);
    setActiveParcelId(null);
  }, []);

  const activeParcel = parcels.find((p) => p.id === activeParcelId) ?? null;

  return { parcels, activeParcelId, activeParcel, add, update, remove, clearAll, setActiveParcelId };
}
