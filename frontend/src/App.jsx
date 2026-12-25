import { useState, useCallback, useRef, useEffect } from 'react';
import { Alert, Box, Button, CircularProgress, Tab, Tabs, Typography } from '@mui/material';
import MapView from './components/MapView';
import Layout from './components/Layout';
import WelcomePanel from './components/WelcomePanel';
import AddIcon from '@mui/icons-material/Add';
import { NextParcelPanel } from './components/AddParcel';
import ParcelListPanel from './components/ParcelListPanel';
import EdgePanel from './components/EdgePanel';
import ZoningPanel from './components/ZoningPanel';
import SplitPanel from './components/SplitPanel';
import ResultsPanel from './components/ResultsPanel';
import ShareBar from './components/ShareBar';
import { CollapsibleSection, Section } from './components/shared';
import { useParcels } from './hooks/useParcels';
import { BASE_MAPS, CLICK, SATELLITE } from './config';
import { isSameAddress } from './geocode';
import { SAMPLE } from './sample';
import { ZONING_DEFAULTS, isZoningComplete } from './zoningFields';
import {
  parseFile, parseGeojson, feasibilityRequest, runFeasibility, computeSplit, createReport, fetchBuildings, lookupParcel,
} from './api';

const SPLIT_CHECK_DELAY_MS = 300;
const NEXT_PARCEL_HASH = '#new'; // In the address, so the browser's back button leaves it.
const NO_LOTS = [];
const NO_FLOOD_ZONES = [];

