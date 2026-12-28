/**
 * Display configuration for API enum values.
 *
 * This is the single source of truth for how backend values map to UI labels
 * and colors. When the backend adds a new recommendation, review tier, or
 * sub-score key, add the display entry here — components pick it up
 * automatically via the config objects below.
 *
 * Pattern: each config object maps an API string value → a plain object with
 * at minimum a `label` property. Add visual fields (bg, color, chipColor,
 * etc.) as needed by the consuming component. Keep values as CSS strings or
 * StatusChip color tokens ('green' | 'yellow' | 'red' | 'gray') so callers
 * don't hardcode hex.
 */

export const IS_TOUCH = window.matchMedia('(pointer: coarse)').matches;
export const CLICK = IS_TOUCH ? 'Tap' : 'Click';

// In the address, so the browser's back button works between them.
export const NEXT_PARCEL_HASH = '#new';
export const SITES_HASH = '#sites';

export const REPO_URL = 'https://github.com/hartc17/lot-split-feasibility';

// ── Colors and lettering ─────────────────────────────────────────────────────
// Read by the theme and by the map, which draws on a canvas and cannot use the theme.

export const COLORS = {
  ink:      '#131c2b',
  faded:    '#566176',
  hairline: '#dde2ea',
  film:     '#f4f6f9',
  brand:    '#14294b',
  paper:    '#ffffff',
  mark:     '#b4540a', // Copper, for what the user marks: the road side and split lines.
  markOnBrand: '#f0a35e',
  fits:     '#176b4d',
  fails:    '#a8281f',
};

export const FONT = '"Libre Franklin Variable", "Segoe UI", sans-serif';
export const HEADLINE_FONT = '"Source Serif 4 Variable", Georgia, serif';

// ── Feasibility score recommendation (from app/scoring/scoring.py) ──────────

export const VERDICT_CONFIG = {
  PURSUE: {
    label: 'Pursue',
    color: COLORS.fits,
  },
  PURSUE_WITH_CAUTION: {
    label: 'Pursue with caution',
    color: '#7d5100',
  },
  UNLIKELY: {
    label: 'Unlikely',
    color: '#a03d0c',
  },
  NOT_FEASIBLE: {
    label: 'Not feasible',
    color: COLORS.fails,
  },
};

// ── Site progress (from sites.js) ────────────────────────────────────────────

export const SITE_STATUS_CONFIG = {
  IN_PROGRESS: { label: 'In progress', isDone: false },
  COMPLETED:   { label: 'Completed',   isDone: true },
};

export const NEXT_STEP_LABELS = {
  WAIT:         'Checking layouts…',
  ROAD_SIDE:    'Next: pick the road side',
  ZONING_RULES: 'Next: enter the zoning rules',
  RUN:          'Next: check this parcel',
};

// ── Where a parcel's outline came from (`source` in useParcels.js) ────────────

export const SOURCE_LABELS = {
  upload: 'Your file',
  draw:   'Drawn',
  sample: 'Sample',
  lookup: 'Public map',
};

// ── Sub-score display names (from app/scoring/scoring.py sub_scores keys) ───

export const SUBSCORE_LABELS = {
  zoning_compliance:    'Zoning rules',
  physical_buildability:'Room to build',
  access_utility:       'Road access',
  process_complexity:   'Approval process',
};

// ── Subdivision review tier (from app/engine/types.py SubdivisionReviewTier) ─

export const REVIEW_TIER_CONFIG = {
  ADMINISTRATIVE_MINOR:      { label: 'Staff approval', chipColor: 'green' },
  PLANNING_COMMISSION_MAJOR: { label: 'Public hearing', chipColor: 'yellow' },
};

// ── Split layouts (from app/engine/types.py LotLayoutType) ───────────────────

export const LAYOUT_LABELS = {
  SIMPLE_HALVE:   'Split down the middle',
  UNEVEN_SPLIT:   'Split off-center',
  FRONTAGE_STRIP: 'Side by side',
  FLAG_LOT:       'Flag lot',
};

// ── Problems with a split line you drew (RiskCategory values in ManualSplitEvaluation.flags) ──

