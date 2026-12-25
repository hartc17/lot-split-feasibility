import { useState } from 'react';
import {
  Alert, Box, Button, Checkbox, IconButton, InputAdornment, Link, ListItemText, Menu, MenuItem, Tab, Table, TableBody,
  TableCell, TableContainer, TableHead, TableRow, TableSortLabel, Tabs, TextField, Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DownloadIcon from '@mui/icons-material/FileDownloadOutlined';
import MoreVertIcon from '@mui/icons-material/MoreVert';
import SearchIcon from '@mui/icons-material/Search';
import { StatusChip } from './shared';
import {
  NEXT_STEP_LABELS, SITE_STATUS_CONFIG, UNCHECKED_LABELS, VERDICT_CONFIG, formatDate, formatParcelSize,
} from '../config';
import { downloadCsv } from '../csv';
import { ALL, matchesSearch, mostLots, nextStep, siteCenter, siteStatus, sortSites } from '../sites';

const WIDE = { display: { xs: 'none', md: 'table-cell' } };
const NOT_ON_PHONES = { display: { xs: 'none', sm: 'table-cell' } };

const COLUMNS = [
  { key: 'label',     label: 'Site' },
  { key: 'status',    label: 'Status', sx: NOT_ON_PHONES },
  { key: 'score',     label: 'Result', firstDirection: 'desc' },
  { key: 'lots',      label: 'Most lots', align: 'right', firstDirection: 'desc', sx: NOT_ON_PHONES },
  { key: 'areaSqft',  label: 'Size', align: 'right', firstDirection: 'desc', sx: WIDE },
  { key: 'district',  label: 'Zoning', sx: WIDE },
  { key: 'updatedAt', label: 'Updated', align: 'right', firstDirection: 'desc', sx: WIDE },
];

// Every result has gaps. These two are the ones that are usually checked.
const USUALLY_CHECKED = ['EXISTING_BUILDINGS', 'FLOOD_ZONES'];
const missingChecks = (results) => USUALLY_CHECKED
  .filter((risk) => results.not_checked.includes(risk))
  .map((risk) => UNCHECKED_LABELS[risk]);

function csvRows(sites) {
  const header = [
    'Site', 'Status', 'Score', 'Result', 'Most lots', 'Area (sq ft)', 'Zoning district', 'Not checked',
    'Notes', 'Longitude', 'Latitude', 'Updated', 'Report link',
  ];
  return [header, ...sites.map((s) => [
    s.label,
    SITE_STATUS_CONFIG[siteStatus(s)].label,
    s.results?.score.overall,
    s.results ? VERDICT_CONFIG[s.results.score.recommendation].label : NEXT_STEP_LABELS[nextStep(s)],
    mostLots(s),
    Math.round(s.areaSqft),
    s.zoningForm.district_code,
    s.results?.not_checked.map((risk) => UNCHECKED_LABELS[risk]).join('; '),
    s.notes,
    ...siteCenter(s).map((degrees) => Number(degrees.toFixed(6))),
    new Date(s.updatedAt).toISOString(),
    s.reportId && `${window.location.origin}/r/${s.reportId}`,
  ])];
}

function Result({ site }) {
  if (!site.results) {
    return <Typography variant="body2" color="text.secondary">{NEXT_STEP_LABELS[nextStep(site)]}</Typography>;
  }
  const { score } = site.results;
  const verdict = VERDICT_CONFIG[score.recommendation];
  const missing = missingChecks(site.results);
  return (
    <>
      <Typography variant="body2" fontWeight={600} sx={{ color: verdict.color }}>
        {score.overall} · {verdict.label}
      </Typography>
      {missing.length > 0 && (
        <Typography variant="caption" color="text.secondary" component="p">
          Not checked: {missing.join(', ').toLowerCase()}
        </Typography>
      )}
    </>
  );
}

function SiteRow({ site, isSelected, onSelect, onOpen, onOpenMenu }) {
  const status = SITE_STATUS_CONFIG[siteStatus(site)];
  const lots = mostLots(site);
  const stop = (e) => e.stopPropagation();
  return (
    <TableRow hover selected={isSelected} onClick={onOpen} sx={{ cursor: 'pointer' }}>
      <TableCell padding="checkbox" onClick={stop}>
        <Checkbox size="small" checked={isSelected} onChange={onSelect} inputProps={{ 'aria-label': `Select ${site.label}` }} />
      </TableCell>
      <TableCell sx={{ maxWidth: { xs: 150, sm: 260 } }}>
        <Link
          component="button"
          variant="body2"
          underline="hover"
          onClick={(e) => { stop(e); onOpen(); }}
          sx={{ fontWeight: 600, textAlign: 'left', overflowWrap: 'anywhere' }}
        >
          {site.label}
        </Link>
        {site.notes && (
          <Typography variant="caption" color="text.secondary" component="p" noWrap title={site.notes}>
            {site.notes}
          </Typography>
        )}
      </TableCell>
      <TableCell sx={NOT_ON_PHONES}><StatusChip label={status.label} color={status.chipColor} /></TableCell>
      <TableCell><Result site={site} /></TableCell>
      <TableCell align="right" sx={NOT_ON_PHONES}>{lots === 0 ? 'None fit' : lots ?? '-'}</TableCell>
      <TableCell align="right" sx={WIDE}>{formatParcelSize(site.areaSqft)}</TableCell>
      <TableCell sx={WIDE}>{site.zoningForm.district_code.trim() || '-'}</TableCell>
      <TableCell align="right" sx={{ ...WIDE, whiteSpace: 'nowrap' }}>{formatDate(site.updatedAt)}</TableCell>
      <TableCell padding="checkbox" onClick={stop}>
        <IconButton size="small" aria-label={`Actions for ${site.label}`} onClick={(e) => onOpenMenu(e.currentTarget)}>
          <MoreVertIcon sx={{ fontSize: 18 }} />
        </IconButton>
      </TableCell>
    </TableRow>
  );
}

/**
 * Every site saved in this browser, as a table.
 * `view` is the filter, search and sorting. The caller keeps it while a site is open.
 */
export default function SitesPage({ sites, view, onViewChange, error, onCloseError, onOpen, onAdd, onEditDetails, onRemove }) {
  const { status, query, column: sortColumn, direction } = view;
  const [selectedIds, setSelectedIds] = useState([]);
  const [menu, setMenu]         = useState(null); // {anchor, site}

  const found   = sites.filter((s) => matchesSearch(s, query.trim()));
  const visible = sortSites(
    found.filter((s) => status === ALL || siteStatus(s) === status), sortColumn, direction,
  );
  // Only what is on screen, so a hidden site is never removed by surprise.
  const selected = visible.filter((s) => selectedIds.includes(s.id));

  const handleSort = ({ key, firstDirection = 'asc' }) => onViewChange({
    ...view,
    column: key,
    direction: sortColumn !== key ? firstDirection : direction === 'asc' ? 'desc' : 'asc',
  });

  const toggle = (id) => setSelectedIds((prev) => (
    prev.includes(id) ? prev.filter((other) => other !== id) : [...prev, id]
  ));

  const handleExport = () => {
    const day = new Date().toLocaleDateString('sv'); // Sweden writes dates as 2026-12-24.
    downloadCsv(`sites-${day}.csv`, csvRows(selected.length > 0 ? selected : visible));
  };

  const fromMenu = (action) => () => { setMenu(null); action(menu.site); };

  return (
    <Box component="main" sx={{ flex: 1, minHeight: 0, overflowY: 'auto' }}>
      <Box sx={{ maxWidth: 1200, mx: 'auto', px: { xs: 2, md: 4 }, py: { xs: 2.5, md: 4 } }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 2 }}>
          <Typography variant="h1">Sites</Typography>
          <Button variant="contained" startIcon={<AddIcon />} onClick={onAdd} sx={{ flexShrink: 0 }}>Add a site</Button>
        </Box>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, mb: 2 }}>
          Saved in this browser only. Clearing its site data removes them.
        </Typography>

        {error && <Alert severity="error" onClose={onCloseError} sx={{ mb: 2 }}>{error}</Alert>}

        {sites.length === 0 ? (
          <Box sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 1, bgcolor: 'background.paper', textAlign: 'center', px: 3, py: 8 }}>
            <Typography variant="h2">No sites yet</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
              Every parcel you add is listed here, with its progress and result.
            </Typography>
          </Box>
        ) : (
          <Box sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 1, bgcolor: 'background.paper' }}>
            <Tabs
              value={status}
              onChange={(_, value) => onViewChange({ ...view, status: value })}
              variant="scrollable"
              scrollButtons={false}
              aria-label="Filter by status"
              sx={{ minHeight: 44, borderBottom: '1px solid', borderColor: 'divider' }}
            >
              <Tab value={ALL} label={`All (${found.length})`} />
              {Object.entries(SITE_STATUS_CONFIG).map(([key, { label }]) => (
                <Tab key={key} value={key} label={`${label} (${found.filter((s) => siteStatus(s) === key).length})`} />
              ))}
            </Tabs>

            <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1, px: 1.5, py: 1.25 }}>
              <TextField
                value={query}
                onChange={(e) => onViewChange({ ...view, query: e.target.value })}
                placeholder="Search name, notes or zoning"
                inputProps={{ 'aria-label': 'Search sites' }}
                InputProps={{
                  startAdornment: <InputAdornment position="start"><SearchIcon sx={{ fontSize: 18 }} /></InputAdornment>,
                }}
                sx={{ flex: { xs: '1 1 100%', sm: '0 1 280px' } }}
              />
              <Box sx={{ flexGrow: 1 }} />
              {selected.length > 0 && (
                <Button color="error" onClick={() => onRemove(selected)}>Remove {selected.length}</Button>
              )}
              <Button startIcon={<DownloadIcon />} disabled={visible.length === 0} onClick={handleExport}>
                {selected.length > 0 ? `Export ${selected.length} as CSV` : 'Export CSV'}
              </Button>
            </Box>

            <TableContainer>
              <Table sx={{ '& .MuiTableCell-root': { fontSize: 13, px: 1.5, py: 1 }, '& .MuiTableCell-paddingCheckbox': { px: 0.5 }, '& tbody tr:last-child td': { borderBottom: 0 } }}>
                <TableHead>
                  <TableRow>
                    <TableCell padding="checkbox">
                      <Checkbox
                        size="small"
                        checked={visible.length > 0 && selected.length === visible.length}
                        indeterminate={selected.length > 0 && selected.length < visible.length}
                        onChange={() => setSelectedIds(selected.length === visible.length ? [] : visible.map((s) => s.id))}
                        inputProps={{ 'aria-label': 'Select all sites shown' }}
                      />
                    </TableCell>
                    {COLUMNS.map((column) => (
                      <TableCell
                        key={column.key}
                        align={column.align}
                        sortDirection={sortColumn === column.key ? direction : false}
                        sx={{ ...column.sx, whiteSpace: 'nowrap' }}
                      >
                        <TableSortLabel
                          active={sortColumn === column.key}
                          direction={sortColumn === column.key ? direction : column.firstDirection ?? 'asc'}
                          onClick={() => handleSort(column)}
                        >
                          {column.label}
                        </TableSortLabel>
                      </TableCell>
                    ))}
                    <TableCell padding="checkbox" />
                  </TableRow>
                </TableHead>
                <TableBody>
                  {visible.map((site) => (
                    <SiteRow
                      key={site.id}
                      site={site}
                      isSelected={selected.includes(site)}
                      onSelect={() => toggle(site.id)}
                      onOpen={() => onOpen(site)}
                      onOpenMenu={(anchor) => setMenu({ anchor, site })}
                    />
                  ))}
                  {visible.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={COLUMNS.length + 2} align="center" sx={{ color: 'text.secondary' }}>
                        No sites match.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          </Box>
        )}
      </Box>

      <Menu anchorEl={menu?.anchor} open={menu !== null} onClose={() => setMenu(null)} MenuListProps={{ dense: true }}>
        <MenuItem onClick={fromMenu(onEditDetails)}><ListItemText>Name and notes</ListItemText></MenuItem>
        {menu?.site.reportId && (
          <MenuItem component="a" href={`/r/${menu.site.reportId}`} target="_blank" onClick={() => setMenu(null)}>
            <ListItemText>Open shared report</ListItemText>
          </MenuItem>
        )}
        <MenuItem onClick={fromMenu((site) => onRemove([site]))}><ListItemText>Remove</ListItemText></MenuItem>
      </Menu>
    </Box>
  );
}
