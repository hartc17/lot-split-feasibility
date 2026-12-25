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

export const REPO_URL = 'https://github.com/hartc17/lot-split-feasibility';

// ── Feasibility score recommendation (from app/scoring/scoring.py) ──────────

export const VERDICT_CONFIG = {
  PURSUE: {
    label: 'Pursue',
    bg: '#f0fdf4',
    border: '#86efac',
    color: '#15803d',
  },
  PURSUE_WITH_CAUTION: {
    label: 'Pursue with caution',
    bg: '#fefce8',
    border: '#fde047',
    color: '#a16207',
  },
  UNLIKELY: {
    label: 'Unlikely',
    bg: '#fff7ed',
    border: '#fdba74',
    color: '#c2410c',
  },
  NOT_FEASIBLE: {
    label: 'Not feasible',
    bg: '#fef2f2',
    border: '#fca5a5',
    color: '#b91c1c',
  },
};

// ── Site progress (from sites.js) ────────────────────────────────────────────

export const SITE_STATUS_CONFIG = {
  IN_PROGRESS: { label: 'In progress', chipColor: 'yellow' },
  COMPLETED:   { label: 'Completed',   chipColor: 'green' },
};

export const NEXT_STEP_LABELS = {
  WAIT:         'Checking layouts…',
  ROAD_SIDE:    'Next: pick the road side',
  ZONING_RULES: 'Next: enter the zoning rules',
  RUN:          'Next: check this parcel',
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

// ── Risk flags (from app/engine/types.py ConstraintSeverity) ─────────────────

export const FLAG_SEVERITY_CONFIG = {
  BLOCKING:      { alertSeverity: 'error' },
  SIGNIFICANT:   { alertSeverity: 'warning' },
  MINOR:         { alertSeverity: 'info' },
  INFORMATIONAL: { alertSeverity: 'info' },
};

// ── Problems with a split line you drew (RiskCategory values in ManualSplitEvaluation.flags) ──

export const SPLIT_FLAG_CONFIG = {
  SPLIT_LINE_CROSSES_STRUCTURE:         { severity: 'error',   message: 'This line cuts through an existing building.' },
  EXISTING_STRUCTURE_SETBACK_VIOLATION: { severity: 'error',   message: 'An existing building is closer to this line than the side setback allows.' },
  ZONING_AREA_SHORTFALL:                { severity: 'error',   message: 'At least one piece is smaller than the smallest lot allowed.' },
  ZONING_FRONTAGE_SHORTFALL:            { severity: 'error',   message: 'At least one piece is too narrow at the road.' },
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

export const UNCHECKED_LABELS = {
  EXISTING_BUILDINGS: 'Existing buildings',
  FLOOD_ZONES:        'Flood zones',
  WETLANDS:           'Wetlands',
  STEEP_SLOPES:       'Steep slopes',
  SEWER_AND_SEPTIC:   'Sewer and septic',
  EASEMENTS:          'Easements',
  MARKET_VALUE:       'Market value',
};

// ── Base map sources ─────────────────────────────────────────────────────────
// url: null → use ol/source/OSM; otherwise use ol/source/XYZ with this template

const ESRI_ATTRIBUTION = 'Tiles © <a href="https://www.esri.com/" target="_blank">Esri</a> and its data providers';

export const SATELLITE = 'satellite';

export const BASE_MAPS = [
  // Faded so the parcel, lots and flood zones stand out.
  { id: 'light',     label: 'Light',     url: null, opacity: 0.55 },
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
    active:   { stroke: { color: '#1e293b', width: 2.5 }, fill: { color: 'rgba(30,41,59,0.06)' } },
    casing:   { color: '#ffffff', width: 7 },
    inactive: { stroke: { color: '#64748b', width: 1.5 }, fill: { color: 'rgba(148,163,184,0.06)' } },
  },
  edge: {
    default:  { color: '#1e293b', width: 2.5 },
    selected: { color: '#16a34a', width: 4 },
    selectedBesideLots: { color: '#16a34a', width: 9 },
    hovered:  { color: '#f59e0b', width: 5 },
    label: {
      font:          '600 12px "Segoe UI", sans-serif',
      minEdgePx:     70,
      bgFill:        'rgba(255,255,255,0.85)',
      selectedColor: '#15803d',
      defaultColor:  '#334155',
      padding:       [2, 4, 2, 4],
    },
  },
  corner: { radius: 6, stroke: { color: '#1d4ed8', width: 2 }, fill: { color: '#ffffff' } },
  place:  { radius: 9, stroke: { color: '#ffffff', width: 3 }, fill: { color: '#dc2626' } },
  splitLine: {
    color:    '#f97316',
    width:    2.5,
    lineDash: [8, 5],
  },
  splitSection: {
    viable:    { stroke: { color: '#16a34a', width: 1.5 }, fill: { color: 'rgba(34,197,94,0.12)' } },
    notViable: { stroke: { color: '#dc2626', width: 1.5 }, fill: { color: 'rgba(239,68,68,0.12)' } },
  },
  proposedLot: {
    colors:    ['#7c3aed', '#d97706', '#0d9488', '#db2777', '#65a30d', '#475569'],
    fillAlpha: '40',
    fillAlphaOnPhoto: '12', // The photo has to stay readable under the lots.
    lineWidth: 2.5,
    buildable: { width: 1.5, lineDash: [4, 4] },
    label:     { font: '600 13px "Segoe UI", sans-serif', color: '#0f172a', halo: { color: '#ffffff', width: 4 } },
  },
  footprint: {
    normal:   { stroke: { color: '#78716c', width: 1 }, fill: { color: 'rgba(120,113,108,0.28)' } },
    conflict: { stroke: { color: '#dc2626', width: 1.5 }, fill: { color: 'rgba(239,68,68,0.35)' } },
  },
};

const SQFT_PER_ACRE = 43560;

// ── Helpers ──────────────────────────────────────────────────────────────────

/**
 * Maps a 0–100 score to a traffic-light color.
 * Used for sub-score bars and any future score indicators.
 */
export function scoreColor(score) {
  if (score >= 70) return '#15803d';
  if (score >= 50) return '#d97706';
  return '#dc2626';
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

export function formatParcelSize(sqft) {
  return `${formatSqft(sqft)} (${(sqft / SQFT_PER_ACRE).toFixed(2)} acres)`;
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
