import rawParcel from '../../data/raleigh_parcels/1703425523.geojson?raw';

// A real parcel with a house on it, from docs/validation.md. Its building data matches aerial imagery.
export const SAMPLE = {
  label: 'Sample: Raleigh, North Carolina',
  geojson: JSON.parse(rawParcel),
  roadEdges: [6, 7, 8],
  zoning: {
    district_code: 'R-6',
    min_lot_area_sqft: '6000',
    min_lot_width_ft: '50',
    min_lot_depth_ft: '80',
    setback_front_ft: '10',
    setback_side_ft: '5',
    setback_rear_ft: '20',
  },
};
