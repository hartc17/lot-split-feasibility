import { Box, Typography, Button, IconButton, CircularProgress, Alert } from '@mui/material';
import ContentCutIcon from '@mui/icons-material/ContentCut';
import DeleteIcon from '@mui/icons-material/DeleteOutlined';
import StopIcon from '@mui/icons-material/Stop';
import { SectionLabel, StatRow, StatusChip } from './shared';
import { snakeToTitle, formatFeet, formatSqft } from '../config';

function SectionCard({ section, index }) {
  const viable = (
    section.meets_min_lot_size &&
    section.meets_min_frontage &&
    section.has_buildable_envelope
  );
  return (
    <Box
      sx={{
        mb: 1,
        p: 1,
        borderRadius: 1,
        border: `1px solid ${viable ? '#bbf7d0' : '#fecaca'}`,
        bgcolor: viable ? '#f0fdf4' : '#fef2f2',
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
  splitMode,
  onToggleSplitMode,
  onRemoveSplitLine,
  onClearSplitLines,
}) {
  const hasSections = splitSections?.sections?.length > 0;

  return (
    <Box>
      <Typography variant="caption" color="text.secondary" component="p" sx={{ mb: 1 }}>
        {splitMode
          ? 'Click to start the line, then click again to finish. It is extended to reach both sides of the parcel.'
          : 'Optional. Draw where you would cut the parcel, and each piece is checked against the zoning rules.'}
      </Typography>
      <Box sx={{ display: 'flex', gap: 1 }}>
        <Button
          fullWidth
          variant={splitMode ? 'contained' : 'outlined'}
          color={splitMode ? 'warning' : 'primary'}
          startIcon={splitMode ? <StopIcon /> : <ContentCutIcon />}
          onClick={onToggleSplitMode}
        >
          {splitMode ? 'Stop drawing' : 'Draw a split line'}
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

      {splitSectionsLoading && (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 2 }}>
          <CircularProgress size={18} />
        </Box>
      )}

      {hasSections && !splitSectionsLoading && (
        <Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, mb: 1 }}>
            <SectionLabel sx={{ mb: 0 }}>
              Pieces
            </SectionLabel>
            <StatusChip
              label={splitSections.all_sections_viable ? 'All fit' : 'Problems found'}
              color={splitSections.all_sections_viable ? 'green' : 'red'}
            />
          </Box>

          {splitSections.flags.includes('SPLIT_LINE_CROSSES_STRUCTURE') && (
            <Alert severity="error" sx={{ mb: 1 }}>
              This line crosses an existing building, so the split does not work as drawn.
            </Alert>
          )}

          {splitSections.flags.includes('EXISTING_STRUCTURE_SETBACK_VIOLATION') && (
            <Alert severity="warning" sx={{ mb: 1 }}>
              An existing building is closer to this line than the side setback allows.
            </Alert>
          )}

          {splitSections.sections.map((s, i) => (
            <SectionCard key={i} section={s} index={i} />
          ))}

          {splitSections.flags.filter(
            (f) => f !== 'SPLIT_LINE_CROSSES_STRUCTURE' && f !== 'EXISTING_STRUCTURE_SETBACK_VIOLATION'
          ).length > 0 && (
            <Box sx={{ mt: 0.5 }}>
              {splitSections.flags
                .filter((f) => f !== 'SPLIT_LINE_CROSSES_STRUCTURE' && f !== 'EXISTING_STRUCTURE_SETBACK_VIOLATION')
                .map((f) => (
                  <Alert key={f} severity="warning" sx={{ mb: 0.5 }}>
                    {snakeToTitle(f)}
                  </Alert>
                ))}
            </Box>
          )}
        </Box>
      )}
    </Box>
  );
}
