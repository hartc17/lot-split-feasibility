import { useState, useCallback, forwardRef, useImperativeHandle } from 'react';
import {
  Box, Typography, TextField, Checkbox, FormControlLabel,
  Grid, Autocomplete, InputAdornment,
} from '@mui/material';
import { SectionLabel } from './shared';
import { FIELDS, GROUPS, ZONING_DEFAULTS, getErrors, parseValue } from '../zoningFields';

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
