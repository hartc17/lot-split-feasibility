import {
  Alert, Box, Button, ButtonBase, LinearProgress, Link, Table, TableBody, TableCell, TableHead, TableRow, Typography,
} from '@mui/material';
import CheckCircleIcon from '@mui/icons-material/CheckCircleOutlined';
import UncheckedIcon from '@mui/icons-material/RadioButtonUnchecked';
import WarningIcon from '@mui/icons-material/WarningAmberOutlined';
import {
  VERDICT_CONFIG, SUBSCORE_LABELS, REVIEW_TIER_CONFIG, LAYOUT_LABELS, MAP_LAYER_STYLES,
  UNCHECKED_ADVICE, UNCHECKED_LABELS, FLOOD_RISK_CONFIG, scoreColor, snakeToTitle, formatFeet, formatSqft,
} from '../config';
import { CollapsibleSection, LotNumber, SplitFlags, StatusChip } from './shared';
import { floodFinding, headlineProblems, isAllowedPiece, layoutFindings, margin } from '../findings';
import { headline, mostLots } from '../sites';
import { homesPerAcre } from '../zoningFields';
import { addedOverlays, changedRules, formatDay, zoningWarnings } from '../zoning';

const layoutName = ({ num_resulting_lots: lots, lot_layout_type: type }) => (
  `${lots} lots ${(LAYOUT_LABELS[type] ?? snakeToTitle(type)).toLowerCase()}`
);

/** The rules behind `max_theoretical_lots`. */
const areaRules = (rules) => (rules.max_density_units_per_acre ? 'area and homes per acre' : 'area');

const WARNING_COLOR = '#9a6700';

function Part({ title, action, children }) {
  return (
    <Box component="section" sx={{ px: 2.5, py: 2, borderTop: '1px solid', borderColor: 'divider' }}>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1, mb: 1 }}>
        <Typography variant="h2" component="h3">{title}</Typography>
        {action}
      </Box>
      {children}
    </Box>
  );
}

