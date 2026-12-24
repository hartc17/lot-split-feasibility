import rawParcel from '../../data/kyle_parcels/R21450.geojson?raw';

// A real parcel with a house on it, from docs/validation.md.
export const SAMPLE = {
  label: 'Sample: Toltec Cove, Kyle, Texas',
  geojson: JSON.parse(rawParcel),
  roadEdges: [0, 1, 2, 3],
  zoning: {
    district_code: 'R-1-3',
    min_lot_area_sqft: '5540',
    min_lot_width_ft: '50',
    setback_front_ft: '20',
    setback_side_ft: '5',
    setback_rear_ft: '10',
  },
};
