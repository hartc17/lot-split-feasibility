import {
  Box, ButtonBase, Typography, LinearProgress, Divider,
  Table, TableHead, TableBody, TableRow, TableCell, Alert,
} from '@mui/material';
import {
  VERDICT_CONFIG, SUBSCORE_LABELS, REVIEW_TIER_CONFIG, LAYOUT_LABELS, FLAG_SEVERITY_CONFIG,
  UNCHECKED_LABELS, FLOOD_RISK_CONFIG, MAP_LAYER_STYLES, scoreColor, snakeToTitle, formatFeet, formatSqft,
} from '../config';
import { SectionLabel, StatRow, StatusChip } from './shared';

function VerdictCard({ score }) {
  const v = VERDICT_CONFIG[score.recommendation] ?? VERDICT_CONFIG.UNLIKELY;
  return (
    <Box
      sx={{
        display: 'flex',
        alignItems: 'center',
        gap: 1.5,
        p: 1.5,
        mb: 1.5,
        borderRadius: 2,
        bgcolor: v.bg,
        border: `1px solid ${v.border}`,
      }}
    >
      <Typography sx={{ fontSize: 32, fontWeight: 800, color: v.color, lineHeight: 1, minWidth: 44 }}>
        {score.overall}
      </Typography>
      <Box>
        <Typography variant="body2" fontWeight={700} sx={{ color: v.color }}>
          {v.label}
        </Typography>
        <Typography variant="caption" sx={{ color: '#64748b' }}>
          Overall score: {score.overall}/100
        </Typography>
      </Box>
    </Box>
  );
}

function SubScores({ subScores }) {
  return (
    <Box sx={{ mb: 1.5 }}>
      <SectionLabel sx={{ color: '#64748b', mb: 1 }}>Score Breakdown</SectionLabel>
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
        {Object.entries(subScores).map(([key, sub]) => (
          <Box key={key}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.25 }}>
              <Typography variant="caption" fontWeight={600} sx={{ color: '#475569' }}>
                {SUBSCORE_LABELS[key] ?? key}
                <Typography component="span" variant="caption" sx={{ color: '#cbd5e1', ml: 0.5 }}>
                  ({Math.round(sub.weight * 100)}%)
                </Typography>
              </Typography>
              <Typography variant="caption" fontWeight={700}>{sub.score}</Typography>
            </Box>
            <LinearProgress
              variant="determinate"
              value={sub.score}
              sx={{
                height: 5,
                borderRadius: 3,
                bgcolor: '#e2e8f0',
                '& .MuiLinearProgress-bar': { bgcolor: scoreColor(sub.score), borderRadius: 3 },
              }}
            />
            <Typography variant="caption" sx={{ color: '#94a3b8', lineHeight: 1.4, display: 'block', mt: 0.25 }}>
              {sub.explanation}
            </Typography>
          </Box>
        ))}
      </Box>
    </Box>
  );
}

function FlagList({ flags }) {
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
      {flags.map((flag, i) => (
        <Alert
          key={i}
          severity={FLAG_SEVERITY_CONFIG[flag.severity]?.alertSeverity ?? 'info'}
          sx={{ py: 0, fontSize: 11 }}
        >
          {flag.message}
        </Alert>
      ))}
    </Box>
  );
}

function ScenarioPicker({ scenarios, selected, onSelect }) {
  return (
    <Box role="radiogroup" aria-label="Split options" sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
      {scenarios.map((s, i) => {
        const tier = REVIEW_TIER_CONFIG[s.subdivision_review_tier] ?? { label: s.subdivision_review_tier, chipColor: 'gray' };
        const isSelected = i === selected;
        return (
          <ButtonBase
            key={i}
            role="radio"
            aria-checked={isSelected}
            onClick={() => onSelect(i)}
            sx={{
              display: 'flex',
              justifyContent: 'space-between',
              px: 1.25,
              py: 0.75,
              borderRadius: 1,
              border: '1px solid',
              borderColor: isSelected ? '#2563eb' : '#e2e8f0',
              bgcolor: isSelected ? '#eff6ff' : 'transparent',
              '&:hover': { borderColor: '#2563eb' },
              '&.Mui-focusVisible': { outline: '2px solid #2563eb' },
            }}
          >
            <Typography variant="caption" sx={{ color: '#334155' }}>
              <b>{s.num_resulting_lots} lots</b> · {LAYOUT_LABELS[s.lot_layout_type] ?? snakeToTitle(s.lot_layout_type)}
            </Typography>
            <Box sx={{ display: 'flex', gap: 0.5 }}>
              {s.requires_variance && <StatusChip label="Variance" color="yellow" />}
              {s.requires_rezone && <StatusChip label="Rezone" color="red" />}
              <StatusChip label={tier.label} color={tier.chipColor} />
            </Box>
          </ButtonBase>
        );
      })}
    </Box>
  );
}

