import { useState, useCallback, useRef, useEffect } from 'react';
import { Alert, Box, Button, CircularProgress, Tab, Tabs, Typography } from '@mui/material';
import MapView from './components/MapView';
import Header from './components/Header';
import WelcomePanel from './components/WelcomePanel';
import AddParcelButtons from './components/AddParcelButtons';
import ParcelListPanel from './components/ParcelListPanel';
import EdgePanel from './components/EdgePanel';
import ZoningPanel, { ZONING_DEFAULTS, isZoningComplete } from './components/ZoningPanel';
import SplitPanel from './components/SplitPanel';
import ResultsPanel from './components/ResultsPanel';
import { CollapsibleSection, Section } from './components/shared';
import { useParcels } from './hooks/useParcels';
import { SAMPLE } from './sample';
import { parseFile, parseGeojson, runFeasibility, computeSplit, fetchBuildings } from './api';

const SPLIT_CHECK_DELAY_MS = 300;
const NO_LOTS = [];
const NO_FLOOD_ZONES = [];

export default function App() {
  const { parcels, activeParcelId, activeParcel, add, update, remove, clearAll, setActiveParcelId } =
    useParcels(ZONING_DEFAULTS);

  const [drawMode, setDrawMode]   = useState(false);
  const [editMode, setEditMode]   = useState(false);
  const [splitMode, setSplitMode] = useState(false);
  const [apiError, setApiError]   = useState(null);
  const [tab, setTab]             = useState('setup');
  const drawCountRef    = useRef(0);
  const latestLookupRef = useRef({});
  const zoningPanelRef  = useRef(null);
  const zoningRef       = useRef(null);
  const errorRef        = useRef(null);

  useEffect(() => {
    errorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [apiError]);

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
      splitSections: null,
    });
  }, [activeParcelId, activeParcel?.selectedEdgeIndices, update]);

  const handleZoningChange = useCallback((values) => {
    if (!activeParcelId) return;
    // Autocomplete fields re-report their initial value on mount, which must not discard results.
    const changed = Object.keys(values).some((k) => values[k] !== activeParcel?.zoningForm[k]);
    if (changed) update(activeParcelId, { zoningForm: values, results: null, splitSections: null });
  }, [activeParcelId, activeParcel?.zoningForm, update]);

  const handleZoningSubmit = useCallback(async (zoningData) => {
    if (!activeParcel) return;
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
      setTab('results');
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

  const {
    polygon4326, selectedEdgeIndices, zoningForm, splitLines, results, footprints, footprintsLoading, footprintsDataGap,
  } = activeParcel ?? {};
  const canCheckSplit = splitLines?.length > 0 && selectedEdgeIndices.length > 0 && isZoningComplete(zoningForm);

  // Rechecks the user's own split lines whenever anything they depend on changes.
  useEffect(() => {
    if (!canCheckSplit) return undefined;
    let isLatest = true;
    const timer = setTimeout(async () => {
      update(activeParcelId, { splitSectionsLoading: true });
      try {
        const footprintsKnown = !footprintsLoading && !footprintsDataGap;
        const splitSections = await computeSplit(
          polygon4326, selectedEdgeIndices, zoningForm,
          splitLines.map((l) => l.geometry4326), footprintsKnown ? footprints : null,
        );
        if (isLatest) update(activeParcelId, { splitSections });
      } catch (err) {
        if (isLatest) setApiError(err.message);
      } finally {
        if (isLatest) update(activeParcelId, { splitSectionsLoading: false });
      }
    }, SPLIT_CHECK_DELAY_MS);
    return () => { isLatest = false; clearTimeout(timer); update(activeParcelId, { splitSectionsLoading: false }); };
  }, [
    canCheckSplit, activeParcelId, polygon4326, selectedEdgeIndices, zoningForm, splitLines,
    footprints, footprintsLoading, footprintsDataGap, update,
  ]);

  const setSplitLines = useCallback((lines) => {
    if (!activeParcelId) return;
    // The suggested layouts do not depend on these lines, so only the manual part goes stale.
    update(activeParcelId, {
      splitLines: lines,
      splitSections: null,
      results: results && { ...results, manual_split: null },
    });
  }, [activeParcelId, results, update]);

  const handleSplitLineAdded = useCallback((geometry4326) => {
    setSplitLines([...(splitLines ?? []), { id: crypto.randomUUID(), geometry4326 }]);
  }, [splitLines, setSplitLines]);

  const handleSplitLineRemoved = useCallback((lineId) => {
    setSplitLines(splitLines.filter((l) => l.id !== lineId));
  }, [splitLines, setSplitLines]);

  const handleSplitLinesClear = useCallback(() => setSplitLines([]), [setSplitLines]);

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

  const handleStartDraw = useCallback(() => {
    setDrawMode(true);
    setSplitMode(false);
    setEditMode(false);
  }, []);

  const handleRun = () => {
    // The fields with problems may be scrolled out of view.
    if (!zoningPanelRef.current.submit()) {
      zoningRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleClearAll = useCallback(() => {
    clearAll();
    setDrawMode(false);
    setEditMode(false);
    setSplitMode(false);
    setApiError(null);
    drawCountRef.current = 0;
  }, [clearAll]);

  const parcelLoaded         = !!activeParcel;
  const canSubmit            = (activeParcel?.selectedEdgeIndices.length ?? 0) > 0;

  const runBlockedBy         = activeParcel?.loading ? 'Checking layouts…'
    : activeParcel?.footprintsLoading ? 'Looking up buildings…'
    : null;
  const showResults          = tab === 'results' && !!results && !activeParcel.loading;

  const hasSplitLines        = (activeParcel?.splitLines.length ?? 0) > 0;
  const selectedLots         = activeParcel?.results?.scenarios[activeParcel.selectedScenario]?.lots;
  const proposedLots         = hasSplitLines ? NO_LOTS : (selectedLots ?? NO_LOTS);

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <Header />

      <Box sx={{ display: 'flex', flexDirection: { xs: 'column', md: 'row' }, flex: 1, minHeight: 0 }}>
        <Box sx={{ flex: { xs: drawMode ? '1' : '0 0 42%', md: 1 }, minWidth: 0, minHeight: 0, position: 'relative' }}>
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
            <Box
              sx={{
                position: 'absolute', top: 12, left: 64, right: 12, mx: 'auto', width: 'fit-content', zIndex: 10,
                display: 'flex', alignItems: 'center', gap: 2,
                pl: 2, pr: 1, py: 1, borderRadius: 1, bgcolor: 'background.paper', boxShadow: 3,
              }}
            >
              <Typography variant="body2">
                Click each corner of the parcel. Double-click the last one to finish.
              </Typography>
              <Button variant="contained" onClick={() => setDrawMode(false)}>Done</Button>
            </Box>
          )}
        </Box>

        {!drawMode && (
          <Box
            component="aside"
            sx={{
              width: { xs: '100%', md: 384 },
              flex: { xs: '1 1 0', md: '0 0 auto' },
              minHeight: 0,
              bgcolor: 'background.paper',
              borderStyle: 'solid',
              borderWidth: { xs: '1px 0 0', md: '0 0 0 1px' },
              borderColor: 'divider',
              display: 'flex',
              flexDirection: 'column',
            }}
          >
            {parcels.length > 0 && (
              <Tabs
                value={showResults ? 'results' : 'setup'}
                onChange={(_, value) => setTab(value)}
                variant="fullWidth"
                sx={{ flexShrink: 0, minHeight: 44, borderBottom: '1px solid', borderColor: 'divider' }}
              >
                <Tab value="setup" label="Parcel and rules" />
                <Tab value="results" label="Results" disabled={!results} />
              </Tabs>
            )}

            <Box key={showResults ? activeParcelId : 'setup'} sx={{ flex: 1, minHeight: 0, overflowY: 'auto' }}>
              {apiError && (
                <Box ref={errorRef} sx={{ px: 2.5, pt: 2 }}>
                  <Alert severity="error" onClose={() => setApiError(null)}>{apiError}</Alert>
                </Box>
              )}

              {parcels.length === 0 && (
                <WelcomePanel
                  onLoadSample={handleLoadSample}
                  onUploadFiles={handleUploadFiles}
                  onStartDraw={handleStartDraw}
                />
              )}

              {parcels.length > 0 && !showResults && (
                <Section
                  title={parcels.length === 1 ? 'Parcel' : 'Parcels'}
                  action={<Button color="inherit" onClick={handleClearAll}>Clear all</Button>}
                >
                  <ParcelListPanel
                    parcels={parcels}
                    activeParcelId={activeParcelId}
                    editMode={editMode}
                    onActivate={handleActivateParcel}
                    onEditParcel={handleEditParcel}
                    onRemove={remove}
                  />
                  <AddParcelButtons onUploadFiles={handleUploadFiles} onStartDraw={handleStartDraw} />
                </Section>
              )}

              {parcelLoaded && !showResults && (
                <>
                  <Section title="Road side">
                    <EdgePanel
                      key={activeParcelId}
                      edges={activeParcel.edges}
                      selectedEdgeIndices={activeParcel.selectedEdgeIndices}
                      onToggleEdge={handleEdgeToggle}
                    />
                  </Section>
                  <Box ref={zoningRef}>
                    <Section title="Zoning rules">
                      <ZoningPanel
                        key={activeParcelId}
                        ref={zoningPanelRef}
                        onSubmit={handleZoningSubmit}
                        initialValues={activeParcel.zoningForm}
                        onFormChange={handleZoningChange}
                      />
                    </Section>
                  </Box>
                  <CollapsibleSection
                    key={`split-${activeParcelId}`}
                    title="Your own split lines"
                    defaultOpen={hasSplitLines || splitMode}
                  >
                    <SplitPanel
                      splitLines={activeParcel.splitLines}
                      splitSections={activeParcel.splitSections}
                      splitSectionsLoading={activeParcel.splitSectionsLoading}
                      waitingFor={canCheckSplit ? null : 'Pick the road side and fill in the zoning rules to check these pieces.'}
                      buildingsUnknown={footprintsLoading || footprintsDataGap}
                      splitMode={splitMode}
                      onToggleSplitMode={handleToggleSplitMode}
                      onRemoveSplitLine={handleSplitLineRemoved}
                      onClearSplitLines={handleSplitLinesClear}
                    />
                  </CollapsibleSection>
                </>
              )}

              {showResults && (
                <ResultsPanel
                  results={results}
                  selectedScenario={activeParcel.selectedScenario}
                  onSelectScenario={(i) => update(activeParcelId, { selectedScenario: i })}
                  lotsHiddenBySplitLines={hasSplitLines}
                />
              )}
            </Box>

            {parcelLoaded && !showResults && (
              <Box sx={{ flexShrink: 0, px: 2.5, py: 1.5, borderTop: '1px solid', borderColor: 'divider' }}>
                <Button
                  fullWidth
                  size="large"
                  variant="contained"
                  disabled={!canSubmit || runBlockedBy !== null}
                  onClick={handleRun}
                  startIcon={runBlockedBy ? <CircularProgress size={16} color="inherit" /> : null}
                >
                  {runBlockedBy ?? 'Check this parcel'}
                </Button>
                {!canSubmit && (
                  <Typography variant="caption" color="text.secondary" component="p" align="center" sx={{ mt: 0.75 }}>
                    Pick the side that faces the road first.
                  </Typography>
                )}
              </Box>
            )}
          </Box>
        )}
      </Box>
    </Box>
  );
}
