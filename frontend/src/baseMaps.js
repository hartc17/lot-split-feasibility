import OSM from 'ol/source/OSM';
import XYZ from 'ol/source/XYZ';

/** Points the base layer at an entry of BASE_MAPS. */
export function showBaseMap(layer, { url, attributions, maxZoom, opacity = 1, filter = 'none' }) {
  layer.setOpacity(opacity);
  layer.set('filter', filter);
  layer.setSource(url
    ? new XYZ({ url, attributions, maxZoom, attributionsCollapsible: false, crossOrigin: 'anonymous' })
    : new OSM());
}
