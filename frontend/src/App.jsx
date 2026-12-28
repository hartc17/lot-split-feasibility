import { useState, useCallback, useMemo, useRef, useEffect } from 'react';
import { Alert, Box, Button, Snackbar, Tab, Tabs, Typography, useMediaQuery } from '@mui/material';
import MapView from './components/MapView';
import Layout, { Page } from './components/Layout';
import WelcomePanel from './components/WelcomePanel';
import { MapMethodSwitch } from './components/AddMethods';
import { NextParcelPanel } from './components/AddParcel';
import Header from './components/Header';
import SiteTitle from './components/SiteTitle';
import SitesPage from './components/SitesPage';
import SiteDetailsDialog from './components/SiteDetailsDialog';
import RoadSideStep from './components/RoadSideStep';
import ZoningPanel from './components/ZoningPanel';
import ZoningFound from './components/ZoningFound';
import SplitPanel from './components/SplitPanel';
import ResultsPanel from './components/ResultsPanel';
import RunBar from './components/RunBar';
import ShareBar from './components/ShareBar';
import { CollapsibleSection, Step } from './components/shared';
import { useParcels } from './hooks/useParcels';
import {
  BASE_MAPS, CLICK, NEXT_PARCEL_HASH, SATELLITE, SITES_HASH, SOURCE_LABELS, formatAcres, formatSqft,
} from './config';
import { isSameAddress } from './geocode';
import { SAMPLE } from './sample';
import { parcelSides, roadSides } from './sides';
import { DEFAULT_VIEW, firstLayout, nextDrawnLabel, rulesToCopy, withSplitLines } from './sites';
import { fillRules } from './zoning';
import { ZONING_DEFAULTS, isZoningComplete, parseForm } from './zoningFields';
import {
  parseFile, parseGeojson, feasibilityRequest, runFeasibility, computeSplit, createReport, fetchBuildings, lookUpZoning, lookupParcel,
} from './api';

const SPLIT_CHECK_DELAY_MS = 300;
const RECHECK_DELAY_MS = 700; // Long enough to finish typing a number.
const UNDO_MS = 8000;
const SLOW_LOOKUP_MS = 3000;
const NOT_SAVED = 'This browser could not save your latest changes, so closing the page will lose them. '
  + 'Its storage may be full or blocked. Removing sites frees space.';
const NO_LOTS = [];
const NO_FLOOD_ZONES = [];

