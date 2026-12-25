import { useState, useCallback, useRef, useEffect } from 'react';
import { Alert, Box, Button, CircularProgress, Snackbar, Tab, Tabs, Typography } from '@mui/material';
import MapView from './components/MapView';
import Layout, { Page } from './components/Layout';
import WelcomePanel from './components/WelcomePanel';
import { NextParcelPanel } from './components/AddParcel';
import Header from './components/Header';
import SiteTitle from './components/SiteTitle';
import SitesPage from './components/SitesPage';
import SiteDetailsDialog from './components/SiteDetailsDialog';
import EdgePanel from './components/EdgePanel';
import ZoningPanel from './components/ZoningPanel';
import SplitPanel from './components/SplitPanel';
import ResultsPanel from './components/ResultsPanel';
import ShareBar from './components/ShareBar';
import { CollapsibleSection, Facts, Step } from './components/shared';
import { useParcels } from './hooks/useParcels';
import {
  BASE_MAPS, CLICK, NEXT_PARCEL_HASH, SATELLITE, SITES_HASH, SOURCE_LABELS, formatAcres, formatFeet, formatSqft,
} from './config';
import { isSameAddress } from './geocode';
import { SAMPLE } from './sample';
import { DEFAULT_VIEW, nextDrawnLabel } from './sites';
import { ZONING_DEFAULTS, isZoningComplete } from './zoningFields';
import {
  parseFile, parseGeojson, feasibilityRequest, runFeasibility, computeSplit, createReport, fetchBuildings, lookupParcel,
} from './api';

const SPLIT_CHECK_DELAY_MS = 300;
const UNDO_MS = 8000;
const NOT_SAVED = 'This browser could not save your latest changes, so closing the page will lose them. '
  + 'Its storage may be full or blocked. Removing sites frees space.';
const NO_LOTS = [];
const NO_FLOOD_ZONES = [];

