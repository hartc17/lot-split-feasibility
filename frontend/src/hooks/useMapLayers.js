import { useRef, useCallback } from 'react';
import VectorLayer from 'ol/layer/Vector';
import VectorSource from 'ol/source/Vector';
import Style from 'ol/style/Style';
import Stroke from 'ol/style/Stroke';
import Fill from 'ol/style/Fill';
import CircleStyle from 'ol/style/Circle';
import TextStyle from 'ol/style/Text';
import Point from 'ol/geom/Point';
import MultiPoint from 'ol/geom/MultiPoint';
import { fromLonLat } from 'ol/proj';
import Feature from 'ol/Feature';
import LineString from 'ol/geom/LineString';
import GeoJSONFormat from 'ol/format/GeoJSON';
import { isAllowedPiece } from '../findings';
import { parcelSides } from '../sides';
import { FLOOD_RISK_CONFIG, MAP_LAYER_STYLES as S, formatFeet, formatSqft } from '../config';

const _fmt = new GeoJSONFormat();

function linearRingIsClockwise(ring) {
  const doubleArea = ring.slice(1).reduce((sum, [x, y], i) => sum + (x - ring[i][0]) * (y + ring[i][1] - 2 * ring[0][1]), 0);
  return doubleArea > 0;
}

/**
 * Where a side's length is written: straight along its longest edge, because letters pile up
 * where a line bends. As long as the whole side, which decides whether the text fits.
 */
function labelLine(ring, edges) {
  const length = (i) => Math.hypot(ring[i + 1][0] - ring[i][0], ring[i + 1][1] - ring[i][1]);
  const longest = edges.reduce((best, i) => (length(i) > length(best) ? i : best));
  const [[x1, y1], [x2, y2]] = [ring[longest], ring[longest + 1]];
  const reach = edges.reduce((sum, i) => sum + length(i), 0) / length(longest) / 2;
  const at = (t) => [(x1 + x2) / 2 + (x2 - x1) * t, (y1 + y2) / 2 + (y2 - y1) * t];
  return [at(-reach), at(reach)];
}

function circleStyle({ radius, stroke, fill }, geometry) {
  return new Style({
    geometry,
    image: new CircleStyle({ radius, stroke: new Stroke(stroke), fill: new Fill(fill) }),
  });
}

const middle = (feature) => feature.getGeometry().getInteriorPoint();

/** Plats number each lot in a circle. */
function numberStyle(index) {
  const { number, label } = S.proposedLot;
  return new Style({
    geometry: middle,
    image: new CircleStyle({ radius: number.radius, stroke: new Stroke(number.stroke), fill: new Fill(number.fill) }),
    text: new TextStyle({ text: String(index + 1), font: number.font, fill: new Fill({ color: label.color }), offsetY: 1 }),
  });
}

// ── Layer builders ────────────────────────────────────────────────────────────

function buildParcelLayer(source, activeIdRef) {
  return new VectorLayer({
    source,
    style: (feature) => {
      const isActive = feature.get('parcelId') === activeIdRef.current;
      const cfg      = isActive ? S.parcel.active : S.parcel.inactive;
      const outline  = new Style({ stroke: new Stroke(cfg.stroke), fill: new Fill(cfg.fill) });
      // The white casing keeps the outline readable over imagery and flood shading.
      return isActive ? [new Style({ stroke: new Stroke(S.parcel.casing) }), outline] : outline;
    },
  });
}