export default function App() {
  const isNarrow = useMediaQuery((theme) => theme.breakpoints.down('md'));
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
  const [hoveredSide, setHoveredSide] = useState(null);
  const [isRoadMissing, setIsRoadMissing] = useState(false);
  const [queued, setQueued]       = useState(null); // {id, isRecheck}: a check waiting for typing or buildings
  const [readingShapeId, setReadingShapeId] = useState(null); // site whose edited outline is being read
  const [pressedEarlyId, setPressedEarlyId] = useState(null); // site whose check was asked for during its zoning lookup
  const [baseMapId, setBaseMapId] = useState(BASE_MAPS[0].id);
  const lookupRef       = useRef(null);
  const baseMapBeforeDrawRef = useRef(null);  // set while picking or drawing on the photo
  const latestLookupRef = useRef({});
  const latestRunRef    = useRef({});
  const latestShapeRef  = useRef({});
  const zoningAskedRef  = useRef({}); // site id -> the outline its running zoning lookup is about
  const openIdRef       = useRef(activeParcelId);
  const zoningPanelRef  = useRef(null);
  const roadRef         = useRef(null);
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
    stopDrawing();
    showParcel();
    setTab('setup');
    setIsRoadMissing(false);
    setPressedEarlyId(null);
    return addParcel(...parcel);
  }, [addParcel, showParcel, stopDrawing]);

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

  /** Changes what a check depends on. A site that already had an answer gets a new one by itself. */
  const editSite = (change) => {
    if (!activeParcel) return;
    delete latestRunRef.current[activeParcelId]; // A check of the old values must not land.
    if (activeParcel.results || activeParcel.loading || queued?.id === activeParcelId) {
      setQueued({ id: activeParcelId, isRecheck: true });
    }
    update(activeParcelId, (site) => ({
      ...(typeof change === 'function' ? change(site) : change),
      results: null,
      reportId: null,
      loading: false,
      splitSections: null,
    }));
  };

  const handleSideToggle = (sideEdges) => {
    const { selectedEdgeIndices: selected } = activeParcel;
    const isPicked = sideEdges.some((i) => selected.includes(i));
    setIsRoadMissing(false);
    editSite({
      selectedEdgeIndices: isPicked ? selected.filter((i) => !sideEdges.includes(i)) : [...selected, ...sideEdges],
    });
  };

  const handleZoningChange = (values) => editSite({ zoningForm: values });

  const runCheck = useCallback(async (site, road, showWhenDone) => {
    const run = Symbol(site.id);
    latestRunRef.current[site.id] = run;
    const isLatest = () => latestRunRef.current[site.id] === run;
    update(site.id, { loading: true, results: null });
    setApiError(null);
    try {
      const sent = feasibilityRequest({
        geometry: site.polygon4326,
        frontageEdgeIndices: road,
        zoning: parseForm(site.zoningForm),
        splitLines: site.splitLines.map((l) => l.geometry4326),
        footprints: site.footprintsDataGap ? null : site.footprints,
        zoningContext: site.zoning?.context,
      });
      const data = await runFeasibility(sent);
      if (!isLatest()) return;
      update(site.id, { results: data, request: sent, reportId: null, selectedScenario: firstLayout(data), loading: false });
      if (showWhenDone && openIdRef.current === site.id) setTab('results');
    } catch (err) {
      if (!isLatest()) return;
      update(site.id, { loading: false });
      setApiError(err.message);
    }
  }, [update]);

  const handleShare = async () => {
    const { id, label, request: shared } = activeParcel;
    const report = await createReport(label, withSplitLines(shared, splitLines));
    // The site can change while the link is made, and then the link is for an older answer.
    update(id, (site) => (site.request === shared && site.splitLines === splitLines ? { reportId: report.id } : {}));
  };

  const handleParcelModified = async (geojson) => {
    if (!activeParcelId) return;
    setApiError(null);
    // Replies can come back out of order, and only the last shape drawn counts.
    const edit = Symbol(activeParcelId);
    latestShapeRef.current[activeParcelId] = edit;
    const isLatest = () => latestShapeRef.current[activeParcelId] === edit;
    setReadingShapeId(activeParcelId);
    try {
      const data = await parseGeojson(geojson);
      if (!isLatest()) return;
      editSite((site) => ({
        polygon4326:         data.polygon,
        edges:               data.edges,
        areaSqft:            data.area_sqft,
        // Moving a corner keeps the edge numbers. Adding or removing one shifts them.
        selectedEdgeIndices: data.edges.length === site.edges.length ? site.selectedEdgeIndices : [],
        splitLines:          [],
        footprints:          [],
        zoning:              undefined,
        footprintsDataGap:   false,
      }));
      _fetchAndStoreBuildings(activeParcelId, data.polygon);
    } catch (err) {
      if (!isLatest()) return;
      // A new copy makes the map draw the saved shape again.
      update(activeParcelId, (site) => ({ polygon4326: { ...site.polygon4326 } }));
      setApiError(err.message);
    } finally {
      if (isLatest()) setReadingShapeId(null);
    }
  };

  const openSite = useCallback((site) => {
    showParcel();
    setApiError(null);
    setIsRoadMissing(false);
    setPressedEarlyId(null);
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
  const sides = useMemo(() => (edges ? parcelSides(polygon4326, edges) : []), [polygon4326, edges]);
  const road  = useMemo(() => roadSides(sides, selectedEdgeIndices ?? []), [sides, selectedEdgeIndices]);
  const roadEdges     = useMemo(() => road.flatMap((s) => s.edges), [road]);
  const isReady       = road.length > 0 && isZoningComplete(zoningForm);
  const canCheckSplit = splitLines?.length > 0 && isReady;
  const isQueued      = queued !== null && queued.id === activeParcelId;

  // Covers a new site, a new outline, a refresh during the lookup, and sites saved before lookups existed.
  const isZoningUnknown = !!activeParcel && activeParcel.zoning === undefined;
  useEffect(() => {
    if (!isZoningUnknown || zoningAskedRef.current[activeParcelId] === polygon4326) return;
    zoningAskedRef.current[activeParcelId] = polygon4326;
    (async () => {
      let answer;
      try {
        answer = await lookUpZoning(polygon4326);
      } catch {
        answer = { failed: true };
      }
      if (zoningAskedRef.current[activeParcelId] === polygon4326) delete zoningAskedRef.current[activeParcelId];
      update(activeParcelId, (site) => {
        if (site.polygon4326 !== polygon4326) return {};
        // Results stay with the rules they came from, and a failed lookup says nothing about the old ones.
        if (site.results || site.loading || answer.failed) return { zoning: answer };
        const { form, filled } = fillRules(site.zoningForm, answer.zoning, site.filledRules);
        return { zoning: answer, zoningForm: form, filledRules: filled };
      });
    })();
  }, [isZoningUnknown, activeParcelId, polygon4326, update]);

  // Every change starts the wait again, and a check never runs before the buildings and zoning are known.
  const isLookingUp = footprintsLoading || isZoningUnknown || readingShapeId === activeParcelId;
  useEffect(() => {
    if (!isQueued || !isReady || isLookingUp) return undefined;
    const timer = setTimeout(() => {
      setQueued(null);
      runCheck(activeParcel, roadEdges, !queued.isRecheck);
    }, queued.isRecheck ? RECHECK_DELAY_MS : 0);
    return () => clearTimeout(timer);
  }, [isQueued, queued, isReady, isLookingUp, activeParcel, roadEdges, runCheck]);

  // Rechecks the user's own split lines whenever anything they depend on changes.
  useEffect(() => {
    if (!canCheckSplit) return undefined;
    let isLatest = true;
    const timer = setTimeout(async () => {
      update(activeParcelId, { splitSectionsLoading: true });
      try {
        const footprintsKnown = !footprintsLoading && !footprintsDataGap;
        const splitSections = await computeSplit(
          polygon4326, roadEdges, zoningForm,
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
    canCheckSplit, activeParcelId, polygon4326, roadEdges, zoningForm, splitLines,
    footprints, footprintsLoading, footprintsDataGap, update,
  ]);

  const setSplitLines = useCallback((lines) => {
    if (!activeParcelId) return;
    // The suggested layouts do not depend on these lines, so the results stay.
    update(activeParcelId, { splitLines: lines, splitSections: null, reportId: null });
  }, [activeParcelId, update]);

  const handleSplitLineAdded = useCallback((geometry4326) => {
    stopDrawing();
    setSplitLines([...(splitLines ?? []), { id: crypto.randomUUID(), geometry4326 }]);
  }, [splitLines, setSplitLines, stopDrawing]);

  const handleSplitLineRemoved = useCallback((lineId) => {
    setSplitLines(splitLines.filter((l) => l.id !== lineId));
  }, [splitLines, setSplitLines]);

  const handleSplitLinesClear = useCallback(() => setSplitLines([]), [setSplitLines]);

  const activeMethod = pickMode ? 'pick' : drawMode ? 'draw' : null;

  /** Starts picking or drawing, or switches between them. `note` says why the app chose to draw. */
  const startMethod = (method, note = null) => {
    if (!baseMapBeforeDrawRef.current) {
      baseMapBeforeDrawRef.current = baseMapId;
      setBaseMapId(SATELLITE);
    }
    lookupRef.current = null;
    setPickStatus(null);
    setPickMode(method === 'pick');
    setDrawMode(method === 'draw');
    setDrawNote(note);
  };

  // Given a searched place, only a parcel with the same house number is taken without asking.
  const lookUpAt = async (lon, lat, searched = null) => {
    if (lookupRef.current) return;
    const lookup = Symbol('lookup');
    lookupRef.current = lookup;
    const isCurrent = () => lookupRef.current === lookup;
    setPickStatus('Finding the parcel…');
    const slowTimer = setTimeout(() => {
      if (isCurrent()) setPickStatus('Still looking. The public parcel server is sometimes slow.');
    }, SLOW_LOOKUP_MS);
    try {
      const { covered, parcel } = await lookupParcel(lon, lat);
      if (!isCurrent()) return;
      if (!covered) {
        startMethod('draw', 'There are no parcel outlines for this area yet. ');
      } else if (parcel && (!searched || isSameAddress(searched, parcel))) {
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
      clearTimeout(slowTimer);
      if (isCurrent()) lookupRef.current = null;
    }
  };

  const handleFindLot = (found) => {
    setPlace(found);
    // Someone who chose to draw only wants the map moved.
    if (drawMode && !drawNote) return;
    startMethod('pick');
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
    setPressedEarlyId(null);
    if (activeParcel.loading || (isQueued && !queued.isRecheck)) return;
    if (road.length === 0) {
      setIsRoadMissing(true);
      roadRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      return;
    }
    if (isZoningUnknown) {
      setPressedEarlyId(activeParcelId); // The lookup may fill in the empty fields.
      return;
    }
    const form = e.currentTarget;
    const problem = zoningPanelRef.current.showProblems();
    if (problem) {
      // The field may be in a part of the form that is just opening.
      setTimeout(() => form.elements[problem].focus());
    } else {
      stopDrawing();
      setQueued({ id: activeParcelId, isRecheck: false });
    }
  };

  const isWaitingForZoning = isZoningUnknown && pressedEarlyId === activeParcelId;
  useEffect(() => {
    if (pressedEarlyId === activeParcelId && !isZoningUnknown) document.getElementById('zoning-form')?.requestSubmit();
  }, [pressedEarlyId, isZoningUnknown, activeParcelId]);

  const showSites            = hash === SITES_HASH || (hash === '' && parcels.length > 0 && !activeParcel);
  const isAddingNext         = hash === NEXT_PARCEL_HASH;
  const parcelLoaded         = !!activeParcel && !isAddingNext;
  const isRechecking         = isQueued && queued.isRecheck && isReady;
  const runStatus            = isWaitingForZoning ? 'Looking up the zoning…'
    : isQueued && isReady && isLookingUp ? 'Looking up buildings and zoning…'
    : activeParcel?.loading || (isQueued && isReady) ? 'Checking layouts…'
    : null;
  const showResults          = tab === 'results' && !isAddingNext && !!results && !activeParcel.loading;

  const hasSplitLines        = (activeParcel?.splitLines.length ?? 0) > 0;
  const selectedLots         = activeParcel?.results?.scenarios[activeParcel.selectedScenario]?.lots;
  const proposedLots         = hasSplitLines ? NO_LOTS : (selectedLots ?? NO_LOTS);

  const addParcelProps = {
    activeMethod,
    onStartMethod: (method) => { if (method !== activeMethod) startMethod(method); },
    onUploadFiles: handleUploadFiles,
    onFindLot:     handleFindLot,
  };
  const handleBack = () => { stopDrawing(); showParcel(); };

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
      giveMapRoom={isNarrow && activeMethod !== null}
      onDropFiles={handleUploadFiles}
      map={(
        <MapView
          parcels={parcels}
          activeParcelId={activeParcelId}
          activeParcel={activeParcel}
          selectedEdgeIndices={activeParcel?.selectedEdgeIndices ?? []}
          hoveredSide={hoveredSide}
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
          onStopDrawing={stopDrawing}
          onSideToggle={showResults || isAddingNext ? null : handleSideToggle}
          onDrawComplete={handleDrawComplete}
          onActivateParcel={handleActivateParcel}
          onParcelModified={handleParcelModified}
          onSplitLineAdded={handleSplitLineAdded}
        />
      )}
    >
      {parcelLoaded && (
        <Box sx={{ display: 'flex', alignItems: 'baseline', gap: 1, px: 2.5, pt: 1.75, flexShrink: 0 }}>
          <Typography sx={{ fontSize: 16, fontWeight: 650 }}>{formatSqft(activeParcel.areaSqft)}</Typography>
          <Typography variant="body2" color="text.secondary">{formatAcres(activeParcel.areaSqft)} acres</Typography>
          <Typography variant="body2" noWrap sx={{ ml: 'auto', fontWeight: 600 }}>{zoningForm.district_code.trim()}</Typography>
        </Box>
      )}

      {parcelLoaded && (
        <Tabs
          value={showResults ? 'results' : 'setup'}
          onChange={(_, value) => setTab(value)}
          variant="fullWidth"
          sx={{ flexShrink: 0, borderBottom: '1px solid', borderColor: 'divider' }}
        >
          <Tab value="setup" label="Parcel and rules" />
          <Tab value="results" label="Results" disabled={!results && !isRechecking && !activeParcel.loading} />
        </Tabs>
      )}

      <Box key={showResults ? `results-${activeParcelId}` : isAddingNext ? 'next' : `setup-${activeParcelId}`} sx={{ flex: 1, minHeight: 0, overflowY: 'auto' }}>
        {apiError && (
          <Box ref={errorRef} sx={{ px: 2.5, pt: 2 }}>
            <Alert severity="error" onClose={() => setApiError(null)}>{apiError}</Alert>
          </Box>
        )}

        {!isSaved && <Alert severity="warning" sx={{ mx: 2.5, mt: 2 }}>{NOT_SAVED}</Alert>}

        {!parcelLoaded && isNarrow && activeMethod && (
          <MapMethodSwitch active={activeMethod} onStart={addParcelProps.onStartMethod} />
        )}

        {!parcelLoaded && !(isNarrow && activeMethod) && (
          parcels.length === 0
            ? <WelcomePanel onLoadSample={handleLoadSample} {...addParcelProps} />
            : <NextParcelPanel backLabel={activeParcel?.label} onBack={handleBack} {...addParcelProps} />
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
              summary={activeParcel.credit ?? SOURCE_LABELS[activeParcel.source]}
              action={<Button onClick={handleEditShape}>{editMode ? 'Stop editing' : 'Edit shape'}</Button>}
            />
            <Box ref={roadRef}>
              <RoadSideStep
                key={activeParcelId}
                sides={sides}
                selectedEdgeIndices={selectedEdgeIndices}
                isMissing={isRoadMissing}
                onToggleSide={handleSideToggle}
                onHoverSide={setHoveredSide}
              />
            </Box>
            <Box component="form" id="zoning-form" noValidate onSubmit={handleRun}>
              <Step number={3} title="Zoning rules" isDone={isZoningComplete(zoningForm)}>
                <ZoningPanel
                  key={activeParcelId}
                  ref={zoningPanelRef}
                  form={zoningForm}
                  onFormChange={handleZoningChange}
                  copyFrom={rulesToCopy(parcels, activeParcel)}
                >
                  <ZoningFound lookup={activeParcel.zoning} onRetry={() => update(activeParcelId, { zoning: undefined })} />
                </ZoningPanel>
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
                hasDepthRule={!!parseForm(zoningForm).min_lot_depth_ft}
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
            rules={request.zoning}
            ownSplit={activeParcel.splitSections}
            selectedScenario={activeParcel.selectedScenario}
            onSelectScenario={(i) => update(activeParcelId, { selectedScenario: i })}
            onChangeRules={() => setTab('setup')}
          />
        )}
      </Box>

      {parcelLoaded && !showResults && (
        <RunBar results={results} status={runStatus} onShowResults={() => setTab('results')} />
      )}

      {showResults && (
        <ShareBar key={`share-${activeParcel.reportId ?? activeParcelId}`} reportId={activeParcel.reportId} onShare={handleShare} />
      )}
      {overlays}
    </Layout>
  );
}
