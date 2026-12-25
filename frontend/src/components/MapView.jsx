import { useEffect, useRef, useState } from 'react';
import { Button } from '@mui/material';
import Map from 'ol/Map';
import View from 'ol/View';
import { getCenter } from 'ol/extent';
import TileLayer from 'ol/layer/Tile';
import VectorSource from 'ol/source/Vector';
import { fromLonLat, toLonLat, transformExtent } from 'ol/proj';
import Draw from 'ol/interaction/Draw';
import Modify from 'ol/interaction/Modify';
import { noModifierKeys } from 'ol/events/condition';
import Collection from 'ol/Collection';
import { defaults as defaultControls } from 'ol/control';
import ScaleLine from 'ol/control/ScaleLine';
import { buildCornerLayer, useMapLayers } from '../hooks/useMapLayers';
import MapBanner from './MapBanner';
import MapControls from './MapControls';
import { BASE_MAPS, CLICK, IS_TOUCH, SATELLITE } from '../config';
import { showBaseMap } from '../baseMaps';

const CONTINENTAL_US = transformExtent([-125, 24.5, -66.5, 49.5], 'EPSG:4326', 'EPSG:3857');
const PLACE_ZOOM = 18;
const ZOOM_IN = 'Zoom in until you can see the lot, or search for its address.';
const MIN_DRAW_ZOOM = 15; // Further out, a lot is too small to trace or pick.
const SNAP_PX = IS_TOUCH ? 24 : 12;