export const SPLIT_FLAG_CONFIG = {
  SPLIT_LINE_MISSES_PARCEL:             { severity: 'warning', message: 'A line you drew does not cut the parcel. Remove it, or draw it across the parcel.' },
  SPLIT_LINE_CROSSES_STRUCTURE:         { severity: 'error',   message: 'This line cuts through an existing building.' },
  EXISTING_STRUCTURE_SETBACK_VIOLATION: { severity: 'error',   message: 'An existing building is closer to this line than the setback allows.' },
  ZONING_AREA_SHORTFALL:                { severity: 'error',   message: 'At least one piece is smaller than the smallest lot allowed.' },
  ZONING_FRONTAGE_SHORTFALL:            { severity: 'error',   message: 'At least one piece is too narrow at the road.' },
  ZONING_DEPTH_SHORTFALL:               { severity: 'error',   message: 'At least one piece is shallower than the lot depth allowed.' },
  ZONING_DENSITY_EXCEEDED:              { severity: 'error',   message: 'This makes more lots than the homes per acre allow.' },
  INSUFFICIENT_ROAD_ACCESS:             { severity: 'error',   message: 'At least one piece does not touch the road.' },
  FLOOD_ZONE_EXPOSURE:                  { severity: 'warning', message: 'At least one piece is partly in a flood zone.' },
};

// ── Flood zones (from app/adapters/flood_zones.py FloodRisk) ─────────────────

export const FLOOD_RISK_CONFIG = {
  FLOODWAY: { label: 'Floodway',                 fill: 'rgba(30,64,175,0.45)',  stroke: '#1e40af' },
  HIGH:     { label: 'High-risk flood zone',     fill: 'rgba(14,165,233,0.35)', stroke: '#0284c7' },
  MODERATE: { label: 'Moderate-risk flood zone', fill: 'rgba(125,211,252,0.25)', stroke: '#7dd3fc' },
};

// ── Checks not performed (from app/scoring/scoring.py UncheckedRisk) ─────────

// Who or what can answer each one, for the list of what is left to check.
export const UNCHECKED_ADVICE = {
  EXISTING_BUILDINGS: 'Look at the Satellite base map. These results assume the parcel is vacant.',
  FLOOD_ZONES:        "Look up the address in FEMA's Flood Map Service Center.",
  WETLANDS:           'Start with the National Wetlands Inventory map.',
  STEEP_SLOPES:       'Look at the contour lines on the Topo base map.',
  SEWER_AND_SEPTIC:   'Ask the utility about sewer, or the county health department about septic.',
  ZONING_OVERLAYS:    'Ask the planning department if extra rules or conditions apply to this property.',
  EASEMENTS:          'Order a title search and read the recorded plat.',
  MARKET_VALUE:       'Compare recent sales of similar lots nearby.',
};

export const UNCHECKED_LABELS = {
  EXISTING_BUILDINGS: 'Existing buildings',
  FLOOD_ZONES:        'Flood zones',
  WETLANDS:           'Wetlands',
  STEEP_SLOPES:       'Steep slopes',
  SEWER_AND_SEPTIC:   'Sewer and septic',
  ZONING_OVERLAYS:    'Zoning overlays and conditions',
  EASEMENTS:          'Easements',
  MARKET_VALUE:       'Market value',
};

// ── Base map sources ─────────────────────────────────────────────────────────
// url: null → use ol/source/OSM; otherwise use ol/source/XYZ with this template

const ESRI_ATTRIBUTION = 'Tiles © <a href="https://www.esri.com/" target="_blank">Esri</a> and its data providers';

export const SATELLITE = 'satellite';

export const BASE_MAPS = [
  // Faded and without color, so the parcel, lots and flood zones stand out.
  { id: 'light',     label: 'Light',     url: null, opacity: 0.6, filter: 'grayscale(1)' },
  { id: 'osm',       label: 'Street',    url: null },
  { id: SATELLITE,   label: 'Satellite', url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attributions: ESRI_ATTRIBUTION, maxZoom: 19 },
  { id: 'topo',      label: 'Topo',      url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',
    attributions: ESRI_ATTRIBUTION, maxZoom: 19 },
];

