/** What the sites table knows about a site: its status, its next step and how sites are sorted and found. */
import { isZoningComplete } from './zoningFields.js';

// Changes the user makes to a site. Loading states and lookups do not count as an update.
const CONTENT_KEYS = [
  'label', 'notes', 'polygon4326', 'selectedEdgeIndices', 'zoningForm', 'splitLines', 'results',
];

export const ALL = 'ALL';
export const DEFAULT_VIEW = { status: ALL, query: '', column: 'updatedAt', direction: 'desc' };

export const STATUS = { IN_PROGRESS: 'IN_PROGRESS', COMPLETED: 'COMPLETED' };

/** A site is completed while it has results. Editing the parcel or its rules clears them. */
export const siteStatus = (site) => (site.results ? STATUS.COMPLETED : STATUS.IN_PROGRESS);

/** The key of what is left to do, or null once the site is completed. */
export function nextStep(site) {
  if (site.results) return null;
  if (site.loading) return 'WAIT';
  if (site.selectedEdgeIndices.length === 0) return 'ROAD_SIDE';
  return isZoningComplete(site.zoningForm) ? 'RUN' : 'ZONING_RULES';
}

/** The most lots any suggested layout gives, 0 when none fits, or null before the site is checked. */
export function mostLots(site) {
  return site.results && Math.max(0, ...site.results.scenarios.map((s) => s.num_resulting_lots));
}

/** The layout to open results on: the one the headline is about. */
export function firstLayout({ scenarios }) {
  const counts = scenarios.map((s) => s.num_resulting_lots);
  return Math.max(0, counts.indexOf(Math.max(...counts)));
}

/** The answer in a few words, such as "Fits up to 3 lots". */
export function headline({ scenarios, not_checked: notChecked }) {
  if (scenarios.length === 0) return 'No split fits';
  const counts = scenarios.map((s) => s.num_resulting_lots);
  const most = Math.max(...counts);
  const upTo = counts.some((n) => n < most) ? 'up to ' : '';
  return `Fits ${upTo}${most} lots${notChecked.includes('EXISTING_BUILDINGS') ? ', if vacant' : ''}`;
}

/** Other sites whose zoning rules can be copied, latest first, without repeats. */
export function rulesToCopy(sites, site) {
  const rules = new Map();
  for (const other of sortSites(sites, 'updatedAt', 'desc')) {
    const key = JSON.stringify(other.zoningForm);
    if (other.id !== site.id && isZoningComplete(other.zoningForm) && !rules.has(key)) rules.set(key, other);
  }
  return [...rules.values()];
}

export function applyPatch(site, patch, now) {
  const isEdit = CONTENT_KEYS.some((key) => key in patch && patch[key] !== site[key]);
  return { ...site, ...patch, ...(isEdit ? { updatedAt: now } : {}) };
}

/** The request a result came from, with the split lines the site has now. They do not change its layouts. */
export function withSplitLines(request, splitLines) {
  const { split_lines: _, ...rest } = request;
  return { ...rest, ...(splitLines.length ? { split_lines: splitLines.map((l) => l.geometry4326) } : {}) };
}

export function nextDrawnLabel(sites) {
  const numbers = sites.map((s) => Number(/^Drawn parcel (\d+)$/.exec(s.label)?.[1] ?? 0));
  return `Drawn parcel ${Math.max(0, ...numbers) + 1}`;
}

export function matchesSearch(site, query) {
  const text = [site.label, site.notes, site.zoningForm.district_code].join(' ').toLowerCase();
  return query.toLowerCase().split(/\s+/).every((word) => text.includes(word));
}

const SORT_VALUES = {
  label:     (s) => s.label,
  status:    (s) => siteStatus(s),
  score:     (s) => s.results?.score.overall,
  lots:      (s) => mostLots(s),
  areaSqft:  (s) => s.areaSqft,
  district:  (s) => s.zoningForm.district_code.trim(),
  updatedAt: (s) => s.updatedAt,
};

/** Sorted copy. Sites without a value come last in both directions. */
export function sortSites(sites, column, direction) {
  const valueOf = SORT_VALUES[column];
  const isEmpty = (v) => v === null || v === undefined || v === '';
  const sign = direction === 'asc' ? 1 : -1;
  return [...sites].sort((siteA, siteB) => {
    const a = valueOf(siteA);
    const b = valueOf(siteB);
    if (isEmpty(a) || isEmpty(b)) return isEmpty(a) - isEmpty(b);
    return sign * (typeof a === 'string' ? a.localeCompare(b, undefined, { numeric: true }) : a - b);
  });
}

/** The middle of the parcel's bounding box, as [lon, lat]. */
export function siteCenter(site) {
  const middle = (axis) => {
    const values = site.polygon4326.coordinates[0].map((point) => point[axis]);
    return (Math.min(...values) + Math.max(...values)) / 2;
  };
  return [middle(0), middle(1)];
}

/** SVG paths for the parcel and the lots of its selected layout, fitted into a square. North is up. */
export function sketch(site, size, margin = 2) {
  const [lon, lat] = siteCenter(site);
  // A degree of longitude is shorter than one of latitude.
  const flatten = Math.cos((lat * Math.PI) / 180);
  const project = ([x, y]) => [(x - lon) * flatten, lat - y];
  const ring = site.polygon4326.coordinates[0].map(project);
  const reach = Math.max(...ring.flat().map(Math.abs));
  const scale = (size / 2 - margin) / reach;
  const place = (v) => Number((size / 2 + v * scale).toFixed(1));
  const path = (points) => `M${points.map(([x, y]) => `${place(x)} ${place(y)}`).join('L')}Z`;
  const lots = site.results?.scenarios[site.selectedScenario]?.lots ?? [];
  return { outline: path(ring), lots: lots.map((lot) => path(lot.geometry.coordinates[0].map(project))) };
}