export default function App() {
  const { parcels, activeParcelId, activeParcel, add: addParcel, update, remove, clearAll, setActiveParcelId } =
    useParcels(ZONING_DEFAULTS);

  const [pickMode, setPickMode]   = useState(false);
  const [pickStatus, setPickStatus] = useState(null);
  const [drawMode, setDrawMode]   = useState(false);
  const [drawNote, setDrawNote]   = useState(null);
  const [editMode, setEditMode]   = useState(false);
  const [splitMode, setSplitMode] = useState(false);
  const [apiError, setApiError]   = useState(null);
  const [tab, setTab]             = useState('setup');
  const [isAddingNext, setIsAddingNext] = useState(window.location.hash === NEXT_PARCEL_HASH);
  const [place, setPlace]         = useState(null);
  const [baseMapId, setBaseMapId] = useState(BASE_MAPS[0].id);
  const lookupRef       = useRef(null);
  const baseMapBeforeDrawRef = useRef(null);  // set while picking or tracing on the photo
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
    const before = baseMapBeforeDrawRef.current;
    baseMapBeforeDrawRef.current = null;
    if (before) setBaseMapId((id) => (id === SATELLITE ? before : id));
    lookupRef.current = null;
    setPickMode(false);
    setPickStatus(null);
    setDrawMode(false);
    setDrawNote(null);
    setSplitMode(false);
    setEditMode(false);
    setPlace(null);
  }, []);

  useEffect(() => {
    const onHashChange = () => {
      stopDrawing();
      setIsAddingNext(window.location.hash === NEXT_PARCEL_HASH);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [stopDrawing]);

  const startNextParcel = () => { window.location.hash = NEXT_PARCEL_HASH; };

  const finishNextParcel = useCallback(() => {
    window.history.replaceState(null, '', '/');
    setIsAddingNext(false);
  }, []);

  const add = useCallback((...parcel) => {
    finishNextParcel();
    setTab('setup');
    return addParcel(...parcel);
  }, [addParcel, finishNextParcel]);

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
    finishNextParcel();
    if (id === activeParcelId) return;
    setActiveParcelId(id);
    stopDrawing();
  }, [activeParcelId, setActiveParcelId, stopDrawing, finishNextParcel]);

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

  const startOnPhoto = () => {
    stopDrawing();
    baseMapBeforeDrawRef.current = baseMapId;
    setBaseMapId(SATELLITE);
  };

  const handleStartPick = () => {
    startOnPhoto();
    setPickMode(true);
  };

  const switchToTracing = (note = null) => {
    lookupRef.current = null;
    setPickMode(false);
    setDrawNote(note);
    setDrawMode(true);
  };

  // Given a searched place, only a parcel with the same house number is taken without asking.
  const lookUpAt = async (lon, lat, searched = null) => {
    if (lookupRef.current) return;
    const lookup = Symbol('lookup');
    lookupRef.current = lookup;
    const isCurrent = () => lookupRef.current === lookup;
    setPickStatus('Finding the parcel…');
    try {
      const { covered, parcel } = await lookupParcel(lon, lat);
      if (!isCurrent()) return;
      if (!covered) {
        switchToTracing('There are no parcel outlines for this area yet. ');
      } else if (parcel && (!searched || isSameAddress(searched, parcel))) {
        stopDrawing();
        const id = add('lookup', parcel.address ?? `Parcel ${parcel.parcel_id}`, parcel);
        _fetchAndStoreBuildings(id, parcel.polygon);
      } else {
        setPickStatus(
          !searched ? `There is no parcel there. ${CLICK} inside the lot.`
            : searched.houseNumber && !searched.approximate ? `The pin may be off. ${CLICK} the lot.`
            : null,
        );
      }
    } catch (err) {
      if (isCurrent()) setPickStatus(err.message);
    } finally {
      if (isCurrent()) lookupRef.current = null;
    }
  };

  const handleFindLot = (found) => {
    handleStartPick();
    setPlace(found);
    lookUpAt(found.lon, found.lat, found);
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

  const parcelLoaded         = !!activeParcel && !isAddingNext;
  const canSubmit            = (activeParcel?.selectedEdgeIndices.length ?? 0) > 0;

  const runBlockedBy         = activeParcel?.loading ? 'Checking layouts…'
    : activeParcel?.footprintsLoading ? 'Looking up buildings…'
    : null;
  const showResults          = tab === 'results' && !isAddingNext && !!results && !activeParcel.loading;

  const hasSplitLines        = (activeParcel?.splitLines.length ?? 0) > 0;
  const selectedLots         = activeParcel?.results?.scenarios[activeParcel.selectedScenario]?.lots;
  const proposedLots         = hasSplitLines ? NO_LOTS : (selectedLots ?? NO_LOTS);

  return (
    <Layout
      hidePanel={pickMode || drawMode}
      onDropFiles={handleUploadFiles}
      map={(
        <MapView
          parcels={parcels}
          activeParcelId={activeParcelId}
          activeParcel={activeParcel}
          selectedEdgeIndices={activeParcel?.selectedEdgeIndices ?? []}
          editMode={editMode}
          pickMode={pickMode}
          pickStatus={pickStatus}
          drawMode={drawMode}
          drawNote={drawNote}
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
          onBaseMapChange={setBaseMapId}
          onFindPlace={setPlace}
          onPick={lookUpAt}
          onStartDraw={() => switchToTracing()}
          onStopDrawing={stopDrawing}
          onEdgeToggle={showResults || isAddingNext ? null : handleEdgeToggle}
          onDrawComplete={handleDrawComplete}
          onActivateParcel={handleActivateParcel}
          onParcelModified={handleParcelModified}
          onSplitLineAdded={handleSplitLineAdded}
        />
      )}
    >
      {parcelLoaded && (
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

      <Box key={showResults ? `results-${activeParcelId}` : isAddingNext ? 'next' : 'setup'} sx={{ flex: 1, minHeight: 0, overflowY: 'auto' }}>
        {apiError && (
          <Box ref={errorRef} sx={{ px: 2.5, pt: 2 }}>
            <Alert severity="error" onClose={() => setApiError(null)}>{apiError}</Alert>
          </Box>
        )}

        {parcels.length === 0 && (
          <WelcomePanel
            onLoadSample={handleLoadSample}
            onUploadFiles={handleUploadFiles}
            onStartPick={handleStartPick}
            onFindLot={handleFindLot}
          />
        )}

        {activeParcel && isAddingNext && (
          <NextParcelPanel
            currentLabel={activeParcel.label}
            onBack={finishNextParcel}
            onUploadFiles={handleUploadFiles}
            onStartPick={handleStartPick}
            onFindLot={handleFindLot}
          />
        )}

        {parcelLoaded && !showResults && (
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
            <Button fullWidth variant="outlined" startIcon={<AddIcon />} onClick={startNextParcel}>
              Check another parcel
            </Button>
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
        <ShareBar key={`share-${activeParcel.reportId ?? activeParcelId}`} reportId={activeParcel.reportId} onShare={handleShare}>
          <Button fullWidth startIcon={<AddIcon />} onClick={startNextParcel} sx={{ mt: 0.5 }}>
            Check another parcel
          </Button>
        </ShareBar>
      )}
    </Layout>
  );
}
