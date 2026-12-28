import { useState, useCallback, useEffect, useRef } from 'react';
import { applyPatch } from '../sites';
import { loadSites, readChange, saveSites } from '../siteStorage';

const ACTIVE_KEY = 'active-site'; // Each tab has its own open site.

// Reading storage throws when the browser blocks it. The app works without it.
function fromStorage(read, fallback) {
  try {
    return read();
  } catch {
    return fallback;
  }
}

/**
 * Manages the user's sites, which are saved in this browser and shared by its tabs.
 *
 * Each site carries its own polygon, edges, edge selection, zoning form values, and
 * feasibility results. One is "active" at a time; the side panel works on that one.
 *
 * `revision` goes up when another tab changes the active site. Components that keep
 * their own copy of its values use it as a key, to start again from the new ones.
 *
 * @param {object} defaultZoningForm  Initial zoning form values for new parcels.
 *   Pass ZONING_DEFAULTS from ZoningPanel so new parcels start with sensible values.
 */
export function useParcels(defaultZoningForm) {
  const [parcels, setParcels] = useState(() => fromStorage(() => loadSites(localStorage), []));
  const [activeParcelId, setActiveParcelId] = useState(
    () => fromStorage(() => sessionStorage.getItem(ACTIVE_KEY), null),
  );
  const [isSaved, setIsSaved]   = useState(true);
  const [revision, setRevision] = useState(0);
  const savedRef = useRef(null);
  if (savedRef.current === null) savedRef.current = new Map(parcels.map((p) => [p.id, p]));

  useEffect(() => {
    setIsSaved(fromStorage(() => saveSites(localStorage, savedRef.current, parcels), false));
  }, [parcels]);

  useEffect(() => {
    fromStorage(() => sessionStorage.setItem(ACTIVE_KEY, activeParcelId ?? ''));
  }, [activeParcelId]);

  useEffect(() => {
    const onStorage = (event) => {
      if (event.storageArea !== localStorage) return;
      const change = readChange(event);
      if (!change) return;
      const { id, site } = change;
      if (site) savedRef.current.set(id, site);
      else savedRef.current.delete(id);
      setParcels((prev) => {
        if (!site) return prev.filter((p) => p.id !== id);
        return prev.some((p) => p.id === id) ? prev.map((p) => (p.id === id ? site : p)) : [...prev, site];
      });
      if (id === activeParcelId) setRevision((n) => n + 1);
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [activeParcelId]);

  const add = useCallback((source, label, parsed, initial = {}) => {
    const id = crypto.randomUUID();
    const now = Date.now();
    setParcels((prev) => [
      ...prev,
      {
        id,
        source,   // 'upload' | 'draw' | 'sample' | 'lookup'
        credit: parsed.source ?? null,   // the public parcel layer it came from
        label,
        notes: '',
        createdAt: now,
        updatedAt: now,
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
        zoning: undefined,      // the answer from /v1/zoning/lookup, undefined until it is looked up
        filledRules: {},        // form values that came from that answer, not from the user
      },
    ]);
    setActiveParcelId(id);
    return id;
  }, [defaultZoningForm]);

  /** `patch` is the changed values, or a function that works them out from the latest site. */
  const update = useCallback((id, patch) => {
    const now = Date.now();
    setParcels((prev) => prev.map((p) => (p.id === id ? applyPatch(p, typeof patch === 'function' ? patch(p) : patch, now) : p)));
  }, []);

  const remove = useCallback((ids) => {
    setParcels((prev) => prev.filter((p) => !ids.includes(p.id)));
  }, []);

  /** Puts removed sites back. */
  const restore = useCallback((sites) => {
    setParcels((prev) => [...prev, ...sites.map((s) => ({ ...s, loading: false, splitSectionsLoading: false }))]);
  }, []);

  const activeParcel = parcels.find((p) => p.id === activeParcelId) ?? null;

  return {
    parcels, activeParcelId, activeParcel, isSaved, revision, add, update, remove, restore, setActiveParcelId,
  };
}