export default function MapView({
  parcels,
  activeParcelId,
  activeParcel,
  selectedEdgeIndices,
  hoveredEdgeIndex = null,
  editMode,
  pickMode,
  pickStatus,
  drawMode,
  drawNote,
  splitMode,
  splitLines,
  splitSections,
  proposedLots,
  floodZones,
  footprints,
  footprintsConflict,
  baseMapId,
  place,
  onBaseMapChange,
  onFindPlace,
  onPick,
  onStartDraw,
  onStopDrawing,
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
  const [zoom, setZoom]           = useState(0);
  const [hasCorners, setHasCorners] = useState(false);

  const onEdgeToggleRef      = useRef(onEdgeToggle);
  const onDrawCompleteRef    = useRef(onDrawComplete);
  const onActivateParcelRef  = useRef(onActivateParcel);
  const onParcelModifiedRef  = useRef(onParcelModified);
  const onSplitLineAddedRef  = useRef(onSplitLineAdded);
  const onPickRef            = useRef(null);

  useEffect(() => { onEdgeToggleRef.current     = onEdgeToggle; },     [onEdgeToggle]);
  useEffect(() => { onDrawCompleteRef.current   = onDrawComplete; },   [onDrawComplete]);
  useEffect(() => { onActivateParcelRef.current = onActivateParcel; }, [onActivateParcel]);
  useEffect(() => { onParcelModifiedRef.current = onParcelModified; }, [onParcelModified]);
  useEffect(() => { onSplitLineAddedRef.current = onSplitLineAdded; }, [onSplitLineAdded]);
  useEffect(() => { onPickRef.current = pickMode ? onPick : null; }, [pickMode, onPick]);

  const {
    parcelLayerRef, edgeLayerRef, edgeSourceRef,
    splitLineLayerRef, splitSectionLayerRef, proposedLotLayerRef, floodZoneLayerRef, footprintLayerRef,
    placeLayerRef, updatePlace, setOnPhoto,
    addParcelToMap, removeParcelFromMap, updateEdges,
    updateSplitLines, updateSplitSections, updateProposedLots, updateFloodZones, updateFootprints,
  } = useMapLayers(activeIdRef, selectedIdxRef);

  // Map lifecycle — runs once
  useEffect(() => {
    const edgeLayer   = edgeLayerRef.current;
    const edgeSource  = edgeSourceRef.current;
    const parcelLayer = parcelLayerRef.current;

    // Its own class name gives it its own canvas, so a filter does not touch the layers above.
    const baseLayer = new TileLayer({ className: 'base-map' });
    baseLayer.on('postrender', ({ context }) => {
      context.canvas.parentElement.style.filter = baseLayer.get('filter');
    });
    baseTileLayerRef.current = baseLayer;

    const map = new Map({
      target: containerRef.current,
      controls: defaultControls({ zoom: false }).extend([
        new ScaleLine({ units: 'us' }),
      ]),
      layers: [
        baseLayer,
        splitSectionLayerRef.current,
        footprintLayerRef.current,
        parcelLayer,
        // Above the parcel, whose white fill would make flooding look lighter inside the lot.
        floodZoneLayerRef.current,
        proposedLotLayerRef.current,
        edgeLayer,
        splitLineLayerRef.current,
        placeLayerRef.current,
      ],
      view: new View({ center: getCenter(CONTINENTAL_US), zoom: 4 }),
    });
    map.getView().fit(CONTINENTAL_US, { size: map.getSize() });
    mapRef.current = map;

    map.on('moveend', () => setZoom(map.getView().getZoom()));

    // While picking, drawing or editing, clicks must not also select edges or parcels.
    const isDrawing = () => (
      drawInteractionRef.current !== null || splitDrawInterRef.current !== null || modifyInteractionRef.current !== null
    );

    map.on('pointermove', (evt) => {
      if (onPickRef.current) {
        map.getTargetElement().style.cursor = 'crosshair';
        return;
      }
      const hit = !isDrawing() && onEdgeToggleRef.current && map.forEachFeatureAtPixel(evt.pixel, (f) => f, {
        layerFilter: (l) => l === edgeLayer,
      });
      edgeSource.getFeatures().forEach((f) => f.set('hovered', f === hit, true));
      edgeLayer.changed();
      map.getTargetElement().style.cursor = hit ? 'pointer' : '';
    });

    map.on('click', (evt) => {
      if (onPickRef.current) {
        if (map.getView().getZoom() >= MIN_DRAW_ZOOM) onPickRef.current(...toLonLat(evt.coordinate));
        return;
      }
      if (isDrawing()) return;
      const edgeFeature = onEdgeToggleRef.current && map.forEachFeatureAtPixel(evt.pixel, (f) => f, {
        layerFilter: (l) => l === edgeLayer,
      });
      if (edgeFeature) {
        onEdgeToggleRef.current(edgeFeature.get('edgeIndex'));
        return;
      }
      const parcelFeature = map.forEachFeatureAtPixel(evt.pixel, (f) => f, {
        layerFilter: (l) => l === parcelLayer,
      });
      if (parcelFeature) onActivateParcelRef.current?.(parcelFeature.get('parcelId'));
    });

    return () => map.setTarget(null);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    showBaseMap(baseTileLayerRef.current, BASE_MAPS.find((b) => b.id === baseMapId));
    setOnPhoto(baseMapId === SATELLITE);
  }, [baseMapId, setOnPhoto]);

  useEffect(() => {
    updatePlace(place);
    if (!place) return;
    const map = mapRef.current;
    // The side panel may have just closed, and the map learns its new size later.
    map.updateSize();
    if (place.extent) {
      map.getView().fit(transformExtent(place.extent, 'EPSG:4326', 'EPSG:3857'), { maxZoom: 19 });
    } else {
      map.getView().setCenter(fromLonLat([place.lon, place.lat]));
      map.getView().setZoom(PLACE_ZOOM);
    }
  }, [place]); // eslint-disable-line react-hooks/exhaustive-deps -- updatePlace is stable

  // Sync selectedEdgeIndices ref
  useEffect(() => {
    selectedIdxRef.current = selectedEdgeIndices;
    edgeLayerRef.current?.changed();
  }, [selectedEdgeIndices]); // eslint-disable-line react-hooks/exhaustive-deps

  // Hovering an edge in the side panel shows which one it is.
  useEffect(() => {
    edgeSourceRef.current.getFeatures().forEach((f) => f.set('hovered', f.get('edgeIndex') === hoveredEdgeIndex, true));
    edgeLayerRef.current.changed();
  }, [hoveredEdgeIndex]); // eslint-disable-line react-hooks/exhaustive-deps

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

  // Sync active parcel: update ref, refresh layer, show its extent.
  // Not animated, because a click during an animation would leave the view partway.
  useEffect(() => {
    activeIdRef.current = activeParcelId;
    parcelLayerRef.current?.changed();

    const activeFeature = activeParcelId ? parcelFeaturesRef.current[activeParcelId] : null;
    if (activeFeature && mapRef.current) {
      mapRef.current.updateSize();
      mapRef.current.getView().fit(activeFeature.getGeometry().getExtent(), {
        padding: [60, 60, 60, 60], maxZoom: 19.5,
      });
    }
  }, [activeParcelId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Manage Modify interaction based on editMode + activeParcelId
  useEffect(() => {
    const map = mapRef.current;
    if (!editMode || !activeParcelId || !map) return undefined;
    const activeFeature = parcelFeaturesRef.current[activeParcelId];
    if (!activeFeature) return undefined;
    const collection = new Collection([activeFeature]);
    const modify     = new Modify({ features: collection, pixelTolerance: SNAP_PX });
    modify.on('modifyend', () => {
      const geom = activeFeature.getGeometry().clone().transform('EPSG:3857', 'EPSG:4326');
      onParcelModifiedRef.current({ type: 'Polygon', coordinates: geom.getCoordinates() });
    });
    const corners = buildCornerLayer(activeFeature);
    map.addLayer(corners);
    map.addInteraction(modify);
    modifyInteractionRef.current = modify;
    return () => {
      map.removeLayer(corners);
      map.removeInteraction(modify);
      modifyInteractionRef.current = null;
    };
  }, [editMode, activeParcelId]);

  // Re-sync edge layer when the active parcel's edges change (e.g. after shape edit + reparse)
  useEffect(() => {
    const activeFeature = activeParcelId
      ? parcelFeaturesRef.current[activeParcelId]
      : null;
    updateEdges(activeParcel?.edges ?? [], activeFeature);
  }, [activeParcel?.edges, activeParcelId]); // eslint-disable-line react-hooks/exhaustive-deps -- updateEdges is stable

  // Draw interaction (parcel)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (drawMode) {
      if (drawInteractionRef.current) return;
      const interaction = new Draw({
        source: new VectorSource(),
        type: 'Polygon',
        snapTolerance: SNAP_PX,
        condition: (evt) => noModifierKeys(evt) && map.getView().getZoom() >= MIN_DRAW_ZOOM,
      });
      interaction.on('drawstart', () => setHasCorners(true));
      interaction.on('drawabort', () => setHasCorners(false));
      interaction.on('drawend', (evt) => {
        setHasCorners(false);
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

  const approximate = place?.approximate ? 'The pin is approximate. ' : '';

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%' }}>
      <div ref={containerRef} style={{ width: '100%', height: '100%' }} />
      {pickMode && (
        <MapBanner
          text={zoom < MIN_DRAW_ZOOM ? ZOOM_IN : pickStatus ?? `${approximate}${CLICK} the lot.`}
        >
          <Button onClick={onStartDraw}>Trace it instead</Button>
          <Button variant="outlined" onClick={onStopDrawing}>Cancel</Button>
        </MapBanner>
      )}
      {drawMode && (
        <MapBanner
          text={zoom < MIN_DRAW_ZOOM
            ? ZOOM_IN
            : `${drawNote ?? approximate}${CLICK} each corner of the lot, then the first corner again to finish.`}
        >
          {hasCorners && <Button onClick={() => drawInteractionRef.current.removeLastPoint()}>Undo</Button>}
          <Button variant="outlined" onClick={onStopDrawing}>Cancel</Button>
        </MapBanner>
      )}
      {editMode && (
        <MapBanner text="Drag a corner to move it, or drag a side to add a corner.">
          <Button variant="contained" onClick={onStopDrawing}>Done</Button>
        </MapBanner>
      )}
      {splitMode && (
        <MapBanner text={`${CLICK} two points to draw the cut. It extends to both sides of the parcel.`}>
          <Button variant="outlined" onClick={onStopDrawing}>Cancel</Button>
        </MapBanner>
      )}
      <MapControls
        mapRef={mapRef}
        baseMapId={baseMapId}
        onBaseMapChange={onBaseMapChange}
        onFindPlace={onFindPlace}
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
