import {
  Box, ButtonBase, Typography, LinearProgress, Link, Divider,
  Table, TableHead, TableBody, TableRow, TableCell, Alert,
} from '@mui/material';
import {
  VERDICT_CONFIG, SUBSCORE_LABELS, REVIEW_TIER_CONFIG, LAYOUT_LABELS, FLAG_SEVERITY_CONFIG,
  UNCHECKED_LABELS, FLOOD_RISK_CONFIG, scoreColor, snakeToTitle, formatFeet, formatSqft,
} from '../config';
import { CollapsibleSection, Facts, LotNumber, SectionLabel, SplitFlags, StatRow, StatusChip } from './shared';
import { headline } from '../sites';

/** The answer first, then the figures behind it. `basis` is what it was worked out from. */
function Answer({ results, scenario, basis, onChangeRules }) {
  const { score, max_theoretical_lots: mostByArea } = results;
  const areas = scenario?.lots.map((lot) => lot.area_sqft);
  const verdict = VERDICT_CONFIG[score.recommendation] ?? VERDICT_CONFIG.UNLIKELY;
  return (
    <Box sx={{ mb: 2 }}>
      <Typography sx={{ fontSize: 14, fontWeight: 650, color: verdict.color }}>{verdict.label}</Typography>
      <Typography variant="h1" component="h2" sx={{ fontSize: 36 }}>{headline(results)}</Typography>
      {basis && (
        <Typography variant="caption" color="text.secondary" component="p" sx={{ mt: 0.75 }}>
          {basis}{' '}
          <Link component="button" variant="caption" onClick={onChangeRules} sx={{ fontWeight: 600, verticalAlign: 'baseline' }}>
            Change these
          </Link>
        </Typography>
      )}
      <Facts
        sx={{ mt: 1.5, px: 2, py: 1.25, borderRadius: 1, bgcolor: 'background.default' }}
        items={[
          { label: 'Score', value: `${score.overall} of 100` },
          ...(scenario ? [
            { label: 'Smallest lot', value: formatSqft(Math.min(...areas)) },
            { label: 'Largest lot', value: formatSqft(Math.max(...areas)) },
          ] : [
            { label: 'Most lots by area alone', value: mostByArea ?? '-' },
          ]),
        ]}
      />
    </Box>
  );
}

function SubScores({ subScores }) {
  return (
    <Box>
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
        {Object.entries(SUBSCORE_LABELS).map(([key, label]) => {
          const sub = subScores[key];
          return (
            <Box key={key}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.25 }}>
                <Typography variant="caption" fontWeight={600}>
                  {label}
                  <Typography component="span" variant="caption" color="text.secondary" sx={{ ml: 0.75 }}>
                    {Math.round(sub.weight * 100)}% of score
                  </Typography>
                </Typography>
                <Typography variant="caption" fontWeight={700}>{sub.score}</Typography>
              </Box>
              <LinearProgress
                variant="determinate"
                value={sub.score}
                sx={{
                  height: 4,
                  borderRadius: 1,
                  bgcolor: 'divider',
                  '& .MuiLinearProgress-bar': { bgcolor: scoreColor(sub.score), borderRadius: 1 },
                }}
              />
              <Typography variant="caption" color="text.secondary" component="p" sx={{ mt: 0.5 }}>
                {sub.explanation}
              </Typography>
            </Box>
          );
        })}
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
        >
          {flag.message}
        </Alert>
      ))}
    </Box>
  );
}

function ScenarioPicker({ scenarios, selected, onSelect }) {
  return (
    <Box role="radiogroup" aria-label="Layouts that fit" sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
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
              alignItems: 'center',
              px: 1.25,
              py: 1,
              borderRadius: 1,
              border: '1px solid',
              borderColor: isSelected ? 'primary.main' : 'divider',
              bgcolor: isSelected ? 'background.default' : 'transparent',
              '&:hover': { borderColor: 'primary.main' },
            }}
          >
            <Typography variant="body2">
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
  return (
    <Table size="small" sx={{ mt: 1 }}>
      <TableHead>
        <TableRow>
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
              <LotNumber index={i} />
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
  const isOnParcel = onMap.some((risk) => parcelPct(risk) > 0);
  return (
    <Box sx={{ mt: 2 }}>
      <SectionLabel>FEMA flood zones</SectionLabel>
      {!isOnParcel && (
        <Typography variant="caption" color="text.secondary" component="p">
          {onMap.length === 0 ? 'None on or near this parcel.' : 'None on this parcel. These are nearby, on the map:'}
        </Typography>
      )}
      {onMap.map((risk) => {
        const cfg = FLOOD_RISK_CONFIG[risk];
        const pct = parcelPct(risk);
        return (
          <Box key={risk} sx={{ display: 'flex', alignItems: 'center', gap: 0.75, py: 0.25 }}>
            <Box sx={{ width: 12, height: 12, borderRadius: '3px', bgcolor: cfg.fill, border: `1px solid ${cfg.stroke}` }} />
            <Typography variant="caption" sx={{ flexGrow: 1 }}>{cfg.label}</Typography>
            {isOnParcel && (
              <Typography variant="caption" fontWeight={600}>
                {pct >= 1 ? `${Math.round(pct)}% of parcel` : pct > 0 ? 'Under 1% of parcel' : 'Nearby only'}
              </Typography>
            )}
          </Box>
        );
      })}
    </Box>
  );
}