function buildEdgeLayer(source, selectedIdxRef, proposedLotSource) {
  return new VectorLayer({
    source,
    declutter: true,
    style: (feature) => {
      const isSelected = feature.get('edgeIndices').some((i) => selectedIdxRef.current?.includes(i));
      const isHovered  = feature.get('hovered');
      const lotsShown  = !proposedLotSource.isEmpty();
      const selected   = lotsShown ? S.edge.selectedBesideLots : S.edge.selected;
      const stroke     = isSelected ? selected : isHovered ? S.edge.hovered : S.edge.default;
      const lbl        = S.edge.label;
      const line       = new Style({ stroke: new Stroke(stroke) });
      if (!isHovered && lotsShown) return line;

      return [
        line,
        new Style({
          geometry: feature.get('labelLine'),
          zIndex: isHovered ? 3 : isSelected ? 2 : 1,
          // Written along the side, as on a plat. A side too short for its label goes without.
          text: new TextStyle({
            text:      formatFeet(feature.get('lengthFt')),
            font:      lbl.font,
            placement: 'line',
            overflow:  isHovered,
            offsetY:   feature.get('outsideIsAbove') ? -lbl.offset : lbl.offset,
            fill:      new Fill({ color: isSelected || isHovered ? lbl.selectedColor : lbl.defaultColor }),
            stroke:    new Stroke(lbl.halo),
          }),
        }),
      ];
    },
  });
}

function buildSplitLineLayer(source) {
  return new VectorLayer({
    source,
    style: new Style({
      stroke: new Stroke({
        color:    S.splitLine.color,
        width:    S.splitLine.width,
        lineDash: S.splitLine.lineDash,
      }),
    }),
    zIndex: 10,
  });
}

function buildSplitSectionLayer(source) {
  return new VectorLayer({
    source,
    style: (feature) => {
      const cfg = feature.get('viable') ? S.splitSection.viable : S.splitSection.notViable;
      return [
        new Style({ stroke: new Stroke(cfg.stroke), fill: new Fill(cfg.fill) }),
        numberStyle(feature.get('sectionIndex')),
      ];
    },
    zIndex: 5,
  });
}

function buildProposedLotLayer(source) {
  const cfg = S.proposedLot;
  return new VectorLayer({
    source,
    style: (feature) => {
      const onPhoto = source.get('onPhoto');
      const line    = onPhoto ? cfg.lineOnPhoto : cfg.line;
      if (feature.get('kind') === 'buildable') {
        return new Style({ stroke: new Stroke({ color: line.color, ...cfg.buildable }) });
      }
      const color    = cfg.colors[feature.get('lotIndex') % cfg.colors.length];
      const ink      = new Fill({ color: cfg.label.color });
      return [
        new Style({
          stroke: new Stroke(line),
          fill:   new Fill({ color: `${color}${onPhoto ? cfg.fillAlphaOnPhoto : cfg.fillAlpha}` }),
        }),
        numberStyle(feature.get('lotIndex')),
        new Style({
          geometry: middle,
          text: new TextStyle({
            text:    feature.get('label'),
            font:    cfg.label.font,
            offsetY: cfg.label.offsetY,
            fill:    ink,
            stroke:  new Stroke(cfg.label.halo),
          }),
        }),
      ];
    },
    zIndex: 6,
  });
}

function buildFootprintLayer(source, conflictRef) {
  return new VectorLayer({
    source,
    style: () => {
      const cfg = conflictRef.current ? S.footprint.conflict : S.footprint.normal;
      return new Style({
        stroke: new Stroke(cfg.stroke),
        fill:   new Fill(cfg.fill),
      });
    },
    zIndex: 3,
  });
}

function buildFloodZoneLayer(source) {
  return new VectorLayer({
    source,
    style: (feature) => {
      const cfg = FLOOD_RISK_CONFIG[feature.get('risk')];
      return new Style({
        stroke: new Stroke({ color: cfg.stroke, width: 1 }),
        fill:   new Fill({ color: cfg.fill }),
      });
    },
  });
}

/** Handles on the corners of the parcel being edited. */
export function buildCornerLayer(parcelFeature) {
  return new VectorLayer({
    source: new VectorSource({ features: [parcelFeature] }),
    style: circleStyle(S.corner, (f) => new MultiPoint(f.getGeometry().getCoordinates()[0])),
    zIndex: 20,
  });
}

// ── Hook ──────────────────────────────────────────────────────────────────────

