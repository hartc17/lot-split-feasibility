import { useState, useCallback, forwardRef, useImperativeHandle } from 'react';
import {
  Box, Typography, TextField, Checkbox, FormControlLabel,
  Grid, Autocomplete, InputAdornment,
} from '@mui/material';
import { SectionLabel } from './shared';

// ── Field schema ───────────────────────────────────────────────────────────────

const positive = (v) => {
  if (v === '') return 'Required';
  return parseFloat(v) > 0 ? null : 'Must be above 0';
};
const zeroOrMore = (v) => {
  if (v === '') return 'Required';
  return parseFloat(v) >= 0 ? null : 'Must be 0 or more';
};

const FIELDS = [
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

const GROUPS = [...new Set(FIELDS.map((f) => f.group))];

// eslint-disable-next-line react-refresh/only-export-components -- ZONING_DEFAULTS is derived from FIELDS defined in this file; moving it out would split the schema
export const ZONING_DEFAULTS = Object.fromEntries(FIELDS.map((f) => [f.key, f.default]));

function parseValue(field, raw) {
  if (field.type !== 'number') return raw;
  const n = field.integer ? parseInt(raw, 10) : parseFloat(raw);
  if (!isNaN(n)) return n;
  return field.integer ? parseInt(field.default, 10) : parseFloat(field.default);
}

function getErrors(form) {
  const errors = {};
  for (const field of FIELDS) {
    if (field.type === 'checkbox' || !field.validate) continue;
    if (field.show && !field.show(form)) continue;
    const err = field.validate(String(form[field.key] ?? ''));
    if (err) errors[field.key] = err;
  }
  return errors;
}

// eslint-disable-next-line react-refresh/only-export-components -- same reason as ZONING_DEFAULTS
export function isZoningComplete(form) {
  return Object.keys(getErrors(form)).length === 0;
}

// ── Component ─────────────────────────────────────────────────────────────────

const ZoningPanel = forwardRef(function ZoningPanel({
  onSubmit, initialValues, onFormChange,
}, ref) {
  const [form, setForm]       = useState(initialValues ?? ZONING_DEFAULTS);
  const [touched, setTouched] = useState(new Set());

  const errors = getErrors(form);

  const set = (key) => (e) => {
    const val  = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    const next = { ...form, [key]: val };
    setForm(next);
    onFormChange?.(next);
  };

  const setVal = (key, val) => {
    const next = { ...form, [key]: val };
    setForm(next);
    setTouched((prev) => new Set([...prev, key]));
    onFormChange?.(next);
  };

  const touch = (key) => setTouched((prev) => new Set([...prev, key]));

  const handleSubmit = useCallback(() => {
    const currentErrors = getErrors(form);
    if (Object.keys(currentErrors).length > 0) {
      setTouched(new Set(FIELDS.map((f) => f.key)));
      return false;
    }
    onSubmit(Object.fromEntries(FIELDS.map((f) => [f.key, parseValue(f, form[f.key])])));
    return true;
  }, [form, onSubmit]);

  useImperativeHandle(ref, () => ({ submit: handleSubmit }), [handleSubmit]);

  const renderField = (field) => {
    const fieldError = touched.has(field.key) ? (errors[field.key] ?? null) : null;

    if (field.type === 'checkbox') {
      return (
        <FormControlLabel
          sx={{ my: -0.5 }}
          control={<Checkbox checked={form[field.key]} onChange={set(field.key)} size="small" />}
          label={<Typography variant="body2">{field.label}</Typography>}
        />
      );
    }

    const common = {
      label: field.label,
      error: !!fieldError,
      helperText: fieldError,
      required: !!field.required,
    };
    if (!field.presets) {
      return (
        <TextField
          {...common}
          type={field.type}
          value={form[field.key]}
          onChange={set(field.key)}
          onBlur={() => touch(field.key)}
          fullWidth
        />
      );
    }
    return (
      <Autocomplete
        freeSolo
        disableClearable
        size="small"
        options={field.presets.map(String)}
        filterOptions={(options) => options}
        inputValue={String(form[field.key] ?? '')}
        onInputChange={(_, val) => setVal(field.key, val)}
        onBlur={() => touch(field.key)}
        renderInput={(params) => (
          <TextField
            {...params}
            {...common}
            inputProps={{ ...params.inputProps, inputMode: 'decimal' }}
            InputProps={{
              ...params.InputProps,
              endAdornment: field.unit && (
                <InputAdornment position="end" disableTypography sx={{ fontSize: 12, color: 'text.secondary' }}>
                  {field.unit}
                </InputAdornment>
              ),
            }}
          />
        )}
      />
    );
  };

  return (
    <Box>
      {GROUPS.map((group) => (
        <Box key={group} sx={{ '& + &': { mt: 2 } }}>
          <SectionLabel sx={{ mb: 1, color: 'text.secondary' }}>{group}</SectionLabel>
          <Grid container spacing={1.25}>
            {FIELDS.filter((f) => f.group === group && (!f.show || f.show(form))).map((field) => (
              <Grid item xs={field.xs} key={field.key}>{renderField(field)}</Grid>
            ))}
          </Grid>
        </Box>
      ))}
    </Box>
  );
});

export default ZoningPanel;