// ── Map layer visual config ───────────────────────────────────────────────────
// Values match OpenLayers constructor argument shapes (Stroke, Fill, TextStyle)
// so they can be spread directly. Adding a new overlay layer means adding a
// new key here and a corresponding builder in useMapLayers.js.

export const MAP_LAYER_STYLES = {
  parcel: {
    active:   { stroke: { color: COLORS.ink, width: 3 }, fill: { color: 'rgba(255,255,255,0.5)' } },
    casing:   { color: '#ffffff', width: 7 },
    inactive: { stroke: { color: COLORS.faded, width: 1.5 }, fill: { color: 'rgba(255,255,255,0.2)' } },
  },
  edge: {
    default:  { color: COLORS.ink, width: 3 },
    selected: { color: COLORS.mark, width: 6 },
    selectedBesideLots: { color: COLORS.mark, width: 10 },
    hovered:  { color: COLORS.mark, width: 4 },
    label: {
      font:          `600 13px ${FONT}`,
      offset:        12,
      halo:          { color: '#ffffff', width: 4 },
      selectedColor: COLORS.mark,
      defaultColor:  COLORS.ink,
    },
  },
  corner: { radius: 6, stroke: { color: COLORS.mark, width: 2 }, fill: { color: '#ffffff' } },
  place:  { radius: 9, stroke: { color: '#ffffff', width: 3 }, fill: { color: COLORS.mark } },
  splitLine: {
    color:    COLORS.mark,
    width:    2.5,
    lineDash: [8, 5],
  },
  splitSection: {
    viable:    { stroke: { color: COLORS.fits, width: 2 }, fill: { color: 'rgba(23,107,77,0.16)' } },
    notViable: { stroke: { color: COLORS.fails, width: 2 }, fill: { color: 'rgba(168,40,31,0.16)' } },
  },
  proposedLot: {
    // Muted, so the lines and figures lead. No blue, which means flood water here.
    colors:    ['#3e8e86', '#c2a04a', '#8b6a8f', '#6f7d8f', '#b57f5e', '#87924f'],
    fillAlpha: '66',
    fillAlphaOnPhoto: '26', // The photo has to stay readable under the lots.
    line:        { color: COLORS.ink, width: 2.5 },
    lineOnPhoto: { color: '#ffffff', width: 3 },
    buildable: { width: 1, lineDash: [6, 4] },
    number:    { radius: 13, font: `650 15px ${FONT}`, stroke: { color: COLORS.ink, width: 1.5 }, fill: { color: '#ffffff' } },
    label:     { font: `600 13px ${FONT}`, offsetY: 32, color: COLORS.ink, halo: { color: '#ffffff', width: 4 } },
  },
  footprint: {
    normal:   { stroke: { color: COLORS.faded, width: 1 }, fill: { color: 'rgba(86,97,118,0.32)' } },
    conflict: { stroke: { color: COLORS.fails, width: 1.5 }, fill: { color: 'rgba(168,40,31,0.35)' } },
  },
};

const SQFT_PER_ACRE = 43560;

// ── Helpers ──────────────────────────────────────────────────────────────────

/**
 * Maps a 0–100 score to a traffic-light color.
 * Used for sub-score bars and any future score indicators.
 */
export function scoreColor(score) {
  if (score >= 70) return COLORS.fits;
  if (score >= 50) return '#b97a10';
  return COLORS.fails;
}

/**
 * Converts a snake_case API string to Title Case for display.
 * e.g. "SIMPLE_HALVE" → "Simple halve"
 */
export function snakeToTitle(str) {
  return str
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/^\w/, (c) => c.toUpperCase());
}

export function formatSqft(value) {
  return `${Math.round(value).toLocaleString()} sq ft`;
}

export function formatAcres(sqft) {
  return (sqft / SQFT_PER_ACRE).toFixed(2);
}

export function formatFeet(value) {
  return `${Math.round(value).toLocaleString()} ft`;
}

/** The time for today, the date for any other day. */
export function formatDate(timestamp) {
  const date = new Date(timestamp);
  const isToday = date.toDateString() === new Date().toDateString();
  return isToday
    ? date.toLocaleTimeString(undefined, { timeStyle: 'short' })
    : date.toLocaleDateString(undefined, { dateStyle: 'medium' });
}