export function useMapLayers(activeIdRef, selectedIdxRef) {
  const parcelSourceRef        = useRef(null);
  const edgeSourceRef          = useRef(null);
  const parcelLayerRef         = useRef(null);
  const edgeLayerRef           = useRef(null);
  const splitLineSourceRef     = useRef(null);
  const splitLineLayerRef      = useRef(null);
  const splitSectionSourceRef  = useRef(null);
  const splitSectionLayerRef   = useRef(null);
  const proposedLotSourceRef   = useRef(null);
  const proposedLotLayerRef    = useRef(null);
  const floodZoneSourceRef     = useRef(null);
  const floodZoneLayerRef      = useRef(null);
  const footprintSourceRef     = useRef(null);
  const footprintLayerRef      = useRef(null);
  const footprintConflictRef   = useRef(false);
  const placeLayerRef          = useRef(null);

  if (parcelSourceRef.current === null) {
    const parcelSource       = new VectorSource();
    const edgeSource         = new VectorSource();
    const splitLineSource    = new VectorSource();
    const splitSectionSource = new VectorSource();
    const proposedLotSource  = new VectorSource();
    const floodZoneSource    = new VectorSource();
    const footprintSource    = new VectorSource();
    parcelSourceRef.current       = parcelSource;
    edgeSourceRef.current         = edgeSource;
    splitLineSourceRef.current    = splitLineSource;
    splitSectionSourceRef.current = splitSectionSource;
    proposedLotSourceRef.current  = proposedLotSource;
    floodZoneSourceRef.current    = floodZoneSource;
    footprintSourceRef.current    = footprintSource;
    parcelLayerRef.current        = buildParcelLayer(parcelSource, activeIdRef);
    edgeLayerRef.current          = buildEdgeLayer(edgeSource, selectedIdxRef, proposedLotSource);
    splitLineLayerRef.current     = buildSplitLineLayer(splitLineSource);
    splitSectionLayerRef.current  = buildSplitSectionLayer(splitSectionSource);
    proposedLotLayerRef.current   = buildProposedLotLayer(proposedLotSource);
    floodZoneLayerRef.current     = buildFloodZoneLayer(floodZoneSource);
    placeLayerRef.current         = new VectorLayer({ source: new VectorSource(), style: circleStyle(S.place), zIndex: 15 });
    footprintLayerRef.current     = buildFootprintLayer(footprintSource, footprintConflictRef);
  }

  const addParcelToMap = useCallback((id, polygon4326) => {
    const format  = new GeoJSONFormat();
    const feature = format.readFeature(polygon4326, {
      dataProjection:    'EPSG:4326',
      featureProjection: 'EPSG:3857',
    });
    feature.set('parcelId', id);
    feature.set('polygon4326', polygon4326);
    parcelSourceRef.current.addFeature(feature);
    parcelLayerRef.current.changed();
    return feature;
  }, []);

  // Changes the shape in place, because editing holds on to the feature.
  const redrawParcel = useCallback((feature, polygon4326) => {
    feature.set('polygon4326', polygon4326);
    feature.setGeometry(new GeoJSONFormat().readGeometry(polygon4326, {
      dataProjection:    'EPSG:4326',
      featureProjection: 'EPSG:3857',
    }));
  }, []);

  const removeParcelFromMap = useCallback((id) => {
    const feature = parcelSourceRef.current
      .getFeatures()
      .find((f) => f.get('parcelId') === id);
    if (feature) parcelSourceRef.current.removeFeature(feature);
  }, []);

  const updateSides = useCallback((parcel) => {
    const edgeSource = edgeSourceRef.current;
    edgeSource.clear();
    if (!parcel) return;
    const ring = parcel.polygon4326.coordinates[0].map((point) => fromLonLat(point));
    const isClockwise = linearRingIsClockwise(ring);
    parcelSides(parcel.polygon4326, parcel.edges).forEach(({ edges, lengthFt }) => {
      const f = new Feature(new LineString([...edges.map((i) => ring[i]), ring[edges.at(-1) + 1]]));
      f.set('edgeIndices', edges);
      f.set('lengthFt', lengthFt);
      const [start, end] = labelLine(ring, edges);
      f.set('labelLine', new LineString([start, end]));
      // Text along a side always reads left to right, whichever way the side was drawn.
      f.set('outsideIsAbove', isClockwise === (start[0] <= end[0]));
      edgeSource.addFeature(f);
    });
  }, []);

  const updateSplitLines = useCallback((splitLines) => {
    const source = splitLineSourceRef.current;
    source.clear();
    splitLines.forEach(({ id, geometry4326 }) => {
      const feature = _fmt.readFeature(geometry4326, {
        dataProjection: 'EPSG:4326', featureProjection: 'EPSG:3857',
      });
      feature.set('splitLineId', id);
      source.addFeature(feature);
    });
  }, []);

  const updateSplitSections = useCallback((splitSections) => {
    const source = splitSectionSourceRef.current;
    source.clear();
    if (!splitSections) return;
    splitSections.sections.forEach((section, i) => {
      const feature = _fmt.readFeature(section.geometry, {
        dataProjection: 'EPSG:4326', featureProjection: 'EPSG:3857',
      });
      feature.set('sectionIndex', i);
      feature.set('viable', isAllowedPiece(section));
      source.addFeature(feature);
    });
  }, []);

  const updateProposedLots = useCallback((lots) => {
    const source = proposedLotSourceRef.current;
    source.clear();
    const projection = { dataProjection: 'EPSG:4326', featureProjection: 'EPSG:3857' };
    lots.forEach((lot, i) => {
      const feature = _fmt.readFeature(lot.geometry, projection);
      feature.setProperties({
        kind: 'lot',
        lotIndex: i,
        label: `${formatSqft(lot.area_sqft)}\n${formatFeet(lot.frontage_ft)} on road`,
      });
      source.addFeature(feature);
      if (!lot.buildable_area) return;
      const buildable = _fmt.readFeature(lot.buildable_area, projection);
      buildable.setProperties({ kind: 'buildable', lotIndex: i });
      source.addFeature(buildable);
    });
    edgeLayerRef.current.changed();
  }, []);

  const updateFloodZones = useCallback((floodZones) => {
    const source = floodZoneSourceRef.current;
    source.clear();
    floodZones.forEach(({ geometry, risk }) => {
      const feature = _fmt.readFeature(geometry, {
        dataProjection: 'EPSG:4326', featureProjection: 'EPSG:3857',
      });
      feature.set('risk', risk);
      source.addFeature(feature);
    });
  }, []);

  const updateFootprints = useCallback((footprints, conflict = false) => {
    const source = footprintSourceRef.current;
    source.clear();
    footprintConflictRef.current = conflict;
    footprints.forEach((fp, i) => {
      const feature = _fmt.readFeature(fp, {
        dataProjection: 'EPSG:4326', featureProjection: 'EPSG:3857',
      });
      feature.set('footprintIndex', i);
      source.addFeature(feature);
    });
    footprintLayerRef.current?.changed();
  }, []);

  const setOnPhoto = useCallback((onPhoto) => {
    proposedLotSourceRef.current.set('onPhoto', onPhoto);
    proposedLotSourceRef.current.changed();
  }, []);

  const updatePlace = useCallback((place) => {
    const source = placeLayerRef.current.getSource();
    source.clear();
    if (place) source.addFeature(new Feature(new Point(fromLonLat([place.lon, place.lat]))));
  }, []);

  return {
    placeLayerRef, updatePlace, setOnPhoto,
    parcelSourceRef, edgeSourceRef, parcelLayerRef, edgeLayerRef,
    splitLineLayerRef, splitSectionLayerRef, proposedLotLayerRef, floodZoneLayerRef, footprintLayerRef,
    addParcelToMap, redrawParcel, removeParcelFromMap, updateSides,
    updateSplitLines, updateSplitSections, updateProposedLots, updateFloodZones, updateFootprints,
  };
}