function NotChecked({ risks }) {
  return (
    <Box sx={{ mt: 2 }}>
      <SectionLabel>Not checked</SectionLabel>
      <Typography variant="caption" color="text.secondary" component="p" sx={{ mb: 0.75 }}>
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
  return (
    <Box sx={{ mt: 1.5 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, mb: 1 }}>
        <SectionLabel sx={{ mb: 0 }}>Your split lines</SectionLabel>
        <StatusChip
          label={manualSplit.all_sections_viable ? 'All fit' : 'Problems found'}
          color={manualSplit.all_sections_viable ? 'green' : 'red'}
        />
      </Box>
      <SplitFlags flags={manualSplit.flags} />
      {manualSplit.sections.map((s, i) => {
        const viable = s.meets_min_lot_size && s.meets_min_frontage && s.has_buildable_envelope;
        const hasCoverage = s.existing_coverage_sqft > 0;
        return (
          <Box key={i}>
            <StatRow
              label={`Piece ${i + 1}`}
              value={formatSqft(s.area_sqft)}
            >
              <StatusChip label={viable ? 'Fits' : 'Problems'} color={viable ? 'green' : 'red'} />
            </StatRow>
            {hasCoverage && (
              <StatRow
                label="Covered by buildings"
                value={`${(s.existing_coverage_pct * 100).toFixed(1)}%`}
              />
            )}
          </Box>
        );
      })}
    </Box>
  );
}

export default function ResultsPanel({
  results, selectedScenario, onSelectScenario, lotsHiddenBySplitLines, basis, onChangeRules,
}) {
  const {
    score, max_theoretical_lots, scenarios, disqualifying_flags, flood_zones, not_checked,
    data_gap, manual_split,
  } = results;
  const scenario = scenarios[selectedScenario];

  return (
    <Box sx={{ px: 2.5, py: 2 }}>
      <Answer results={results} scenario={scenario} basis={basis} onChangeRules={onChangeRules} />

      {not_checked.includes('EXISTING_BUILDINGS') && (
        <Alert severity="warning" sx={{ mb: 1.5 }}>
          We could not confirm whether this parcel has buildings on it, so these results assume it
          is vacant. Switch the base map to Satellite and check first.
        </Alert>
      )}

      {scenario && !not_checked.includes('EXISTING_BUILDINGS') && (
        <Alert severity="warning" sx={{ mb: 1.5 }}>
          Building data can miss newer buildings. Switch the base map to Satellite and check that
          nothing else stands on these lots.
        </Alert>
      )}

      {disqualifying_flags.length > 0 && (
        <Box sx={{ mb: 1.5 }}>
          <SectionLabel>Why</SectionLabel>
          <FlagList flags={disqualifying_flags} />
        </Box>
      )}

      {scenario ? (
        <Box sx={{ mb: 1.5 }}>
          <SectionLabel>Layouts that fit</SectionLabel>
          <ScenarioPicker scenarios={scenarios} selected={selectedScenario} onSelect={onSelectScenario} />
          <LotsTable lots={scenario.lots} />
          <Typography variant="caption" color="text.secondary" component="p" sx={{ mt: 0.75 }}>
            {lotsHiddenBySplitLines
              ? 'Clear your own split lines to see these lots on the map.'
              : 'Dashed lines on the map show where each lot can be built on.'}
          </Typography>
          {scenario.risk_flags.length > 0 && (
            <Box sx={{ mt: 1 }}><FlagList flags={scenario.risk_flags} /></Box>
          )}
        </Box>
      ) : disqualifying_flags.length === 0 && (
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
          No split layout fits this parcel under these zoning rules.
        </Typography>
      )}

      {scenario && (
        <StatRow label="Most lots by area alone" value={max_theoretical_lots ?? '-'}>
          {data_gap && <StatusChip label="Data gap" color="yellow" />}
        </StatRow>
      )}

      {!not_checked.includes('FLOOD_ZONES') && <FloodZones zones={flood_zones} />}
      <NotChecked risks={not_checked} />

      {manual_split && (
        <>
          <Divider sx={{ my: 2 }} />
          <ManualSplitResults manualSplit={manual_split} />
        </>
      )}

      {/* Without a layout, every part of the score only repeats that nothing fits. */}
      {scenario && (
        <Box sx={{ mx: -2.5, mt: 2, borderTop: '1px solid', borderColor: 'divider' }}>
          <CollapsibleSection title="How the score is made up" defaultOpen={false}>
            <SubScores subScores={score.sub_scores} />
          </CollapsibleSection>
        </Box>
      )}
    </Box>
  );
}
