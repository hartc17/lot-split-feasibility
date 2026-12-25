import { useState, forwardRef, useImperativeHandle } from 'react';
import {
  Box, Button, ButtonBase, Typography, TextField, Checkbox, Collapse, FormControlLabel,
  Grid, InputAdornment, ListItemText, Menu, MenuItem,
} from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import { SectionLabel } from './shared';
import { DISTRICT, FIELDS, GROUPS, OTHER_RULES, ZONING_DEFAULTS, describeOtherRules, getErrors, isZoningComplete } from '../zoningFields';

/** Fills the form from another site. Sites in the same district share their rules. */
function CopyRules({ sites, onCopy }) {
  const [anchorEl, setAnchorEl] = useState(null);
  return (
    <>
      <Button variant="outlined" onClick={(e) => setAnchorEl(e.currentTarget)} aria-haspopup="menu" sx={{ mb: 1.5 }}>
        Copy rules from another site
      </Button>
      <Menu anchorEl={anchorEl} open={anchorEl !== null} onClose={() => setAnchorEl(null)}>
        {sites.map((site) => {
          const { district_code: district, min_lot_area_sqft: area, min_lot_width_ft: width } = site.zoningForm;
          return (
            <MenuItem key={site.id} onClick={() => { setAnchorEl(null); onCopy(site.zoningForm); }}>
              <ListItemText
                primary={`${district.trim() ? `${district.trim()}: ` : ''}${area} sq ft, ${width} ft wide`}
                secondary={site.label}
                primaryTypographyProps={{ variant: 'body2', fontWeight: 600 }}
                secondaryTypographyProps={{ variant: 'caption', noWrap: true, sx: { maxWidth: 300 } }}
              />
            </MenuItem>
          );
        })}
      </Menu>
    </>
  );
}

// ── Component ─────────────────────────────────────────────────────────────────

const ZoningPanel = forwardRef(function ZoningPanel({
  initialValues, onFormChange, copyFrom,
}, ref) {
  const [form, setForm]       = useState(initialValues ?? ZONING_DEFAULTS);
  const [touched, setTouched] = useState(new Set());
  const [isOtherOpen, setIsOtherOpen] = useState(false);

  const errors = getErrors(form);

  const change = (next) => {
    setForm(next);
    onFormChange(next);
  };

  const set = (key) => (e) => change({ ...form, [key]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  // Tabbing past an empty field is not a mistake yet.
  const touch = (key) => { if (form[key] !== '') setTouched((prev) => new Set([...prev, key])); };

  /** Shows every problem and returns the key of the first field that has one, or null. */
  const showProblems = () => {
    const problems = FIELDS.filter((f) => errors[f.key]);
    if (problems.length === 0) return null;
    setTouched(new Set(FIELDS.map((f) => f.key)));
    if (problems.some((f) => f.group === OTHER_RULES)) setIsOtherOpen(true);
    return problems[0].key;
  };

  useImperativeHandle(ref, () => ({ showProblems }));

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
        name={field.key}
        placeholder={field.example}
        value={form[field.key]}
        onChange={set(field.key)}
        onBlur={() => touch(field.key)}
        error={!!fieldError}
        helperText={fieldError}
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

  const renderFields = (group) => (
    <Grid container spacing={1.25}>
      {FIELDS.filter((f) => f.group === group && (!f.show || f.show(form))).map((field) => (
        <Grid item xs={field.xs} key={field.key}>{renderField(field)}</Grid>
      ))}
    </Grid>
  );

  return (
    <Box>
      <Typography variant="caption" color="text.secondary" component="p" sx={{ mb: 1.5 }}>
        The city or county zoning code lists these numbers for the parcel&apos;s district.
      </Typography>
      {copyFrom.length > 0 && !isZoningComplete(form) && <CopyRules sites={copyFrom} onCopy={change} />}
      {GROUPS.filter((group) => group !== OTHER_RULES).map((group) => (
        <Box key={group} sx={{ '& + &': { mt: 1.5 } }}>
          {group !== DISTRICT && <SectionLabel sx={{ mb: 1, color: 'text.secondary' }}>{group}</SectionLabel>}
          {renderFields(group)}
        </Box>
      ))}
      <ButtonBase
        onClick={() => setIsOtherOpen(!isOtherOpen)}
        aria-expanded={isOtherOpen}
        sx={{ display: 'flex', alignItems: 'flex-start', gap: 1, width: 'calc(100% + 16px)', mx: -1, mt: 1.25, px: 1, py: 0.75, borderRadius: 1, textAlign: 'left', '&:hover': { bgcolor: 'action.hover' } }}
      >
        <Box sx={{ flexGrow: 1 }}>
          <SectionLabel sx={{ mb: 0.25, color: 'text.secondary' }}>{OTHER_RULES}</SectionLabel>
          {!isOtherOpen && <Typography variant="caption" component="p">{describeOtherRules(form)}.</Typography>}
        </Box>
        <ExpandMoreIcon sx={{ fontSize: 20, color: 'text.secondary', transform: isOtherOpen ? 'rotate(180deg)' : 'none' }} />
      </ButtonBase>
      <Collapse in={isOtherOpen} unmountOnExit>
        <Box sx={{ pt: 1 }}>{renderFields(OTHER_RULES)}</Box>
      </Collapse>
    </Box>
  );
});

export default ZoningPanel;
