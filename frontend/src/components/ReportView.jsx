import { useEffect, useState } from 'react';
import { Alert, Box, Button, CircularProgress, Typography } from '@mui/material';
import Layout from './Layout';
import MapView from './MapView';
import ResultsPanel from './ResultsPanel';
import { Section, SectionLabel, StatRow } from './shared';
import { fetchReport, parseGeojson } from '../api';
import { BASE_MAPS } from '../config';
import { FIELDS, GROUPS } from '../zoningFields';

const NONE = [];

function formatRule(field, value) {
  if (field.type === 'checkbox') return value ? 'Yes' : 'No';
  if (value === '') return '-';
  return field.unit ? `${value.toLocaleString()} ${field.unit}` : String(value);
}

function RulesUsed({ zoning }) {
  return GROUPS.map((group) => (
    <Box key={group} sx={{ '& + &': { mt: 1.5 } }}>
      <SectionLabel sx={{ mb: 0.25, color: 'text.secondary' }}>{group}</SectionLabel>
      {FIELDS.filter((f) => f.group === group && (!f.show || f.show(zoning))).map((f) => (
        <StatRow key={f.key} label={f.label.replace(' (optional)', '')} value={formatRule(f, zoning[f.key])} />
      ))}
    </Box>
  ));
}

/** A saved report, read-only. */
export default function ReportView({ reportId }) {
  const [report, setReport]     = useState(null);
  const [error, setError]       = useState(null);
  const [selected, setSelected] = useState(0);
  const [baseMapId, setBaseMapId] = useState(BASE_MAPS[0].id);

  useEffect(() => {
    let isCurrent = true;
    (async () => {
      try {
        const saved = await fetchReport(reportId);
        const { polygon, edges } = await parseGeojson(saved.request.geometry);
        if (!isCurrent) return;
        document.title = `${saved.label} - Lot Split Feasibility`;
        setReport({
          ...saved,
          parcels: [{ id: saved.id, polygon4326: polygon, edges }],
          splitLines: (saved.request.split_lines ?? []).map((geometry4326, id) => ({ id, geometry4326 })),
        });
      } catch (err) {
        if (isCurrent) setError(err.message);
      }
    })();
    return () => { isCurrent = false; };
  }, [reportId]);

  const { request, result, parcels = NONE, splitLines = NONE } = report ?? {};
  const lots = result?.scenarios[selected]?.lots;

  const map = (
    <MapView
      parcels={parcels}
      activeParcelId={parcels[0]?.id ?? null}
      activeParcel={parcels[0] ?? null}
      selectedEdgeIndices={request?.frontage_edge_indices ?? NONE}
      splitLines={splitLines}
      splitSections={result?.manual_split ?? null}
      proposedLots={splitLines.length ? NONE : (lots ?? NONE)}
      floodZones={result?.flood_zones ?? NONE}
      footprints={request?.existing_footprints ?? NONE}
      footprintsConflict={result?.manual_split?.flags.includes('SPLIT_LINE_CROSSES_STRUCTURE') ?? false}
      baseMapId={baseMapId}
      onBaseMapChange={setBaseMapId}
    />
  );

  return (
    <Layout map={map}>
      <Box sx={{ flex: 1, minHeight: 0, overflowY: 'auto' }}>
        {error && <Alert severity="error" sx={{ m: 2.5 }}>{error}</Alert>}
        {!report && !error && (
          <Box sx={{ display: 'grid', placeItems: 'center', py: 6 }}><CircularProgress size={28} /></Box>
        )}
        {report && (
          <>
            <Section title={report.label}>
              <Typography variant="caption" color="text.secondary" component="p">
                Saved {new Date(report.created_at).toLocaleDateString(undefined, { dateStyle: 'long' })}.
                {' '}This is the answer from that day, and it does not update. A first look, not legal
                advice or a survey.
              </Typography>
            </Section>
            <ResultsPanel
              results={result}
              selectedScenario={selected}
              onSelectScenario={setSelected}
              lotsHiddenBySplitLines={splitLines.length > 0}
              baseMapId={baseMapId}
              onBaseMapChange={setBaseMapId}
            />
            <Section title="Zoning rules used"><RulesUsed zoning={request.zoning} /></Section>
          </>
        )}
      </Box>
      <Box sx={{ flexShrink: 0, px: 2.5, py: 1.5, borderTop: '1px solid', borderColor: 'divider' }}>
        <Button fullWidth size="large" variant="contained" href="/">Check another parcel</Button>
      </Box>
    </Layout>
  );
}
