import { useState, useCallback, forwardRef, useImperativeHandle } from 'react';
import {
  Box, Typography, TextField, Checkbox, FormControlLabel,
  Grid, InputAdornment,
} from '@mui/material';
import { SectionLabel } from './shared';
import { FIELDS, GROUPS, ZONING_DEFAULTS, getErrors, parseForm } from '../zoningFields';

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

  const touch = (key) => setTouched((prev) => new Set([...prev, key]));

  const handleSubmit = useCallback(() => {
    const currentErrors = getErrors(form);
    if (Object.keys(currentErrors).length > 0) {
      setTouched(new Set(FIELDS.map((f) => f.key)));
      return false;
    }
    onSubmit(parseForm(form));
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

    return (
      <TextField
        label={field.label}
        placeholder={field.example}
        value={form[field.key]}
        onChange={set(field.key)}
        onBlur={() => touch(field.key)}
        error={!!fieldError}
        helperText={fieldError}
        required={!!field.required}
        inputProps={field.type === 'number' ? { inputMode: 'decimal' } : undefined}
        InputProps={{
          endAdornment: field.unit && (
            <InputAdornment position="end" disableTypography sx={{ fontSize: 12, color: 'text.secondary' }}>
              {field.unit}
            </InputAdornment>
          ),
        }}
        fullWidth
      />
    );
  };

  return (
    <Box>
      <Typography variant="caption" color="text.secondary" component="p" sx={{ mb: 1.5 }}>
        The city or county zoning map shows the parcel&apos;s district, and its zoning code lists these
        numbers for that district.
      </Typography>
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
