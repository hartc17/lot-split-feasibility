import { useState, useCallback, useRef, useEffect } from 'react';
import { Alert, Box, Button, CircularProgress, Tab, Tabs, Typography } from '@mui/material';
import MapView from './components/MapView';
import Layout from './components/Layout';
import WelcomePanel from './components/WelcomePanel';
import AddParcelButtons from './components/AddParcelButtons';
import ParcelListPanel from './components/ParcelListPanel';
import EdgePanel from './components/EdgePanel';
import ZoningPanel from './components/ZoningPanel';
import SplitPanel from './components/SplitPanel';
import ResultsPanel from './components/ResultsPanel';
import ShareBar from './components/ShareBar';
import { CollapsibleSection, Section } from './components/shared';
import { useBaseMap } from './hooks/useBaseMap';
import { useParcels } from './hooks/useParcels';
import { BASE_MAPS, SATELLITE } from './config';
import { SAMPLE } from './sample';
import { ZONING_DEFAULTS, isZoningComplete } from './zoningFields';
import {
  parseFile, parseGeojson, feasibilityRequest, runFeasibility, computeSplit, createReport, fetchBuildings,
} from './api';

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
  const [place, setPlace]         = useState(null);
  const { baseMapId, setBaseMapId, pickBaseMap, photoToggle } = useBaseMap();
  const baseMapBeforeDrawRef = useRef(BASE_MAPS[0].id);
  const drawCountRef    = useRef(parcels.filter((p) => p.source === 'draw').length);
  const latestLookupRef = useRef({});
  const zoningPanelRef  = useRef(null);
  const zoningRef       = useRef(null);
  const errorRef        = useRef(null);

  useEffect(() => {
    errorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [apiError]);

  // Lot lines show up best on the satellite photo, and road names on the map.
  const stopDrawing = useCallback(() => {
    if (drawMode) setBaseMapId((id) => (id === SATELLITE ? baseMapBeforeDrawRef.current : id));
    setDrawMode(false);
    setSplitMode(false);
    setEditMode(false);
    setPlace(null);
  }, [drawMode, setBaseMapId]);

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

  // A refresh can interrupt a building lookup.
  useEffect(() => {
    parcels.filter((p) => p.footprintsLoading).forEach((p) => _fetchAndStoreBuildings(p.id, p.polygon4326));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleUploadFiles = useCallback(async (files) => {
    setApiError(null);
    await Promise.all(Array.from(files).map(async (file) => {
      try {
        const data = await parseFile(file);
        const id = add('upload', file.name, data);
        _fetchAndStoreBuildings(id, data.polygon);
      } catch (err) {
        setApiError(`${file.name}: ${err.message}`);
      }
    }));
  }, [add, _fetchAndStoreBuildings]);

  const handleDrawComplete = async (geojson) => {
    stopDrawing();
    setApiError(null);
    try {
      const data = await parseGeojson(geojson);
      drawCountRef.current += 1;
      const id = add('draw', `Drawn parcel ${drawCountRef.current}`, data);
      _fetchAndStoreBuildings(id, data.polygon);
    } catch (err) {
      setApiError(err.message);
    }
  };

  const handleLoadSample = useCallback(async () => {
    setApiError(null);
    try {
      const data = await parseGeojson(SAMPLE.geojson);
      const id = add('sample', SAMPLE.label, data, {
        selectedEdgeIndices: SAMPLE.roadEdges,
        zoningForm: SAMPLE.zoning,
      });
      _fetchAndStoreBuildings(id, data.polygon);
    } catch (err) {
      setApiError(err.message);
    }
  }, [add, _fetchAndStoreBuildings]);

  const handleEdgeToggle = (index) => {
    if (!activeParcelId) return;
    const current = activeParcel?.selectedEdgeIndices ?? [];
    update(activeParcelId, {
      selectedEdgeIndices: current.includes(index)
        ? current.filter((i) => i !== index)
        : [...current, index],
      results: null,
      splitSections: null,
    });
  };

  const handleZoningChange = (values) => {
    if (!activeParcelId) return;
    update(activeParcelId, { zoningForm: values, results: null, splitSections: null });
  };

  const handleZoningSubmit = useCallback(async (zoningData) => {
    if (!activeParcel) return;
    stopDrawing();
    update(activeParcelId, { loading: true, results: null });
    setApiError(null);
    try {
      const footprintsKnown = !activeParcel.footprintsLoading && !activeParcel.footprintsDataGap;
      const request = feasibilityRequest({
        geometry: activeParcel.polygon4326,
        frontageEdgeIndices: activeParcel.selectedEdgeIndices,
        zoning: zoningData,
        splitLines: activeParcel.splitLines.map((l) => l.geometry4326),
        footprints: footprintsKnown ? activeParcel.footprints : null,
      });
      const data = await runFeasibility(request);
      update(activeParcelId, { results: data, request, reportId: null, selectedScenario: 0, loading: false });
      setTab('results');
    } catch (err) {
      update(activeParcelId, { loading: false });
      setApiError(err.message);
    }
  }, [activeParcel, activeParcelId, update, stopDrawing]);

  const handleShare = async () => {
    const { id, label, request } = activeParcel;
    const report = await createReport(label, request);
    update(id, { reportId: report.id });
  };

  const handleParcelModified = async (geojson) => {
    if (!activeParcelId) return;
    setApiError(null);
    try {
      const data = await parseGeojson(geojson);
      update(activeParcelId, {
        polygon4326:         data.polygon,
        edges:               data.edges,
        areaSqft:            data.area_sqft,
        // Moving a corner keeps the edge numbers. Adding or removing one shifts them.
        selectedEdgeIndices: data.edges.length === edges.length ? selectedEdgeIndices : [],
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
  };

  const handleActivateParcel = useCallback((id) => {
    if (id === activeParcelId) return;
    setActiveParcelId(id);
    stopDrawing();
  }, [activeParcelId, setActiveParcelId, stopDrawing]);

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
    polygon4326, edges, selectedEdgeIndices, zoningForm, splitLines, results, request, footprints, footprintsLoading, footprintsDataGap,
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
      request: { ...request, split_lines: undefined },
      reportId: null,
    });
  }, [activeParcelId, results, request, update]);

  const handleSplitLineAdded = useCallback((geometry4326) => {
    stopDrawing();
    setSplitLines([...(splitLines ?? []), { id: crypto.randomUUID(), geometry4326 }]);
  }, [splitLines, setSplitLines, stopDrawing]);

  const handleSplitLineRemoved = useCallback((lineId) => {
    setSplitLines(splitLines.filter((l) => l.id !== lineId));
  }, [splitLines, setSplitLines]);

  const handleSplitLinesClear = useCallback(() => setSplitLines([]), [setSplitLines]);

  const handleStartDraw = () => {
    stopDrawing();
    baseMapBeforeDrawRef.current = baseMapId;
    setBaseMapId(SATELLITE);
    setDrawMode(true);
  };

  const handleFindLot = (found) => {
    handleStartDraw();
    setPlace(found);
  };

  const handleStartSplit = () => {
    stopDrawing();
    setSplitMode(true);
  };

  useEffect(() => {
    const onKeyDown = (e) => { if (e.key === 'Escape') stopDrawing(); };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [stopDrawing]);

  const handleRun = (e) => {
    e.preventDefault();
    // The fields with problems may be scrolled out of view.
    if (!zoningPanelRef.current.submit()) {
      zoningRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleClearAll = useCallback(() => {
    clearAll();
    stopDrawing();
    setApiError(null);
    drawCountRef.current = 0;
  }, [clearAll, stopDrawing]);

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
    <Layout
      hidePanel={drawMode}
      onDropFiles={handleUploadFiles}
      map={(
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
          baseMapId={baseMapId}
          place={place}
          onBaseMapChange={pickBaseMap}
          onFindPlace={setPlace}
          onStopDrawing={stopDrawing}
          onEdgeToggle={showResults ? null : handleEdgeToggle}
          onDrawComplete={handleDrawComplete}
          onActivateParcel={handleActivateParcel}
          onParcelModified={handleParcelModified}
          onSplitLineAdded={handleSplitLineAdded}
        />
      )}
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
            onFindLot={handleFindLot}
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
              onRemove={(id) => { remove(id); stopDrawing(); }}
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
            <Box ref={zoningRef} component="form" id="zoning-form" noValidate onSubmit={handleRun}>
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
                onStartSplit={handleStartSplit}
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
            photoToggle={photoToggle}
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
            type="submit"
            form="zoning-form"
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

      {showResults && (
        <ShareBar key={activeParcel.reportId ?? activeParcelId} reportId={activeParcel.reportId} onShare={handleShare} />
      )}
    </Layout>
  );
}
