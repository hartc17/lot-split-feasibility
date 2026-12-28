/** The zoning rules: one entry per field drives the form, its checks and the report. */

const THOUSANDS = /^\d{1,3}(,\d{3})+(\.\d+)?$/;

/** The number in what the user typed, or NaN. "6,000" is 6000, and "6000 sq ft" is not a number. */
function toNumber(raw) {
  const text = String(raw ?? '').trim();
  if (text === '') return NaN;
  return Number(THOUSANDS.test(text) ? text.replaceAll(',', '') : text);
}

const atLeast = (isEnough, message) => (v) => {
  if (v === '') return 'Required';
  const n = toNumber(v);
  if (!Number.isFinite(n)) return 'Enter a number';
  return isEnough(n) ? null : message;
};
const positive   = atLeast((n) => n > 0, 'Must be above 0');
const zeroOrMore = atLeast((n) => n >= 0, 'Must be 0 or more');
const optional   = (check) => (v) => (v === '' ? null : check(v));
const lotCount   = atLeast((n) => Number.isInteger(n) && n >= 2, 'Must be a whole number, 2 or more');

export const DISTRICT = 'District';
export const OTHER_RULES = 'Other rules'; // Most users keep the defaults, so the form folds these.

export const FIELDS = [
  {
    key:     'district_code',
    group:   DISTRICT,
    label:   'Zoning district (optional)',
    type:    'text',
    xs:      12,
    default: '',
  },
  {
    key:      'min_lot_area_sqft',
    group:    'Smallest lot allowed',
    label:    'Area',
    unit:     'sq ft',
    type:     'number',
    xs:       6,
    required: true,
    default:  '',
    example:  '6,000',
    validate: positive,
  },
  {
    key:      'min_lot_width_ft',
    group:    'Smallest lot allowed',
    label:    'Width',
    unit:     'ft',
    type:     'number',
    xs:       6,
    required: true,
    default:  '',
    example:  '50',
    validate: positive,
  },
  {
    key:      'min_lot_depth_ft',
    group:    'Smallest lot allowed',
    label:    'Depth (optional)',
    unit:     'ft',
    type:     'number',
    xs:       12,
    default:  '',
    example:  '100',
    validate: optional(positive),
  },
  {
    key:      'setback_front_ft',
    group:    'Setbacks',
    label:    'Front',
    unit:     'ft',
    type:     'number',
    xs:       4,
    required: true,
    default:  '',
    example:  '20',
    validate: zeroOrMore,
  },
  {
    key:      'setback_side_ft',
    group:    'Setbacks',
    label:    'Side',
    unit:     'ft',
    type:     'number',
    xs:       4,
    required: true,
    default:  '',
    example:  '5',
    validate: zeroOrMore,
  },
  {
    key:      'setback_rear_ft',
    group:    'Setbacks',
    label:    'Rear',
    unit:     'ft',
    type:     'number',
    xs:       4,
    required: true,
    default:  '',
    example:  '20',
    validate: zeroOrMore,
  },
  {
    key:      'minor_subdivision_threshold',
    group:    OTHER_RULES,
    label:    'Most lots staff can approve without a hearing',
    type:     'number',
    xs:       12,
    default:  '4',
    example:  '3',
    validate: optional(lotCount),
  },
  {
    key:      'max_density_units_per_acre',
    group:    OTHER_RULES,
    label:    'Most homes per acre (optional)',
    type:     'number',
    xs:       12,
    default:  '',
    example:  '4',
    validate: optional(positive),
  },
  {
    key:     'requires_public_road_frontage',
    group:   OTHER_RULES,
    label:   'Every lot must touch a public road',
    type:    'checkbox',
    xs:      12,
    default: true,
  },
  {
    key:     'allows_flag_lots',
    group:   OTHER_RULES,
    label:   'Flag lots are allowed',
    type:    'checkbox',
    xs:      12,
    default: false,
  },
  {
    key:      'flag_lot_min_access_strip_ft',
    group:    OTHER_RULES,
    label:    'Flag lot driveway width',
    unit:     'ft',
    type:     'number',
    xs:       12,
    default:  '20',
    show:     (form) => form.allows_flag_lots,
    example:  '20',
    validate: optional(positive),
  },
];

export const GROUPS = [...new Set(FIELDS.map((f) => f.group))];

export const ZONING_DEFAULTS = Object.fromEntries(FIELDS.map((f) => [f.key, f.default]));

export const homesPerAcre = (n) => `${n} ${n === 1 ? 'home' : 'homes'} per acre`;

/** One rule from a saved report, as text. */
export function formatRule(field, value) {
  if (field.type === 'checkbox') return value ? 'Yes' : 'No';
  if (value == null || value === '') return '-';
  return field.unit ? `${value.toLocaleString()} ${field.unit}` : String(value);
}

/** The folded rules in words, so nobody has to open them to know what is assumed. */
export function describeOtherRules(form) {
  const rules = parseForm(form);
  return [
    `Staff can approve up to ${rules.minor_subdivision_threshold} lots`,
    rules.requires_public_road_frontage ? 'every lot must touch a public road' : 'lots do not have to touch a public road',
    rules.allows_flag_lots ? `flag lots allowed with a ${rules.flag_lot_min_access_strip_ft} ft driveway` : 'no flag lots',
    rules.max_density_units_per_acre !== null && `at most ${homesPerAcre(rules.max_density_units_per_acre)}`,
  ].filter(Boolean).join(', ');
}

/** The form as the API takes it. Empty number fields fall back to their default, or null for no such rule. */
export function parseForm(form) {
  return Object.fromEntries(FIELDS.map(({ key, type, default: fallback }) => {
    if (type !== 'number') return [key, form[key]];
    const n = [form[key], fallback].map(toNumber).find((value) => !Number.isNaN(value));
    return [key, n ?? null];
  }));
}

export function getErrors(form) {
  const errors = {};
  for (const field of FIELDS) {
    if (field.type === 'checkbox' || !field.validate) continue;
    if (field.show && !field.show(form)) continue;
    const err = field.validate(String(form[field.key] ?? '').trim());
    if (err) errors[field.key] = err;
  }
  return errors;
}

export function isZoningComplete(form) {
  return Object.keys(getErrors(form)).length === 0;
}
