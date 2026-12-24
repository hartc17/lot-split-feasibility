/**
 * Shared layout primitives used across all sidebar panels.
 *
 * Components:
 *   Section            - titled panel section, always open
 *   CollapsibleSection - titled panel section with expand/collapse toggle
 *   SectionLabel       - small heading for sub-sections
 *   SplitFlags         - what is wrong with a split line the user drew
 *   StatRow            - label / value pair in a horizontal layout
 *   StatusChip         - small categorical badge; color keyed to CHIP_COLORS below
 */

import { useRef, useState } from 'react';
import { Alert, Box, Typography, Chip, ButtonBase, Collapse } from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import { SPLIT_FLAG_CONFIG, snakeToTitle } from '../config';

// ── Color palette for StatusChip ─────────────────────────────────────────────
// Add entries here when a new semantic color is needed.

const CHIP_COLORS = {
  green:  { bg: '#dcfce7', color: '#166534' },
  yellow: { bg: '#fef9c3', color: '#854d0e' },
  red:    { bg: '#fee2e2', color: '#991b1b' },
  gray:   { bg: '#f1f5f9', color: '#475569' },
};

const SECTION_SX = { borderBottom: '1px solid', borderColor: 'divider' };

// ── Components ────────────────────────────────────────────────────────────────

/** Titled sidebar section. `action` sits at the right of the heading. */
export function Section({ title, action, children }) {
  return (
    <Box component="section" sx={{ ...SECTION_SX, px: 2.5, py: 2 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
        <Typography variant="h2">{title}</Typography>
        {action}
      </Box>
      {children}
    </Box>
  );
}

/** Like Section, but the heading opens and closes it. */
export function CollapsibleSection({ title, children, defaultOpen = true }) {
  const [open, setOpen] = useState(defaultOpen);
  const sectionRef = useRef(null);
  const showContent = () => sectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  return (
    <Box component="section" ref={sectionRef} sx={SECTION_SX}>
      <ButtonBase
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        sx={{
          width: '100%',
          display: 'flex',
          justifyContent: 'space-between',
          px: 2.5,
          py: 1.75,
          '&:hover, &.Mui-focusVisible': { bgcolor: 'action.hover' },
        }}
      >
        <Typography variant="h2" component="h2">{title}</Typography>
        <ExpandMoreIcon
          sx={{
            fontSize: 20,
            color: 'text.secondary',
            transform: open ? 'rotate(180deg)' : 'none',
            transition: 'transform 0.15s',
          }}
        />
      </ButtonBase>
      <Collapse in={open} onEntered={showContent}>
        <Box sx={{ px: 2.5, pb: 2 }}>{children}</Box>
      </Collapse>
    </Box>
  );
}

/**
 * Heading for sub-sections within a panel.
 * Default bottom margin is 0.75; override via sx when you need tighter spacing.
 */
export function SectionLabel({ children, sx }) {
  return (
    <Typography variant="h3" sx={{ mb: 0.75, ...sx }}>
      {children}
    </Typography>
  );
}

export function SplitFlags({ flags }) {
  return [...new Set(flags)].map((flag) => (
    <Alert key={flag} severity={SPLIT_FLAG_CONFIG[flag]?.severity ?? 'warning'} sx={{ mb: 1 }}>
      {SPLIT_FLAG_CONFIG[flag]?.message ?? snakeToTitle(flag)}
    </Alert>
  ));
}

/**
 * Horizontal label / value row.
 *
 *   <StatRow label="Max lots" value={4}>
 *     <StatusChip label="Data gap" color="yellow" />
 *   </StatRow>
 */
export function StatRow({ label, value, children, sx }) {
  return (
    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', py: 0.5, ...sx }}>
      <Typography variant="caption" color="text.secondary">{label}</Typography>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
        {value !== undefined && (
          <Typography variant="caption" fontWeight={600}>{value}</Typography>
        )}
        {children}
      </Box>
    </Box>
  );
}

/**
 * Small categorical badge. `color` must be a key of CHIP_COLORS above.
 *
 *   <StatusChip label="Staff approval" color="green" />
 *   <StatusChip label="Rezone"         color="red" />
 */
export function StatusChip({ label, color = 'gray', sx }) {
  const c = CHIP_COLORS[color] ?? CHIP_COLORS.gray;
  return (
    <Chip
      label={label}
      size="small"
      sx={{ fontSize: 11, fontWeight: 500, height: 20, bgcolor: c.bg, color: c.color, ...sx }}
    />
  );
}
