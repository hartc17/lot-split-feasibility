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

// ── Feasibility score recommendation (from app/scoring/scoring.py) ──────────

export const VERDICT_CONFIG = {
  PURSUE: {
    label: 'Pursue',
    bg: '#f0fdf4',
    border: '#86efac',
    color: '#15803d',
  },
  PURSUE_WITH_CAUTION: {
    label: 'Pursue with Caution',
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
    label: 'Not Feasible',
    bg: '#fef2f2',
    border: '#fca5a5',
    color: '#b91c1c',
  },
};

// ── Sub-score display names (from app/scoring/scoring.py sub_scores keys) ───

export const SUBSCORE_LABELS = {
  zoning_compliance:    'Zoning Compliance',
  physical_buildability:'Physical Buildability',
  access_utility:       'Access & Utility',
  process_complexity:   'Process Complexity',
};

// ── Subdivision review tier (from app/engine/types.py SubdivisionReviewTier) ─

export const REVIEW_TIER_CONFIG = {
  ADMINISTRATIVE_MINOR:      { label: 'Admin minor', chipColor: 'green' },
  PLANNING_COMMISSION_MAJOR: { label: 'Plan. comm.', chipColor: 'yellow' },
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

export const BASE_MAPS = [
  { id: 'osm',       label: 'Street',    url: null },
  { id: 'satellite', label: 'Satellite', url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}' },
  { id: 'topo',      label: 'Topo',      url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}' },
  { id: 'carto',     label: 'Light',     url: 'https://{a-c}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}@2x.png' },
];

// ── Map layer visual config ───────────────────────────────────────────────────
// Values match OpenLayers constructor argument shapes (Stroke, Fill, TextStyle)
// so they can be spread directly. Adding a new overlay layer means adding a
// new key here and a corresponding builder in useMapLayers.js.

export const MAP_LAYER_STYLES = {
  parcel: {
    active:   { stroke: { color: '#2563eb', width: 2.5 }, fill: { color: 'rgba(37,99,235,0.10)' } },
    inactive: { stroke: { color: '#94a3b8', width: 1.5 }, fill: { color: 'rgba(148,163,184,0.06)' } },
  },
  edge: {
    default:  { color: '#94a3b8', width: 3 },
    selected: { color: '#16a34a', width: 4 },
    selectedBesideLots: { color: '#16a34a', width: 9 },
    hovered:  { color: '#f59e0b', width: 3 },
    label: {
      font:          '11px sans-serif',
      bgFill:        'rgba(255,255,255,0.85)',
      selectedColor: '#15803d',
      defaultColor:  '#334155',
      padding:       [2, 4, 2, 4],
      offsetY:       -10,
    },
  },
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
    colors:    ['#2563eb', '#d97706', '#0d9488', '#c026d3', '#65a30d', '#dc2626'],
    fillAlpha: '40',
    lineWidth: 2.5,
    buildable: { width: 1.5, lineDash: [4, 4] },
    label:     { font: '600 12px sans-serif', color: '#0f172a', halo: { color: '#ffffff', width: 4 } },
  },
  footprint: {
    normal:   { stroke: { color: '#78716c', width: 1 }, fill: { color: 'rgba(120,113,108,0.28)' } },
    conflict: { stroke: { color: '#dc2626', width: 1.5 }, fill: { color: 'rgba(239,68,68,0.35)' } },
  },
};

// ── Helpers ──────────────────────────────────────────────────────────────────

/**
 * Maps a 0–100 score to a traffic-light color.
 * Used for sub-score bars and any future score indicators.
 */
export function scoreColor(score) {
  if (score >= 70) return '#4caf50';
  if (score >= 50) return '#ff9800';
  return '#f44336';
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

export function formatFeet(value) {
  return `${Math.round(value).toLocaleString()} ft`;
}
