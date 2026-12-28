import { useEffect, useRef } from 'react';
import { Box, Typography, Button, IconButton, CircularProgress, Alert } from '@mui/material';
import ContentCutIcon from '@mui/icons-material/ContentCut';
import DeleteIcon from '@mui/icons-material/DeleteOutlined';
import { SectionLabel, SplitFlags, StatRow, StatusChip } from './shared';
import { formatFeet, formatSqft } from '../config';
import { isAllowedPiece } from '../findings';

function SectionCard({ section, index, hasDepthRule }) {
  const viable = isAllowedPiece(section);
  return (
    <Box
      sx={{
        mb: 1,
        p: 1.5,
        borderRadius: 1,
        bgcolor: 'background.default',
      }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, mb: 0.5 }}>
        <Typography variant="h3">
          Piece {index + 1}
        </Typography>
        <StatusChip label={viable ? 'Fits' : 'Problems'} color={viable ? 'green' : 'red'} />
      </Box>
      <StatRow label="Area" value={formatSqft(section.area_sqft)} sx={{ py: 0.25 }} />
      <StatRow label="On the road" value={formatFeet(section.frontage_ft)} sx={{ py: 0.25 }} />
      <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap', mt: 0.5 }}>
        <StatusChip
          label={section.meets_min_lot_size ? 'Big enough' : 'Too small'}
          color={section.meets_min_lot_size ? 'green' : 'red'}
        />
        <StatusChip
          label={section.meets_min_frontage ? 'Wide enough' : 'Too narrow'}
          color={section.meets_min_frontage ? 'green' : 'red'}
        />
        {hasDepthRule && <StatusChip
          label={section.meets_min_depth ? 'Deep enough' : 'Too shallow'}
          color={section.meets_min_depth ? 'green' : 'red'}
        />}
        <StatusChip
          label={section.has_buildable_envelope ? 'Room to build' : 'No room to build'}
          color={section.has_buildable_envelope ? 'green' : 'red'}
        />
      </Box>
    </Box>
  );
}

export default function SplitPanel({
  splitLines,
  splitSections,
  splitSectionsLoading,
  waitingFor,
  buildingsUnknown,
  hasDepthRule,
  splitMode,
  onStartSplit,
  onRemoveSplitLine,
  onClearSplitLines,
}) {
  const hasSections = splitSections?.sections?.length > 0;
  const piecesRef    = useRef(null);
  const lineCountRef = useRef(splitLines.length);

  // Shows the verdict on a line just drawn, but does not move the panel while a zoning field changes.
  useEffect(() => {
    if (!hasSections || splitSectionsLoading || lineCountRef.current === splitLines.length) return;
    lineCountRef.current = splitLines.length;
    piecesRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [hasSections, splitSectionsLoading, splitLines.length]);

  return (
    <Box>
      <Typography variant="caption" color="text.secondary" component="p" sx={{ mb: 1 }}>
        Optional. Draw where you would cut the parcel, and each piece is checked against the zoning rules.
      </Typography>
      <Box sx={{ display: 'flex', gap: 1 }}>
        <Button
          fullWidth
          variant="outlined"
          startIcon={<ContentCutIcon />}
          disabled={splitMode}
          onClick={onStartSplit}
        >
          {splitLines.length > 0 ? 'Draw another line' : 'Draw a split line'}
        </Button>
        {splitLines.length > 0 && (
          <Button
            variant="outlined"
            color="error"
            onClick={onClearSplitLines}
            sx={{ minWidth: 'auto', px: 1.25, flexShrink: 0 }}
          >
            Clear
          </Button>
        )}
      </Box>

      {splitLines.length > 0 && (
        <Box sx={{ my: 1.5 }}>
          <SectionLabel>Lines drawn</SectionLabel>
          {splitLines.map((line, i) => (
            <Box
              key={line.id}
              sx={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                py: 0.25,
              }}
            >
              <Typography variant="caption">
                Line {i + 1}
              </Typography>
              <IconButton
                size="small"
                onClick={() => onRemoveSplitLine(line.id)}
                sx={{ p: 0.25 }}
                aria-label={`Remove split line ${i + 1}`}
              >
                <DeleteIcon sx={{ fontSize: 16 }} />
              </IconButton>
            </Box>
          ))}
        </Box>
      )}

      {splitLines.length > 0 && waitingFor && (
        <Alert severity="info">{waitingFor}</Alert>
      )}

      {hasSections && buildingsUnknown && (
        <Alert severity="warning" sx={{ mb: 1 }}>Existing buildings were not checked.</Alert>
      )}

      {splitSectionsLoading && (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 2 }}>
          <CircularProgress size={18} />
        </Box>
      )}

      {hasSections && !splitSectionsLoading && (
        <Box ref={piecesRef} sx={{ scrollMarginTop: 12 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, mb: 1 }}>
            <SectionLabel sx={{ mb: 0 }}>
              Pieces
            </SectionLabel>
            <StatusChip
              label={splitSections.all_sections_viable ? 'All fit' : 'Problems found'}
              color={splitSections.all_sections_viable ? 'green' : 'red'}
            />
          </Box>

          <SplitFlags flags={splitSections.flags} />

          {splitSections.sections.length > 1 && splitSections.sections.map((s, i) => (
            <SectionCard key={i} section={s} index={i} hasDepthRule={hasDepthRule} />
          ))}
        </Box>
      )}
    </Box>
  );
}
