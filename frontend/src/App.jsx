import { useState, useCallback, useRef, useEffect } from 'react';
import { AppBar, Toolbar, Typography, Box, Alert, Button, CircularProgress, Divider } from '@mui/material';
import StopIcon from '@mui/icons-material/Stop';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import MapView from './components/MapView';
import UploadPanel from './components/UploadPanel';
import ParcelListPanel from './components/ParcelListPanel';
import EdgePanel from './components/EdgePanel';
import ZoningPanel, { ZONING_DEFAULTS } from './components/ZoningPanel';
import SplitPanel from './components/SplitPanel';
import ResultsPanel from './components/ResultsPanel';
import { CollapsibleSection } from './components/shared';
import { useParcels } from './hooks/useParcels';
import { SAMPLE } from './sample';
import { parseFile, parseGeojson, runFeasibility, computeSplit, fetchBuildings } from './api';

const NO_LOTS = [];
const NO_FLOOD_ZONES = [];

export default function App() {
  const { parcels, activeParcelId, activeParcel, add, update, remove, clearAll, setActiveParcelId } =
    useParcels(ZONING_DEFAULTS);

  const [drawMode, setDrawMode]   = useState(false);
  const [editMode, setEditMode]   = useState(false);
  const [splitMode, setSplitMode] = useState(false);
  const [apiError, setApiError]   = useState(null);
  const drawCountRef    = useRef(0);
  const latestLookupRef = useRef({});
  const resultsRef      = useRef(null);
  const zoningPanelRef  = useRef(null);

  useEffect(() => {
    if (activeParcel?.results && resultsRef.current) {
      resultsRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [activeParcel?.results]);

  const _fetchAndStoreBuildings = useCallback(async (id, polygon4326) => {
    // Editing the shape starts a new lookup, and a slower one for the old shape must not win.
    const lookup = Symbol(id);
    latestLookupRef.current[id] = lookup;
    const isLatest = () => latestLookupRef.current[id] === lookup;
    update(id, { footprintsLoading: true });
    try {
      const data = await fetchBuildings(polygon4326);
      if (!isLatest()) return;
      update(id, {
        footprints: data.footprints,
        footprintsLoading: false,
        footprintsDataGap: data.data_gap,
      });
    } catch {
      if (isLatest()) update(id, { footprintsLoading: false, footprintsDataGap: true });
    }
  }, [update]);

  const handleUploadFiles = useCallback(async (files) => {
    setApiError(null);
    await Promise.all(Array.from(files).map(async (file) => {
      try {
        const data = await parseFile(file);
        const id = add('upload', file.name, data.polygon, data.edges);
        _fetchAndStoreBuildings(id, data.polygon);
      } catch (err) {
        setApiError(`${file.name}: ${err.message}`);
      }
    }));
  }, [add, _fetchAndStoreBuildings]);

  const handleDrawComplete = useCallback(async (geojson) => {
    setApiError(null);
    try {
      const data = await parseGeojson(geojson);
      drawCountRef.current += 1;
      const id = add('draw', `Drawn parcel ${drawCountRef.current}`, data.polygon, data.edges);
      _fetchAndStoreBuildings(id, data.polygon);
    } catch (err) {
      setApiError(err.message);
    }
  }, [add, _fetchAndStoreBuildings]);

  const handleLoadSample = useCallback(async () => {
    setApiError(null);
    try {
      const data = await parseGeojson(SAMPLE.geojson);
      const id = add('sample', SAMPLE.label, data.polygon, data.edges, {
        selectedEdgeIndices: SAMPLE.roadEdges,
        zoningForm: SAMPLE.zoning,
      });
      _fetchAndStoreBuildings(id, data.polygon);
    } catch (err) {
      setApiError(err.message);
    }
  }, [add, _fetchAndStoreBuildings]);

  const handleEdgeToggle = useCallback((index) => {
    if (!activeParcelId) return;
    const current = activeParcel?.selectedEdgeIndices ?? [];
    update(activeParcelId, {
      selectedEdgeIndices: current.includes(index)
        ? current.filter((i) => i !== index)
        : [...current, index],
      results: null,
    });
  }, [activeParcelId, activeParcel?.selectedEdgeIndices, update]);

  const handleZoningChange = useCallback((values) => {
    if (!activeParcelId) return;
    // Autocomplete fields re-report their initial value on mount, which must not discard results.
    const changed = Object.keys(values).some((k) => values[k] !== activeParcel?.zoningForm[k]);
    if (changed) update(activeParcelId, { zoningForm: values, results: null });
  }, [activeParcelId, activeParcel?.zoningForm, update]);

  const handleZoningSubmit = useCallback(async (zoningData) => {
    if (!activeParcel) return;
    if (zoningData.requires_public_road_frontage && activeParcel.selectedEdgeIndices.length === 0) return;
    update(activeParcelId, { loading: true, results: null });
    setApiError(null);
    try {
      const splitLineGeoms = (activeParcel.splitLines ?? []).map((l) => l.geometry4326);
      const footprintsKnown = !activeParcel.footprintsLoading && !activeParcel.footprintsDataGap;
      const data = await runFeasibility(
        activeParcel.polygon4326,
        activeParcel.selectedEdgeIndices,
        zoningData,
        splitLineGeoms.length ? splitLineGeoms : null,
        footprintsKnown ? activeParcel.footprints : null,
      );
      update(activeParcelId, { results: data, selectedScenario: 0, loading: false });
    } catch (err) {
      update(activeParcelId, { loading: false });
      setApiError(err.message);
    }
  }, [activeParcel, activeParcelId, update]);

  const handleParcelModified = useCallback(async (geojson) => {
    if (!activeParcelId) return;
    setApiError(null);
    try {
      const data = await parseGeojson(geojson);
      update(activeParcelId, {
        polygon4326:         data.polygon,
        edges:               data.edges,
        selectedEdgeIndices: [],
        results:             null,
        splitLines:          [],
        splitSections:       null,
        footprints:          [],
        footprintsDataGap:   false,
      });
      _fetchAndStoreBuildings(activeParcelId, data.polygon);
    } catch (err) {
      setApiError(err.message);
    }
  }, [activeParcelId, update, _fetchAndStoreBuildings]);

  const handleActivateParcel = useCallback((id) => {
    setActiveParcelId(id);
    setEditMode(false);
    setSplitMode(false);
  }, [setActiveParcelId]);

  const handleEditParcel = useCallback((id) => {
    setSplitMode(false);
    if (id !== activeParcelId) {
      setActiveParcelId(id);
      setEditMode(true);
    } else {
      setEditMode((prev) => !prev);
    }
  }, [activeParcelId, setActiveParcelId]);

  const _fetchSplitSections = useCallback(async (parcel, newSplitLines) => {
    if (!newSplitLines.length || !parcel?.polygon4326) return;
    try {
      const data = await computeSplit(
        parcel.polygon4326,
        parcel.selectedEdgeIndices,
        parcel.zoningForm,
        newSplitLines.map((l) => l.geometry4326),
      );
      update(parcel.id, { splitSections: data, splitSectionsLoading: false });
    } catch {
      update(parcel.id, { splitSectionsLoading: false });
    }
  }, [update]);

  const handleSplitLineAdded = useCallback((geometry4326) => {
    if (!activeParcelId || !activeParcel) return;
    const id = crypto.randomUUID();
    const newSplitLines = [...(activeParcel.splitLines ?? []), { id, geometry4326 }];
    update(activeParcelId, { splitLines: newSplitLines, splitSectionsLoading: true, splitSections: null });
    _fetchSplitSections({ ...activeParcel, id: activeParcelId }, newSplitLines);
  }, [activeParcelId, activeParcel, update, _fetchSplitSections]);

  const handleSplitLineRemoved = useCallback((lineId) => {
    if (!activeParcelId || !activeParcel) return;
    const newSplitLines = (activeParcel.splitLines ?? []).filter((l) => l.id !== lineId);
    if (newSplitLines.length === 0) {
      update(activeParcelId, { splitLines: [], splitSections: null });
      return;
    }
    update(activeParcelId, { splitLines: newSplitLines, splitSectionsLoading: true, splitSections: null });
    _fetchSplitSections({ ...activeParcel, id: activeParcelId }, newSplitLines);
  }, [activeParcelId, activeParcel, update, _fetchSplitSections]);

  const handleSplitLinesClear = useCallback(() => {
    if (!activeParcelId) return;
    update(activeParcelId, { splitLines: [], splitSections: null });
  }, [activeParcelId, update]);

  const handleToggleSplitMode = useCallback(() => {
    setSplitMode((prev) => {
      const next = !prev;
      if (next) {
        setDrawMode(false);
        setEditMode(false);
      }
      return next;
    });
  }, []);

  const handleClearAll = useCallback(() => {
    clearAll();
    setDrawMode(false);
    setSplitMode(false);
    setApiError(null);
    drawCountRef.current = 0;
  }, [clearAll]);

  const parcelLoaded         = !!activeParcel;
  const requiresRoadFrontage = activeParcel?.zoningForm?.requires_public_road_frontage ?? true;
  const edgeSelected         = (activeParcel?.selectedEdgeIndices.length ?? 0) > 0;
  const canSubmit            = parcelLoaded && (requiresRoadFrontage ? edgeSelected : true);

  const runBlockedBy         = activeParcel?.loading ? 'Running…'
    : activeParcel?.footprintsLoading ? 'Looking up buildings…'
    : null;

  const hasSplitLines        = (activeParcel?.splitLines.length ?? 0) > 0;
  const selectedLots         = activeParcel?.results?.scenarios[activeParcel.selectedScenario]?.lots;
  const proposedLots         = hasSplitLines ? NO_LOTS : (selectedLots ?? NO_LOTS);

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <AppBar position="static" elevation={0} sx={{ bgcolor: '#1e293b', flexShrink: 0 }}>
        <Toolbar variant="dense">
          <Typography variant="subtitle2" fontWeight={600} letterSpacing="0.01em">
            Lot Split Feasibility
          </Typography>
        </Toolbar>
      </AppBar>

      <Box sx={{ display: 'flex', flex: 1, overflow: 'hidden' }}>
        <Box sx={{ flex: 1, position: 'relative' }}>
          <MapView
            parcels={parcels}
            activeParcelId={activeParcelId}
            activeParcel={activeParcel}
            selectedEdgeIndices={activeParcel?.selectedEdgeIndices ?? []}
            editMode={editMode}
            drawMode={drawMode}
            splitMode={splitMode}
            splitLines={activeParcel?.splitLines ?? []}
            splitSections={activeParcel?.splitSections ?? null}
            proposedLots={proposedLots}
            floodZones={activeParcel?.results?.flood_zones ?? NO_FLOOD_ZONES}
            footprints={activeParcel?.footprints ?? []}
            footprintsConflict={
              activeParcel?.splitSections?.flags?.includes('SPLIT_LINE_CROSSES_STRUCTURE') ?? false
            }
            onEdgeToggle={handleEdgeToggle}
            onDrawComplete={handleDrawComplete}
            onActivateParcel={handleActivateParcel}
            onParcelModified={handleParcelModified}
            onSplitLineAdded={handleSplitLineAdded}
          />
          {drawMode && (
            <Button
              variant="contained"
              color="error"
              size="small"
              startIcon={<StopIcon />}
              onClick={() => setDrawMode(false)}
              sx={{ position: 'absolute', top: 12, right: 12, zIndex: 10 }}
            >
              Stop Drawing
            </Button>
          )}
        </Box>

        {!drawMode && (
          <Box
            sx={{
              width: 360,
              flexShrink: 0,
              bgcolor: '#fff',
              borderLeft: '1px solid #e2e8f0',
              display: 'flex',
              flexDirection: 'column',
              overflowY: 'auto',
            }}
          >
            <CollapsibleSection title="Create Parcel">
              <UploadPanel
                parcelCount={parcels.length}
                onUploadFiles={handleUploadFiles}
                onStartDraw={() => { setDrawMode(true); setSplitMode(false); }}
                onLoadSample={handleLoadSample}
                onClearAll={handleClearAll}
              />
            </CollapsibleSection>

            {parcels.length > 0 && (
              <CollapsibleSection title="Parcels">
                <ParcelListPanel
                  parcels={parcels}
                  activeParcelId={activeParcelId}
                  editMode={editMode}
                  onActivate={handleActivateParcel}
                  onEditParcel={handleEditParcel}
                  onRemove={remove}
                />
              </CollapsibleSection>
            )}

            {parcelLoaded && (
              <CollapsibleSection title="Edit">
                {requiresRoadFrontage && (
                  <>
                    <EdgePanel
                      edges={activeParcel.edges ?? []}
                      selectedEdgeIndices={activeParcel.selectedEdgeIndices ?? []}
                      onToggleEdge={handleEdgeToggle}
                    />
                    <Divider />
                  </>
                )}
                <SplitPanel
                  splitLines={activeParcel.splitLines ?? []}
                  splitSections={activeParcel.splitSections ?? null}
                  splitSectionsLoading={activeParcel.splitSectionsLoading ?? false}
                  splitMode={splitMode}
                  onToggleSplitMode={handleToggleSplitMode}
                  onRemoveSplitLine={handleSplitLineRemoved}
                  onClearSplitLines={handleSplitLinesClear}
                />
              </CollapsibleSection>
            )}

            {parcelLoaded && (
              <CollapsibleSection title="Zoning Rules">
                <ZoningPanel
                  key={activeParcelId}
                  ref={zoningPanelRef}
                  onSubmit={handleZoningSubmit}
                  initialValues={activeParcel.zoningForm}
                  onFormChange={handleZoningChange}
                />
              </CollapsibleSection>
            )}

            {apiError && (
              <Box sx={{ px: 2, py: 1.5 }}>
                <Alert severity="error" sx={{ fontSize: 12 }}>{apiError}</Alert>
              </Box>
            )}

            {activeParcel?.results && !activeParcel.loading && (
              <Box ref={resultsRef}>
                <CollapsibleSection title="Results">
                  <ResultsPanel
                    results={activeParcel.results}
                    selectedScenario={activeParcel.selectedScenario}
                    onSelectScenario={(i) => update(activeParcelId, { selectedScenario: i })}
                    lotsHiddenBySplitLines={hasSplitLines}
                  />
                </CollapsibleSection>
              </Box>
            )}

            {parcelLoaded && (
              <Box
                sx={{
                  position: 'sticky',
                  bottom: 0,
                  zIndex: 2,
                  mt: 'auto',
                  px: 2,
                  py: 1.5,
                  bgcolor: '#fff',
                  borderTop: '1px solid #e2e8f0',
                  display: 'flex',
                  justifyContent: 'flex-end',
                }}
              >
                <Button
                  variant="contained"
                  color="success"
                  disabled={!canSubmit || runBlockedBy !== null}
                  onClick={() => zoningPanelRef.current?.submit()}
                  startIcon={
                    runBlockedBy
                      ? <CircularProgress size={16} color="inherit" />
                      : <PlayArrowIcon />
                  }
                >
                  {runBlockedBy ?? 'Run Feasibility Analysis'}
                </Button>
              </Box>
            )}
          </Box>
        )}
      </Box>
    </Box>
  );
}
