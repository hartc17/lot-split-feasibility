/**
 * Shared layout primitives used across all sidebar panels.
 *
 * Components:
 *   Section            - titled panel section, always open
 *   Step               - numbered section that shows when it is done
 *   TitleBlock         - ruled row of facts, like the title block of a plat
 *   PointMark          - open or filled circle, for in progress and done
 *   LotNumber          - circled lot number in the lot's color
 *   CollapsibleSection - titled panel section with expand/collapse toggle
 *   SectionLabel       - small heading for sub-sections
 *   SplitFlags         - what is wrong with a split line the user drew
 *   StatRow            - label / value pair in a horizontal layout
 *   StatusChip         - small categorical badge; color keyed to CHIP_COLORS below
 */

import { useRef, useState } from 'react';
import { Alert, Box, Typography, Chip, ButtonBase, Collapse } from '@mui/material';
import CheckIcon from '@mui/icons-material/Check';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import { MAP_LAYER_STYLES, SPLIT_FLAG_CONFIG, snakeToTitle } from '../config';

// ── Color palette for StatusChip ─────────────────────────────────────────────
// Add entries here when a new semantic color is needed.

const CHIP_COLORS = {
  green:  { bg: '#ddebdf', color: '#17553a' },
  yellow: { bg: '#f6e8c3', color: '#6b4700' },
  red:    { bg: '#f7dcd8', color: '#8c1d17' },
  gray:   { bg: '#e6e9e4', color: '#414c46' },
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

/** A numbered part of the setup. `summary` is what the user chose, once `isDone`. */
export function Step({ number, title, isDone, summary, action, children }) {
  return (
    <Box component="section" sx={{ ...SECTION_SX, px: 2.5, py: 2, display: 'grid', gridTemplateColumns: '26px 1fr', columnGap: 1.5 }}>
      <Box
        aria-hidden
        sx={{
          width: 26, height: 26, borderRadius: '50%', display: 'grid', placeItems: 'center',
          border: '1.5px solid', borderColor: 'text.primary', fontSize: 14, fontWeight: 650,
          ...(isDone && { bgcolor: 'text.primary', color: 'background.paper' }),
        }}
      >
        {isDone ? <CheckIcon sx={{ fontSize: 16 }} /> : number}
      </Box>
      <Box sx={{ minWidth: 0 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minHeight: 26 }}>
          <Typography variant="h2">{title}</Typography>
          <Typography variant="caption" color="text.secondary" noWrap sx={{ ml: 'auto' }}>{isDone && summary}</Typography>
          {action}
        </Box>
        {children && <Box sx={{ mt: 1 }}>{children}</Box>}
      </Box>
    </Box>
  );
}

/** `cells` are `{label, value, color, grow}`. */
export function TitleBlock({ cells, sx }) {
  return (
    <Box
      component="dl"
      sx={{ display: 'flex', m: 0, flexShrink: 0, borderBottom: '1px solid', borderColor: 'text.primary', ...sx }}
    >
      {cells.map(({ label, value, color, grow = 1 }) => (
        <Box
          key={label}
          sx={{ flex: `${grow} 1 0`, minWidth: 0, px: 1.5, py: 1, '&:first-of-type': { pl: 2.5 }, '&:not(:first-of-type)': { borderLeft: '1px solid', borderColor: 'text.primary' } }}
        >
          <Typography component="dt" noWrap color="text.secondary" sx={{ fontSize: 12, lineHeight: 1.3 }}>{label}</Typography>
          <Typography component="dd" noWrap title={String(value)} sx={{ m: 0, fontSize: 15, fontWeight: 650, lineHeight: 1.35, color }}>{value}</Typography>
        </Box>
      ))}
    </Box>
  );
}

/** Surveyors draw a found point as an open circle and a set one as a filled circle. */
export function PointMark({ isDone }) {
  return (
    <Box
      component="span"
      aria-hidden
      sx={{
        display: 'inline-block', width: 10, height: 10, mr: 0.875, borderRadius: '50%', verticalAlign: '-0.5px',
        border: '2px solid', borderColor: 'text.primary', bgcolor: isDone ? 'text.primary' : 'transparent',
      }}
    />
  );
}

export function LotNumber({ index }) {
  const { colors } = MAP_LAYER_STYLES.proposedLot;
  return (
    <Box
      component="span"
      sx={{
        display: 'inline-grid', placeItems: 'center', width: 22, height: 22, borderRadius: '50%',
        border: '1.5px solid', borderColor: 'text.primary', bgcolor: `${colors[index % colors.length]}99`,
        fontSize: 12, fontWeight: 650,
      }}
    >
      {index + 1}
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
      sx={{ fontSize: 12, fontWeight: 600, height: 20, borderRadius: 0.5, '& .MuiChip-label': { px: 0.75 }, bgcolor: c.bg, color: c.color, ...sx }}
    />
  );
}
