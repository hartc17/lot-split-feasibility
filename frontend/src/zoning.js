/** What a zoning lookup means for the user: what to fill in, what to warn about and what is left to read. */
import { FIELDS, ZONING_DEFAULTS } from './zoningFields.js';

const names = (districts) => districts.map((d) => d.label).join(' and ');

/** The form values a lookup gives. Rules are left out when they may not be the ones that apply. */
function valuesFrom(zoning) {
  if (!zoning) return {};
  const rules = zoning.rules && zoning.rules_apply ? zoning.rules.values : {};
  const values = Object.entries(rules).filter(([, v]) => v !== null).map(([key, v]) => [key, typeof v === 'number' ? String(v) : v]);
  return { district_code: names(zoning.districts), ...Object.fromEntries(values) };
}

/**
 * Fills in the fields the user has not changed: those still empty, at their default, or as last filled in.
 * Returns the new form, and what was filled in, to compare with next time.
 */
export function fillRules(form, zoning, lastFilled = {}) {
  const values = valuesFrom(zoning);
  const filled = {};
  const next = { ...form };
  for (const { key } of FIELDS) {
    const isUntouched = form[key] === ZONING_DEFAULTS[key] || (key in lastFilled && form[key] === lastFilled[key]);
    if (!isUntouched) continue;
    next[key] = values[key] ?? ZONING_DEFAULTS[key];
    if (key in values) filled[key] = values[key];
  }
  return { form: next, filled };
}

/** Labels of the rules that differ from the ones on file. */
export function changedRules(rules, zoning) {
  const onFile = zoning?.rules?.values ?? {};
  return FIELDS.filter(({ key }) => key in onFile && (rules[key] ?? null) !== onFile[key])
    .map(({ label, group }) => (group === 'Setbacks' ? `${label} setback` : label.replace(' (optional)', '')));
}

/** Why the district's own rules may not be the whole story, worst first. */
export function zoningWarnings(zoning) {
  if (!zoning) return [];
  const { districts, overlays, place } = zoning;
  return [
    ...overlays.filter((o) => o.changes_rules).map((o) => ({ text: `${o.name}. ${o.effect}`, url: o.url })),
    districts.length > 1 && { text: `This parcel is in ${districts.length} zoning districts: ${names(districts)}.` },
    !zoning.fully_covered && { text: `Part of this parcel is outside the ${place} zoning map.` },
    districts.some((d) => d.conditional) && { text: 'This property has zoning conditions of its own, which can limit a split.', isConditions: true },
  ].filter(Boolean);
}

/** Overlays that add rules without replacing the district's. */
export const addedOverlays = (zoning) => (zoning?.overlays ?? []).filter((o) => !o.changes_rules);

/** A date without a time, such as "2026-12-28", in words. */
export const formatDay = (day) => new Date(`${day}T00:00`).toLocaleDateString(undefined, { dateStyle: 'medium' });