/** The answer, and in plain words what it rests on or why nothing fits. */
function Answer({ results, rules, problems, onChangeRules }) {
  const { score, scenarios, disqualifying_flags: reasons, not_checked: notChecked, max_theoretical_lots: byArea, zoning } = results;
  const uncheckedCount = notChecked.length + (zoning?.rules ? 1 : 0);
  const verdict = VERDICT_CONFIG[score.recommendation] ?? VERDICT_CONFIG.UNLIKELY;
  const fits = scenarios.length > 0;
  return (
    <Box sx={{ px: 2.5, pt: 2, pb: 2.25 }}>
      <Typography sx={{ fontSize: 14, fontWeight: 650, color: verdict.color }}>
        {verdict.label}, {score.overall} of 100
      </Typography>
      <Typography variant="h1" component="h2" sx={{ fontSize: 36, mb: 1 }}>{headline(results)}</Typography>
      {reasons.map((flag) => <Typography key={flag.message} variant="body2" sx={{ mb: 1 }}>{flag.message}</Typography>)}
      {problems.map((problem) => (
        <Box key={problem} sx={{ display: 'flex', gap: 1, mb: 1 }}>
          <WarningIcon sx={{ fontSize: 20, color: WARNING_COLOR }} />
          <Typography variant="body2" sx={{ fontWeight: 600 }}>{problem}</Typography>
        </Box>
      ))}
      {fits && (
        <Typography variant="body2">
          {uncheckedCount} things are not checked yet, and any of them could change this answer.
        </Typography>
      )}
      {!fits && reasons.length === 0 && <Typography variant="body2" sx={{ mb: 1 }}>No split layout meets these zoning rules.</Typography>}
      {!fits && (
        <Typography variant="body2" color="text.secondary">
          Checked for lots of at least {formatSqft(rules.min_lot_area_sqft)}{rules.min_lot_depth_ft ? ',' : ' and'} {formatFeet(rules.min_lot_width_ft)} wide
          {rules.min_lot_depth_ft && ` and ${formatFeet(rules.min_lot_depth_ft)} deep`}
          {rules.max_density_units_per_acre && `, with at most ${homesPerAcre(rules.max_density_units_per_acre)}`}.
          {byArea >= 2 && ` By ${areaRules(rules)} alone, ${byArea} would fit.`}
        </Typography>
      )}
      {onChangeRules && !fits && (
        <Button variant="outlined" onClick={onChangeRules} sx={{ mt: 1.5 }}>Change the rules</Button>
      )}
      {notChecked.includes('EXISTING_BUILDINGS') && (
        <Alert severity="warning" sx={{ mt: 1.5 }}>
          We could not confirm whether this parcel has buildings on it, so this assumes it is vacant.
        </Alert>
      )}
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

function Measure({ value, note, isShort }) {
  return (
    <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
      {value}
      {note && <Typography component="div" sx={{ fontSize: 12, lineHeight: 1.3, color: isShort ? 'error.main' : 'text.secondary' }}>{note}</Typography>}
    </TableCell>
  );
}

const pieceColor = (piece) => {
  return MAP_LAYER_STYLES.splitSection[isAllowedPiece(piece) ? 'viable' : 'notViable'].fill.color;
};

/**
 * Lots next to the minimums they have to meet.
 * `isOwn` marks pieces of the user's own split, which can break the rules.
 */
function LotsTable({ lots, rules, buildingsUnknown, isOwn = false }) {
  const minDepth = rules.min_lot_depth_ft;
  return (
    <Table size="small" sx={{ '& tbody tr:last-child td': { borderBottom: 0 } }}>
      <TableHead>
        <TableRow>
          <TableCell>Lot</TableCell>
          <TableCell align="right">Area</TableCell>
          <TableCell align="right">On road</TableCell>
          <TableCell align="right">Depth</TableCell>
          <TableCell align="right">Built on</TableCell>
        </TableRow>
      </TableHead>
      <TableBody>
        <TableRow sx={{ '& td': { color: 'text.secondary' } }}>
          <TableCell>Minimum</TableCell>
          <Measure value={formatSqft(rules.min_lot_area_sqft)} />
          <Measure value={formatFeet(rules.min_lot_width_ft)} />
          {minDepth ? <Measure value={formatFeet(minDepth)} /> : <TableCell />}
          <TableCell />
        </TableRow>
        {lots.map((lot, i) => {
          const isAreaShort = lot.area_sqft < rules.min_lot_area_sqft;
          const isRoadShort = lot.frontage_ft < rules.min_lot_width_ft;
          const depth = isOwn ? lot.buildable_depth_ft : lot.depth_ft;
          const built = Math.round(lot.existing_coverage_pct * 100);
          return (
            <TableRow key={i}>
              <TableCell><LotNumber index={i} color={isOwn ? pieceColor(lot) : undefined} /></TableCell>
              <Measure value={formatSqft(lot.area_sqft)} note={margin(lot.area_sqft, rules.min_lot_area_sqft)} isShort={isAreaShort} />
              {/* A flag lot reaches the road through a narrow strip, so being short there is allowed. */}
              <Measure
                value={formatFeet(lot.frontage_ft)}
                note={isRoadShort && !isOwn ? 'flag lot' : margin(lot.frontage_ft, rules.min_lot_width_ft)}
                isShort={isRoadShort && isOwn}
              />
              <Measure value={formatFeet(depth)} note={minDepth && margin(depth, minDepth)} isShort={depth < minDepth} />
              <Measure value={buildingsUnknown ? 'Unknown' : lot.existing_coverage_pct === 0 ? 'Vacant' : `${Math.max(1, built)}%`} />
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}

const LINE_ICONS = {
  clear:     { Icon: CheckCircleIcon, color: 'success.main', label: 'Clear' },
  problem:   { Icon: WarningIcon, color: WARNING_COLOR, label: 'Look at this' },
  unchecked: { Icon: UncheckedIcon, color: 'text.secondary' },
};

function Line({ status, title, children }) {
  const { Icon, color, label } = LINE_ICONS[status];
  return (
    <Box component="li" sx={{ display: 'grid', gridTemplateColumns: '20px 1fr', columnGap: 1.25, py: 0.75 }}>
      <Icon titleAccess={label} sx={{ fontSize: 20, color }} />
      <Box>
        <Typography variant="body2" sx={{ fontWeight: 600, lineHeight: 1.4 }}>{title}</Typography>
        <Typography variant="caption" color="text.secondary" component="div">{children}</Typography>
      </Box>
    </Box>
  );
}

/** Where the rules came from, and what the user changed. Nothing when they are all the user's own. */
function RulesLine({ rules, zoning }) {
  const changed = changedRules(rules, zoning);
  const { section, url, checked_on: checkedOn } = zoning.rules;
  return (
    <Line status={changed.length > 0 ? 'problem' : 'clear'} title={`Rules for ${zoning.districts[0].label}`}>
      From <Link href={url} target="_blank" rel="noopener" color="inherit">{section}</Link>, checked {formatDay(checkedOn)}.
      {changed.length > 0 && ` These differ from it: ${changed.join(', ').toLowerCase()}.`}
    </Line>
  );
}

const LIST_SX = { listStyle: 'none', m: 0, p: 0, my: -0.75 };

function FloodLine({ flood: { onParcel, nearby, effects } }) {
  const share = (part) => (part >= 0.01 ? `${Math.round(part * 100)}%` : 'under 1%');
  return (
    <Line status={onParcel.length > 0 ? 'problem' : 'clear'} title="FEMA flood zones">
      {onParcel.length === 0 && (nearby.length === 0 ? 'None on or near this parcel.' : 'None on this parcel. Nearby, on the map:')}
      {effects.map((message) => <div key={message}>{message}</div>)}
      {[...onParcel, ...nearby].map(({ risk, share: part }) => {
        const { label, fill, stroke } = FLOOD_RISK_CONFIG[risk];
        return (
          <Box key={risk} sx={{ display: 'flex', alignItems: 'center', gap: 0.75, mt: 0.25 }}>
            <Box sx={{ width: 12, height: 12, borderRadius: '3px', bgcolor: fill, border: `1px solid ${stroke}` }} />
            {label}{onParcel.length > 0 && (part > 0 ? `, ${share(part)} of the parcel` : ', nearby only')}
          </Box>
        );
      })}
    </Line>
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

/**
 * The answer, the lots, what was checked and what was not, in that order.
 * `rules` are the zoning rules the results were worked out from. `ownSplit` judges the lines the user drew.
 */
export default function ResultsPanel({ results, rules, ownSplit, selectedScenario, onSelectScenario, onChangeRules }) {
  const { score, max_theoretical_lots: byArea, scenarios, flood_zones, not_checked, zoning } = results;
  const scenario = scenarios[selectedScenario];
  const most = mostLots({ results });
  const buildingsUnknown = not_checked.includes('EXISTING_BUILDINGS');
  const findings = scenario ? layoutFindings(scenario, not_checked) : [];
  const flood = floodFinding(flood_zones, Object.keys(FLOOD_RISK_CONFIG), scenario?.risk_flags ?? []);
  const floodChecked = !not_checked.includes('FLOOD_ZONES');

  return (
    <>
      <Answer results={results} rules={rules} problems={scenario ? headlineProblems(findings, flood, zoningWarnings(zoning)) : zoningWarnings(zoning).map((w) => w.text)} onChangeRules={onChangeRules} />

      {ownSplit && (
        <Part
          title="Your split"
          action={<StatusChip label={ownSplit.all_sections_viable ? 'Every lot fits' : 'Problems found'} color={ownSplit.all_sections_viable ? 'green' : 'red'} />}
        >
          <SplitFlags flags={ownSplit.flags} />
          {ownSplit.sections.length > 1 && <LotsTable lots={ownSplit.sections} rules={rules} buildingsUnknown={buildingsUnknown} isOwn />}
        </Part>
      )}

      {scenario && (
        <Part
          title={scenarios.length > 1 ? 'Suggested splits' : `Suggested: ${(LAYOUT_LABELS[scenario.lot_layout_type] ?? snakeToTitle(scenario.lot_layout_type)).toLowerCase()}`}
          action={onChangeRules && <Button onClick={onChangeRules} sx={{ my: -0.5, mr: -1 }}>Change rules</Button>}
        >
          {scenarios.length > 1 && <ScenarioPicker scenarios={scenarios} selected={selectedScenario} onSelect={onSelectScenario} />}
          <Box sx={{ mt: 1 }}><LotsTable lots={scenario.lots} rules={rules} buildingsUnknown={buildingsUnknown} /></Box>
          <Typography variant="caption" color="text.secondary" component="p" sx={{ mt: 1 }}>
            {ownSplit
              ? 'The map shows your own split. Clear your split lines to see this one.'
              : 'On the map, dashed lines show where each lot can be built on.'}
            {byArea > most && ` By ${areaRules(rules)} alone, ${byArea} lots would fit, but the other rules or buildings limit it.`}
          </Typography>
        </Part>
      )}

      {(scenario || floodChecked) && (
        <Part title={ownSplit && scenario ? 'Checked for the suggested split' : 'Checked'}>
          <Box component="ul" sx={LIST_SX}>
            {zoning?.rules && zoning.rules_apply && <RulesLine rules={rules} zoning={zoning} />}
            {addedOverlays(zoning).map((o) => <Line key={o.name} status="problem" title={o.name}>{o.effect}</Line>)}
            {findings.map(({ title, detail, isClear }) => (
              <Line key={detail} status={isClear ? 'clear' : 'problem'} title={title}>{detail}</Line>
            ))}
            {floodChecked && <FloodLine flood={flood} />}
          </Box>
        </Part>
      )}

      <Part title="Not checked">
        <Box component="ul" sx={LIST_SX}>
          {zoning?.rules && (
            <Line status="unchecked" title="Other rules in the zoning code">
              {zoning.rules.not_tested.map((rule) => <div key={rule}>{rule}</div>)}
            </Line>
          )}
          {not_checked.map((risk) => (
            <Line key={risk} status="unchecked" title={UNCHECKED_LABELS[risk] ?? snakeToTitle(risk)}>{UNCHECKED_ADVICE[risk]}</Line>
          ))}
        </Box>
      </Part>

      {/* Without a layout, every part of the score only repeats that nothing fits. */}
      {scenario && (
        <Box sx={{ borderTop: '1px solid', borderColor: 'divider' }}>
          <CollapsibleSection title="How the score is made up" defaultOpen={false}>
            <Typography variant="caption" color="text.secondary" component="p" sx={{ mb: 1.5 }}>
              The score rates {scenarios.length > 1 && `the simplest layout, ${layoutName(scenarios[0])}, and `}only what was checked.
            </Typography>
            <SubScores subScores={score.sub_scores} />
          </CollapsibleSection>
        </Box>
      )}
    </>
  );
}
