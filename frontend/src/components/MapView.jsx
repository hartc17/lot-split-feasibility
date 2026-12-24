import { useEffect, useRef } from 'react';
import Map from 'ol/Map';
import View from 'ol/View';
import { getCenter } from 'ol/extent';
import TileLayer from 'ol/layer/Tile';
import VectorSource from 'ol/source/Vector';
import { transformExtent } from 'ol/proj';
import Draw from 'ol/interaction/Draw';
import Modify from 'ol/interaction/Modify';
import Collection from 'ol/Collection';
import { defaults as defaultControls } from 'ol/control';
import ScaleLine from 'ol/control/ScaleLine';
import { useMapLayers } from '../hooks/useMapLayers';
import MapControls from './MapControls';
import { BASE_MAPS } from '../config';
import { showBaseMap } from '../baseMaps';

const CONTINENTAL_US = transformExtent([-125, 24.5, -66.5, 49.5], 'EPSG:4326', 'EPSG:3857');

export default function MapView({
  parcels,
  activeParcelId,
  activeParcel,
  selectedEdgeIndices,
  editMode,
  drawMode,
  splitMode,
  splitLines,
  splitSections,
  proposedLots,
  floodZones,
  footprints,
  footprintsConflict,
  onEdgeToggle,
  onDrawComplete,
  onActivateParcel,
  onParcelModified,
  onSplitLineAdded,
}) {
  const containerRef          = useRef(null);
  const mapRef                = useRef(null);
  const baseTileLayerRef      = useRef(null);
  const drawInteractionRef    = useRef(null);
  const splitDrawInterRef     = useRef(null);
  const modifyInteractionRef  = useRef(null);
  const selectedIdxRef        = useRef([]);
  const activeIdRef           = useRef(null);
  const parcelFeaturesRef     = useRef({});

  const onEdgeToggleRef      = useRef(onEdgeToggle);
  const onDrawCompleteRef    = useRef(onDrawComplete);
  const onActivateParcelRef  = useRef(onActivateParcel);
  const onParcelModifiedRef  = useRef(onParcelModified);
  const onSplitLineAddedRef  = useRef(onSplitLineAdded);

  useEffect(() => { onEdgeToggleRef.current     = onEdgeToggle; },     [onEdgeToggle]);
  useEffect(() => { onDrawCompleteRef.current   = onDrawComplete; },   [onDrawComplete]);
  useEffect(() => { onActivateParcelRef.current = onActivateParcel; }, [onActivateParcel]);
  useEffect(() => { onParcelModifiedRef.current = onParcelModified; }, [onParcelModified]);
  useEffect(() => { onSplitLineAddedRef.current = onSplitLineAdded; }, [onSplitLineAdded]);

  const {
    parcelLayerRef, edgeLayerRef, edgeSourceRef,
    splitLineLayerRef, splitSectionLayerRef, proposedLotLayerRef, floodZoneLayerRef, footprintLayerRef,
    addParcelToMap, removeParcelFromMap, updateEdges,
    updateSplitLines, updateSplitSections, updateProposedLots, updateFloodZones, updateFootprints,
  } = useMapLayers(activeIdRef, selectedIdxRef);

  // Map lifecycle — runs once
  useEffect(() => {
    const edgeLayer   = edgeLayerRef.current;
    const edgeSource  = edgeSourceRef.current;
    const parcelLayer = parcelLayerRef.current;

    const baseLayer = new TileLayer();
    showBaseMap(baseLayer, BASE_MAPS[0]);
    baseTileLayerRef.current = baseLayer;

    const map = new Map({
      target: containerRef.current,
      controls: defaultControls({ zoom: false }).extend([
        new ScaleLine({ units: 'us' }),
      ]),
      layers: [
        baseLayer,
        floodZoneLayerRef.current,
        splitSectionLayerRef.current,
        footprintLayerRef.current,
        parcelLayer,
        proposedLotLayerRef.current,
        edgeLayer,
        splitLineLayerRef.current,
      ],
      view: new View({ center: getCenter(CONTINENTAL_US), zoom: 4 }),
    });
    map.getView().fit(CONTINENTAL_US, { size: map.getSize() });
    mapRef.current = map;

    // While drawing, clicks place points and must not also select edges or parcels.
    const isDrawing = () => drawInteractionRef.current !== null || splitDrawInterRef.current !== null;

    map.on('pointermove', (evt) => {
      const hit = !isDrawing() && map.forEachFeatureAtPixel(evt.pixel, (f) => f, {
        layerFilter: (l) => l === edgeLayer,
      });
      edgeSource.getFeatures().forEach((f) => f.set('hovered', f === hit, true));
      edgeLayer.changed();
      map.getTargetElement().style.cursor = hit ? 'pointer' : '';
    });

    map.on('click', (evt) => {
      if (isDrawing()) return;
      const edgeFeature = map.forEachFeatureAtPixel(evt.pixel, (f) => f, {
        layerFilter: (l) => l === edgeLayer,
      });
      if (edgeFeature) {
        onEdgeToggleRef.current(edgeFeature.get('edgeIndex'));
        return;
      }
      const parcelFeature = map.forEachFeatureAtPixel(evt.pixel, (f) => f, {
        layerFilter: (l) => l === parcelLayer,
      });
      onActivateParcelRef.current(parcelFeature?.get('parcelId') ?? null);
    });

    return () => map.setTarget(null);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Sync selectedEdgeIndices ref
  useEffect(() => {
    selectedIdxRef.current = selectedEdgeIndices;
    edgeLayerRef.current?.changed();
  }, [selectedEdgeIndices]); // eslint-disable-line react-hooks/exhaustive-deps

  // Sync parcel list to map (add/remove features); runs before active-parcel effect
  useEffect(() => {
    const registry = parcelFeaturesRef.current;
    const nextIds  = new Set(parcels.map((p) => p.id));

    parcels.forEach((p) => {
      if (!(p.id in registry)) {
        registry[p.id] = addParcelToMap(p.id, p.polygon4326);
      }
    });

    Object.keys(registry).forEach((id) => {
      if (!nextIds.has(id)) {
        removeParcelFromMap(id);
        delete registry[id];
      }
    });
  }, [parcels]); // eslint-disable-line react-hooks/exhaustive-deps

  // Sync active parcel: update ref, refresh layer, fly to extent
  useEffect(() => {
    activeIdRef.current = activeParcelId;
    parcelLayerRef.current?.changed();

    const activeFeature = activeParcelId ? parcelFeaturesRef.current[activeParcelId] : null;
    if (activeFeature && mapRef.current) {
      mapRef.current.getView().fit(activeFeature.getGeometry().getExtent(), {
        padding: [60, 60, 60, 60], duration: 300, maxZoom: 19.5,
      });
    }
  }, [activeParcelId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Manage Modify interaction based on editMode + activeParcelId
  useEffect(() => {
    const map = mapRef.current;
    if (modifyInteractionRef.current && map) {
      map.removeInteraction(modifyInteractionRef.current);
      modifyInteractionRef.current = null;
    }
    if (!editMode || !activeParcelId || !map) return;
    const activeFeature = parcelFeaturesRef.current[activeParcelId];
    if (!activeFeature) return;
    const collection = new Collection([activeFeature]);
    const modify     = new Modify({ features: collection });
    modify.on('modifyend', () => {
      const geom = activeFeature.getGeometry().clone().transform('EPSG:3857', 'EPSG:4326');
      onParcelModifiedRef.current({ type: 'Polygon', coordinates: geom.getCoordinates() });
    });
    map.addInteraction(modify);
    modifyInteractionRef.current = modify;
  }, [editMode, activeParcelId]);

  // Re-sync edge layer when the active parcel's edges change (e.g. after shape edit + reparse)
  useEffect(() => {
    const activeFeature = activeParcelId
      ? parcelFeaturesRef.current[activeParcelId]
      : null;
    updateEdges(activeParcel?.edges ?? [], activeFeature);
  }, [activeParcel?.edges, activeParcelId]); // eslint-disable-line react-hooks/exhaustive-deps -- updateEdges is stable

  // Draw interaction (parcel) — stays active after each drawend for multi-draw
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (drawMode) {
      if (drawInteractionRef.current) return;
      const interaction = new Draw({ source: new VectorSource(), type: 'Polygon' });
      interaction.on('drawend', (evt) => {
        const geom = evt.feature.getGeometry().clone().transform('EPSG:3857', 'EPSG:4326');
        onDrawCompleteRef.current({ type: 'Polygon', coordinates: geom.getCoordinates() });
      });
      map.addInteraction(interaction);
      drawInteractionRef.current = interaction;
    } else {
      if (drawInteractionRef.current) {
        map.removeInteraction(drawInteractionRef.current);
        drawInteractionRef.current = null;
      }
    }
  }, [drawMode]);

  // Split-line draw interaction — exclusive with drawMode/editMode
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (splitMode) {
      if (splitDrawInterRef.current) return;
      const interaction = new Draw({ source: new VectorSource(), type: 'LineString', maxPoints: 2 });
      interaction.on('drawend', (evt) => {
        const geom = evt.feature.getGeometry().clone().transform('EPSG:3857', 'EPSG:4326');
        onSplitLineAddedRef.current({ type: 'LineString', coordinates: geom.getCoordinates() });
      });
      map.addInteraction(interaction);
      splitDrawInterRef.current = interaction;
    } else {
      if (splitDrawInterRef.current) {
        map.removeInteraction(splitDrawInterRef.current);
        splitDrawInterRef.current = null;
      }
    }
  }, [splitMode]);

  // Sync split lines layer from React state (source of truth)
  useEffect(() => {
    updateSplitLines(splitLines ?? []);
  }, [splitLines]); // eslint-disable-line react-hooks/exhaustive-deps -- updateSplitLines is stable

  // Sync split section overlays from API result
  useEffect(() => {
    updateSplitSections(splitSections ?? null);
  }, [splitSections]); // eslint-disable-line react-hooks/exhaustive-deps -- updateSplitSections is stable

  // Sync the lots of the scenario selected in the results panel
  useEffect(() => {
    updateProposedLots(proposedLots);
  }, [proposedLots]); // eslint-disable-line react-hooks/exhaustive-deps -- updateProposedLots is stable

  // Sync flood zones from API result
  useEffect(() => {
    updateFloodZones(floodZones);
  }, [floodZones]); // eslint-disable-line react-hooks/exhaustive-deps -- updateFloodZones is stable

  // Sync footprint layer
  useEffect(() => {
    updateFootprints(footprints ?? [], footprintsConflict ?? false);
  }, [footprints, footprintsConflict]); // eslint-disable-line react-hooks/exhaustive-deps -- updateFootprints is stable

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%' }}>
      <div ref={containerRef} style={{ width: '100%', height: '100%' }} />
      <MapControls
        mapRef={mapRef}
        baseTileLayerRef={baseTileLayerRef}
        parcelLayerRef={parcelLayerRef}
        edgeLayerRef={edgeLayerRef}
        splitLineLayerRef={splitLineLayerRef}
        splitSectionLayerRef={splitSectionLayerRef}
        proposedLotLayerRef={proposedLotLayerRef}
        floodZoneLayerRef={floodZoneLayerRef}
        footprintLayerRef={footprintLayerRef}
      />
    </div>
  );
}