function LotsTable({ lots }) {
  const colors = MAP_LAYER_STYLES.proposedLot.colors;
  return (
    <Table size="small" sx={{ mt: 1, '& th, & td': { fontSize: 11, py: 0.5, px: 0.75 } }}>
      <TableHead>
        <TableRow sx={{ '& th': { bgcolor: '#f8fafc', color: '#64748b', fontWeight: 600 } }}>
          <TableCell>Lot</TableCell>
          <TableCell align="right">Area</TableCell>
          <TableCell align="right">On road</TableCell>
          <TableCell align="right">Depth</TableCell>
        </TableRow>
      </TableHead>
      <TableBody>
        {lots.map((lot, i) => (
          <TableRow key={i}>
            <TableCell>
              <Box
                component="span"
                sx={{
                  display: 'inline-block', width: 8, height: 8, mr: 0.75, borderRadius: '2px',
                  bgcolor: colors[i % colors.length],
                }}
              />
              {i + 1}
            </TableCell>
            <TableCell align="right">{formatSqft(lot.area_sqft)}</TableCell>
            <TableCell align="right">{formatFeet(lot.frontage_ft)}</TableCell>
            <TableCell align="right">{formatFeet(lot.depth_ft)}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function FloodZones({ zones }) {
  const onMap = Object.keys(FLOOD_RISK_CONFIG).filter((risk) => zones.some((z) => z.risk === risk));
  const parcelPct = (risk) => 100 * zones
    .filter((z) => z.risk === risk)
    .reduce((sum, z) => sum + z.parcel_pct, 0);
  return (
    <Box sx={{ mt: 1.5 }}>
      <SectionLabel sx={{ color: '#64748b' }}>FEMA flood zones</SectionLabel>
      {onMap.length === 0 && (
        <Typography variant="caption" sx={{ color: '#64748b' }}>None on or near this parcel.</Typography>
      )}
      {onMap.map((risk) => {
        const cfg = FLOOD_RISK_CONFIG[risk];
        const pct = parcelPct(risk);
        return (
          <Box key={risk} sx={{ display: 'flex', alignItems: 'center', gap: 0.75, py: 0.25 }}>
            <Box sx={{ width: 12, height: 12, borderRadius: '2px', bgcolor: cfg.fill, border: `1px solid ${cfg.stroke}` }} />
            <Typography variant="caption" sx={{ color: '#475569', flexGrow: 1 }}>{cfg.label}</Typography>
            <Typography variant="caption" fontWeight={600} sx={{ color: '#334155' }}>
              {pct >= 1 ? `${Math.round(pct)}% of parcel` : pct > 0.05 ? 'Under 1% of parcel' : 'Nearby only'}
            </Typography>
          </Box>
        );
      })}
    </Box>
  );
}

function NotChecked({ risks }) {
  return (
    <Box sx={{ mt: 1.5 }}>
      <SectionLabel sx={{ color: '#64748b' }}>Not checked</SectionLabel>
      <Typography variant="caption" sx={{ color: '#64748b', display: 'block', mb: 0.75, lineHeight: 1.4 }}>
        The score does not cover these. Any of them could rule out a split.
      </Typography>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
        {risks.map((risk) => (
          <StatusChip key={risk} label={UNCHECKED_LABELS[risk] ?? snakeToTitle(risk)} />
        ))}
      </Box>
    </Box>
  );
}

function ManualSplitResults({ manualSplit }) {
  const inFloodZone = manualSplit.flags?.includes('FLOOD_ZONE_EXPOSURE');
  const hasSetbackIssue = manualSplit.flags?.includes('EXISTING_STRUCTURE_SETBACK_VIOLATION');
  return (
    <Box sx={{ mt: 1.5 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, mb: 1 }}>
        <SectionLabel sx={{ mb: 0, color: '#64748b' }}>Manual Split</SectionLabel>
        <StatusChip
          label={manualSplit.all_sections_viable ? 'All viable' : 'Issues found'}
          color={manualSplit.all_sections_viable ? 'green' : 'red'}
        />
        {inFloodZone && <StatusChip label="Flood zone" color="yellow" />}
      </Box>
      {manualSplit.sections.map((s, i) => {
        const viable = s.meets_min_lot_size && s.meets_min_frontage && s.has_buildable_envelope;
        const hasCoverage = s.existing_coverage_sqft > 0;
        return (
          <Box key={i}>
            <StatRow
              label={`Section ${i + 1}`}
              value={`${s.area_sqft.toLocaleString(undefined, { maximumFractionDigits: 0 })} sqft`}
              sx={{ borderBottom: 'none' }}
            >
              <StatusChip label={viable ? 'OK' : 'Issues'} color={viable ? 'green' : 'red'} />
              {hasSetbackIssue && (
                <StatusChip label="Setback" color="red" />
              )}
            </StatRow>
            {hasCoverage && (
              <StatRow
                label="Existing coverage"
                value={`${(s.existing_coverage_pct * 100).toFixed(1)}%`}
                sx={{ borderBottom: i < manualSplit.sections.length - 1 ? '1px solid #f8fafc' : 'none', py: 0.25 }}
              />
            )}
          </Box>
        );
      })}
    </Box>
  );
}

export default function ResultsPanel({
  results, selectedScenario, onSelectScenario, lotsHiddenBySplitLines,
}) {
  const {
    score, max_theoretical_lots, scenarios, disqualifying_flags, flood_zones, not_checked,
    data_gap, manual_split,
  } = results;
  const scenario = scenarios[selectedScenario];

  return (
    <Box sx={{ p: 2 }}>
      <VerdictCard score={score} />

      {not_checked.includes('EXISTING_BUILDINGS') && (
        <Alert severity="warning" sx={{ py: 0, mb: 1.5, fontSize: 11 }}>
          We could not confirm whether this parcel has buildings on it, so these results assume it
          is vacant. Check aerial imagery first.
        </Alert>
      )}

      {disqualifying_flags.length > 0 && (
        <Box sx={{ mb: 1.5 }}>
          <SectionLabel sx={{ color: '#64748b' }}>Why</SectionLabel>
          <FlagList flags={disqualifying_flags} />
        </Box>
      )}

      {scenario ? (
        <Box sx={{ mb: 1.5 }}>
          <SectionLabel sx={{ color: '#64748b' }}>Split options</SectionLabel>
          <ScenarioPicker scenarios={scenarios} selected={selectedScenario} onSelect={onSelectScenario} />
          <LotsTable lots={scenario.lots} />
          <Typography variant="caption" sx={{ color: '#94a3b8', display: 'block', mt: 0.75, lineHeight: 1.4 }}>
            {lotsHiddenBySplitLines
              ? 'Clear your own split lines to see these lots on the map.'
              : 'Dashed lines on the map show where each lot can be built on.'}
          </Typography>
          {scenario.risk_flags.length > 0 && (
            <Box sx={{ mt: 1 }}><FlagList flags={scenario.risk_flags} /></Box>
          )}
        </Box>
      ) : disqualifying_flags.length === 0 && (
        <Typography variant="caption" sx={{ color: '#64748b', display: 'block', mb: 1.5 }}>
          No split layout fits this parcel under these zoning rules.
        </Typography>
      )}

      <StatRow label="Most lots the area allows" value={max_theoretical_lots ?? '-'}>
        {data_gap && <StatusChip label="Data gap" color="yellow" />}
      </StatRow>

      {!not_checked.includes('FLOOD_ZONES') && <FloodZones zones={flood_zones} />}
      <NotChecked risks={not_checked} />

      <Divider sx={{ my: 1.5 }} />
      <SubScores subScores={score.sub_scores} />

      {manual_split && (
        <>
          <Divider sx={{ my: 1.5 }} />
          <ManualSplitResults manualSplit={manual_split} />
        </>
      )}
    </Box>
  );
}