export default function App() {
  const {
    parcels, activeParcelId, activeParcel, isSaved, revision,
    add: addParcel, update, remove, restore, setActiveParcelId,
  } = useParcels(ZONING_DEFAULTS);

  const [pickMode, setPickMode]   = useState(false);
  const [pickStatus, setPickStatus] = useState(null);
  const [drawMode, setDrawMode]   = useState(false);
  const [drawNote, setDrawNote]   = useState(null);
  const [editMode, setEditMode]   = useState(false);
  const [splitMode, setSplitMode] = useState(false);
  const [apiError, setApiError]   = useState(null);
  const [tab, setTab]             = useState('setup');
  const [hash, setHash]           = useState(window.location.hash);
  const [sitesView, setSitesView] = useState(DEFAULT_VIEW);
  const [detailsId, setDetailsId] = useState(null);
  const [removed, setRemoved]     = useState(null);
  const [place, setPlace]         = useState(null);
  const [hoveredEdge, setHoveredEdge] = useState(null);
  const [baseMapId, setBaseMapId] = useState(BASE_MAPS[0].id);
  const lookupRef       = useRef(null);
  const baseMapBeforeDrawRef = useRef(null);  // set while picking or tracing on the photo
  const latestLookupRef = useRef({});
  const openIdRef       = useRef(activeParcelId);
  const zoningPanelRef  = useRef(null);
  const zoningRef       = useRef(null);
  const errorRef        = useRef(null);

  useEffect(() => { openIdRef.current = activeParcelId; }, [activeParcelId]);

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
      setHash(window.location.hash);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [stopDrawing]);

  const startNextParcel = () => { window.location.hash = NEXT_PARCEL_HASH; };

  const showParcel = useCallback(() => {
    if (window.location.hash === NEXT_PARCEL_HASH) window.history.replaceState(null, '', '/');
    else if (window.location.hash) window.history.pushState(null, '', '/');
    setHash('');
  }, []);

  const add = useCallback((...parcel) => {
    showParcel();
    setTab('setup');
    return addParcel(...parcel);
  }, [addParcel, showParcel]);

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
    const added = await Promise.all(Array.from(files).map(async (file) => {
      try {
        const data = await parseFile(file);
        const id = add('upload', file.name.replace(/\.[^.]+$/, ''), data);
        _fetchAndStoreBuildings(id, data.polygon);
        return true;
      } catch (err) {
        setApiError(`${file.name}: ${err.message}`);
        return false;
      }
    }));
    if (added.filter(Boolean).length > 1) window.location.hash = SITES_HASH;
  }, [add, _fetchAndStoreBuildings]);

  const handleDrawComplete = async (geojson) => {
    stopDrawing();
    setApiError(null);
    try {
      const data = await parseGeojson(geojson);
      const id = add('draw', nextDrawnLabel(parcels), data);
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
      if (openIdRef.current === activeParcelId) setTab('results');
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

  const openSite = useCallback((site) => {
    showParcel();
    setApiError(null);
    setActiveParcelId(site.id);
    setTab(site.results ? 'results' : 'setup');
    stopDrawing();
  }, [setActiveParcelId, stopDrawing, showParcel]);

  const handleActivateParcel = (id) => {
    if (id === activeParcelId) showParcel();
    else openSite(parcels.find((p) => p.id === id));
  };

  const handleEditShape = () => {
    setSplitMode(false);
    setEditMode((prev) => !prev);
  };

  const handleRemove = (sites) => {
    stopDrawing();
    remove(sites.map((s) => s.id));
    setRemoved(sites);
    window.location.hash = SITES_HASH;
  };

  const handleUndoRemove = () => {
    restore(removed);
    removed.filter((s) => s.footprintsLoading).forEach((s) => _fetchAndStoreBuildings(s.id, s.polygon4326));
    setRemoved(null);
  };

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

  const showSites            = hash === SITES_HASH || (hash === '' && parcels.length > 0 && !activeParcel);
  const isAddingNext         = hash === NEXT_PARCEL_HASH;
  const parcelLoaded         = !!activeParcel && !isAddingNext;
  const canSubmit            = (activeParcel?.selectedEdgeIndices.length ?? 0) > 0;

  const runBlockedBy         = activeParcel?.loading ? 'Checking layouts…'
    : activeParcel?.footprintsLoading ? 'Looking up buildings…'
    : null;
  const showResults          = tab === 'results' && !isAddingNext && !!results && !activeParcel.loading;

  const roadFt               = activeParcel?.edges
    .filter((e) => activeParcel.selectedEdgeIndices.includes(e.index))
    .reduce((sum, e) => sum + e.length_ft, 0);

  const hasSplitLines        = (activeParcel?.splitLines.length ?? 0) > 0;
  const selectedLots         = activeParcel?.results?.scenarios[activeParcel.selectedScenario]?.lots;
  const proposedLots         = hasSplitLines ? NO_LOTS : (selectedLots ?? NO_LOTS);

  const detailsSite          = parcels.find((p) => p.id === detailsId);
  const overlays = (
    <>
      {detailsSite && (
        <SiteDetailsDialog
          site={detailsSite}
          onSave={(details) => { update(detailsId, details); setDetailsId(null); }}
          onClose={() => setDetailsId(null)}
        />
      )}
      <Snackbar
        key={removed?.[0].id}
        open={removed !== null}
        autoHideDuration={UNDO_MS}
        onClose={(_, reason) => { if (reason !== 'clickaway') setRemoved(null); }}
        message={removed?.length === 1 ? `Removed ${removed[0].label}` : `Removed ${removed?.length} sites`}
        action={<Button color="inherit" onClick={handleUndoRemove}>Undo</Button>}
      />
    </>
  );

  if (showSites) {
    return (
      <Page header={<Header showNew={parcels.length > 0} />} onDropFiles={handleUploadFiles}>
        <SitesPage
          sites={parcels}
          view={sitesView}
          onViewChange={setSitesView}
          error={apiError ?? (isSaved ? null : NOT_SAVED)}
          onCloseError={apiError ? () => setApiError(null) : undefined}
          onOpen={openSite}
          onAdd={startNextParcel}
          onEditDetails={(site) => setDetailsId(site.id)}
          onRemove={handleRemove}
        />
        {overlays}
      </Page>
    );
  }

  return (
    <Layout
      key={revision}
      header={(
        <Header
          trail={parcelLoaded && (
            <SiteTitle
              site={activeParcel}
              onEditDetails={(site) => setDetailsId(site.id)}
              onRemove={(site) => handleRemove([site])}
            />
          )}
          showNew={parcelLoaded}
        />
      )}
      hidePanel={pickMode || drawMode}
      onDropFiles={handleUploadFiles}
      map={(
        <MapView
          parcels={parcels}
          activeParcelId={activeParcelId}
          activeParcel={activeParcel}
          selectedEdgeIndices={activeParcel?.selectedEdgeIndices ?? []}
          hoveredEdgeIndex={hoveredEdge}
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
        <Facts
          sx={{ px: 2.5, pt: 2, pb: 1 }}
          items={[
            { label: 'Area', value: formatSqft(activeParcel.areaSqft) },
            { label: 'Acres', value: formatAcres(activeParcel.areaSqft) },
            { label: 'Zoning', value: activeParcel.zoningForm.district_code.trim() || 'Not set' },
            { label: 'Outline', value: activeParcel.credit ?? SOURCE_LABELS[activeParcel.source] },
          ]}
        />
      )}

      {parcelLoaded && (
        <Tabs
          value={showResults ? 'results' : 'setup'}
          onChange={(_, value) => setTab(value)}
          variant="fullWidth"
          sx={{ flexShrink: 0, borderBottom: '1px solid', borderColor: 'divider' }}
        >
          <Tab value="setup" label="Parcel and rules" />
          <Tab value="results" label="Results" disabled={!results} />
        </Tabs>
      )}

      <Box key={showResults ? `results-${activeParcelId}` : isAddingNext ? 'next' : `setup-${activeParcelId}`} sx={{ flex: 1, minHeight: 0, overflowY: 'auto' }}>
        {apiError && (
          <Box ref={errorRef} sx={{ px: 2.5, pt: 2 }}>
            <Alert severity="error" onClose={() => setApiError(null)}>{apiError}</Alert>
          </Box>
        )}

        {!isSaved && <Alert severity="warning" sx={{ mx: 2.5, mt: 2 }}>{NOT_SAVED}</Alert>}

        {parcels.length === 0 && (
          <WelcomePanel
            onLoadSample={handleLoadSample}
            onUploadFiles={handleUploadFiles}
            onStartPick={handleStartPick}
            onFindLot={handleFindLot}
          />
        )}

        {parcels.length > 0 && isAddingNext && (
          <NextParcelPanel
            backLabel={activeParcel?.label}
            onBack={showParcel}
            onUploadFiles={handleUploadFiles}
            onStartPick={handleStartPick}
            onFindLot={handleFindLot}
          />
        )}

        {parcelLoaded && !showResults && (
          <>
            {activeParcel.notes && (
              <Typography
                variant="body2"
                sx={{ px: 2.5, py: 1.5, borderBottom: '1px solid', borderColor: 'divider', whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}
              >
                {activeParcel.notes}
              </Typography>
            )}
            <Step
              number={1}
              title="Outline"
              isDone
              action={<Button onClick={handleEditShape} sx={{ my: -0.5, mr: -1, ml: 'auto' }}>{editMode ? 'Stop editing' : 'Edit shape'}</Button>}
            />
            <Step number={2} title="Road side" isDone={canSubmit} summary={`${formatFeet(roadFt)} on the road`}>
              <EdgePanel
                key={activeParcelId}
                edges={activeParcel.edges}
                selectedEdgeIndices={activeParcel.selectedEdgeIndices}
                onToggleEdge={handleEdgeToggle}
                onHoverEdge={setHoveredEdge}
              />
            </Step>
            <Box ref={zoningRef} component="form" id="zoning-form" noValidate onSubmit={handleRun}>
              <Step number={3} title="Zoning rules" isDone={isZoningComplete(zoningForm)}>
                <ZoningPanel
                  key={activeParcelId}
                  ref={zoningPanelRef}
                  onSubmit={handleZoningSubmit}
                  initialValues={activeParcel.zoningForm}
                  onFormChange={handleZoningChange}
                />
              </Step>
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
        <ShareBar key={`share-${activeParcel.reportId ?? activeParcelId}`} reportId={activeParcel.reportId} onShare={handleShare} />
      )}
      {overlays}
    </Layout>
  );
}
