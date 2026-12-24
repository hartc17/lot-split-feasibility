/** The zoning rules: one entry per field drives the form, its checks and the report. */

const positive = (v) => {
  if (v === '') return 'Required';
  return parseFloat(v) > 0 ? null : 'Must be above 0';
};
const zeroOrMore = (v) => {
  if (v === '') return 'Required';
  return parseFloat(v) >= 0 ? null : 'Must be 0 or more';
};

export const FIELDS = [
  {
    key:      'min_lot_area_sqft',
    group:    'Smallest lot allowed',
    label:    'Area',
    unit:     'sq ft',
    type:     'number',
    xs:       6,
    required: true,
    default:  '',
    presets:  [5000, 6000, 7500, 8000, 10000, 12000],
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
    presets:  [40, 50, 60, 70, 80],
    validate: positive,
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
    presets:  [15, 20, 25],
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
    presets:  [3, 5, 10],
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
    presets:  [15, 20, 25],
    validate: zeroOrMore,
  },
  {
    key:      'minor_subdivision_threshold',
    group:    'Other rules',
    label:    'Most lots staff can approve without a hearing',
    type:     'number',
    xs:       12,
    default:  '4',
    integer:  true,
    presets:  [2, 3, 4, 5],
    validate: (v) => (v === '' || parseInt(v, 10) >= 2 ? null : 'Must be at least 2'),
  },
  {
    key:     'district_code',
    group:   'Other rules',
    label:   'Zoning district (optional)',
    type:    'text',
    xs:      12,
    default: '',
  },
  {
    key:     'requires_public_road_frontage',
    group:   'Other rules',
    label:   'Every lot must touch a public road',
    type:    'checkbox',
    xs:      12,
    default: true,
  },
  {
    key:     'allows_flag_lots',
    group:   'Other rules',
    label:   'Flag lots are allowed',
    type:    'checkbox',
    xs:      12,
    default: false,
  },
  {
    key:      'flag_lot_min_access_strip_ft',
    group:    'Other rules',
    label:    'Flag lot driveway width',
    unit:     'ft',
    type:     'number',
    xs:       12,
    default:  '20',
    show:     (form) => form.allows_flag_lots,
    presets:  [15, 20, 30],
    validate: (v) => (v === '' ? null : zeroOrMore(v)),
  },
];

export const GROUPS = [...new Set(FIELDS.map((f) => f.group))];

export const ZONING_DEFAULTS = Object.fromEntries(FIELDS.map((f) => [f.key, f.default]));

export function parseValue(field, raw) {
  if (field.type !== 'number') return raw;
  const n = field.integer ? parseInt(raw, 10) : parseFloat(raw);
  if (!isNaN(n)) return n;
  return field.integer ? parseInt(field.default, 10) : parseFloat(field.default);
}

export function getErrors(form) {
  const errors = {};
  for (const field of FIELDS) {
    if (field.type === 'checkbox' || !field.validate) continue;
    if (field.show && !field.show(form)) continue;
    const err = field.validate(String(form[field.key] ?? ''));
    if (err) errors[field.key] = err;
  }
  return errors;
}

export function isZoningComplete(form) {
  return Object.keys(getErrors(form)).length === 0;
}
