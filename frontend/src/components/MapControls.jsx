import { useState, useRef, useCallback } from 'react';
import {
  Box, TextField, Typography, ToggleButtonGroup, ToggleButton,
  IconButton, FormControlLabel, Checkbox, List, ListItemButton,
  Popover, Tooltip, Divider,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import RemoveIcon from '@mui/icons-material/Remove';
import SearchIcon from '@mui/icons-material/Search';
import MapOutlinedIcon from '@mui/icons-material/MapOutlined';
import LayersOutlinedIcon from '@mui/icons-material/LayersOutlined';
import { fromLonLat } from 'ol/proj';
import { BASE_MAPS } from '../config';
import { showBaseMap } from '../baseMaps';
import { SectionLabel } from './shared';

function ToolButton({ icon, active, onClick, tooltip }) {
  return (
    <Tooltip title={tooltip} placement="right" arrow>
      <IconButton
        onClick={onClick}
        sx={{
          width: 36,
          height: 36,
          borderRadius: 1,
          bgcolor: active ? '#eff6ff' : '#fff',
          border: '1px solid',
          borderColor: active ? 'primary.main' : 'divider',
          color: active ? 'primary.main' : 'text.secondary',
          boxShadow: '0 1px 4px rgba(0,0,0,0.12)',
          '&:hover': {
            bgcolor: active ? '#dbeafe' : '#f8fafc',
            borderColor: active ? 'primary.main' : 'text.secondary',
          },
        }}
      >
        {icon}
      </IconButton>
    </Tooltip>
  );
}

function ZoomWidget({ mapRef }) {
  const zoom = (delta) => {
    const view = mapRef.current?.getView();
    if (!view) return;
    view.animate({ zoom: view.getZoom() + delta, duration: 200 });
  };
  return (
    <Box
      sx={{
        display: 'flex',
        flexDirection: 'column',
        border: '1px solid',
        borderColor: 'divider',
        borderRadius: 1,
        overflow: 'hidden',
        bgcolor: '#fff',
        boxShadow: '0 1px 4px rgba(0,0,0,0.12)',
      }}
    >
      <Tooltip title="Zoom in" placement="right" arrow>
        <IconButton
          size="small"
          onClick={() => zoom(1)}
          sx={{ width: 36, height: 36, borderRadius: 0, color: 'text.secondary', '&:hover': { bgcolor: '#f8fafc' } }}
        >
          <AddIcon sx={{ fontSize: 16 }} />
        </IconButton>
      </Tooltip>
      <Divider />
      <Tooltip title="Zoom out" placement="right" arrow>
        <IconButton
          size="small"
          onClick={() => zoom(-1)}
          sx={{ width: 36, height: 36, borderRadius: 0, color: 'text.secondary', '&:hover': { bgcolor: '#f8fafc' } }}
        >
          <RemoveIcon sx={{ fontSize: 16 }} />
        </IconButton>
      </Tooltip>
    </Box>
  );
}

function Geocoder({ onFlyTo, onClose }) {
  const [query, setQuery]     = useState('');
  const [results, setResults] = useState([]);
  const [status, setStatus]   = useState(null);
  const abortRef              = useRef(null);

  // Searches only on submit, because Nominatim's usage policy forbids autocomplete.
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!query.trim()) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setResults([]);
    setStatus('Searching…');
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=5&q=${encodeURIComponent(query)}`,
        { signal: controller.signal },
      );
      if (!res.ok) throw new Error(res.statusText);
      const data = await res.json();
      setResults(data);
      setStatus(data.length ? null : 'No places found.');
    } catch {
      if (!controller.signal.aborted) setStatus('Search is not available right now.');
    }
  };

  const handleSelect = (item) => {
    setQuery(item.display_name);
    setResults([]);
    onFlyTo(parseFloat(item.lon), parseFloat(item.lat));
    onClose?.();
  };

  return (
    <Box component="form" onSubmit={handleSubmit} sx={{ width: 260 }}>
      <TextField
        size="small"
        placeholder="Address or place, then Enter"
        inputProps={{ 'aria-label': 'Address or place' }}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        autoFocus
        InputProps={{ startAdornment: <SearchIcon sx={{ fontSize: 16, color: 'text.secondary', mr: 0.5 }} /> }}
        fullWidth
      />
      {status && (
        <Typography variant="caption" color="text.secondary" component="p" sx={{ mt: 0.75 }}>{status}</Typography>
      )}
      {results.length > 0 && (
        <Box sx={{ mt: 0.5, border: '1px solid', borderColor: 'divider', borderRadius: 1, overflow: 'hidden' }}>
          <List dense disablePadding>
            {results.map((r) => (
              <ListItemButton key={r.place_id} onClick={() => handleSelect(r)} sx={{ py: 0.5 }}>
                <Typography variant="caption" sx={{ lineHeight: 1.4 }}>
                  {r.display_name}
                </Typography>
              </ListItemButton>
            ))}
          </List>
        </Box>
      )}
    </Box>
  );
}

function BaseMapPicker({ value, onChange }) {
  return (
    <ToggleButtonGroup
      value={value}
      exclusive
      onChange={(_, v) => v && onChange(v)}
      size="small"
      orientation="vertical"
      sx={{ width: '100%' }}
    >
      {BASE_MAPS.map((bm) => (
        <ToggleButton
          key={bm.id}
          value={bm.id}
          sx={{
            fontSize: 12,
            px: 1.5,
            py: 0.5,
            textTransform: 'none',
            justifyContent: 'flex-start',
            '&.Mui-selected, &.Mui-selected:hover': { bgcolor: 'primary.main', color: 'primary.contrastText' },
          }}
        >
          {bm.label}
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  );
}

const LAYER_LABELS = {
  parcels:       'Parcels',
  edges:         'Parcel edges',
  splitLines:    'Your split lines',
  splitSections: 'Your split pieces',
  proposedLots:  'Suggested lots',
  footprints:    'Buildings',
  floodZones:    'Flood zones',
};

function LayerList({ layerVisible, onToggle }) {
  return (
    <Box>
      {Object.entries(LAYER_LABELS).map(([key, label]) => (
        <FormControlLabel
          key={key}
          control={
            <Checkbox
              size="small"
              checked={layerVisible[key] ?? true}
              onChange={(e) => onToggle(key, e.target.checked)}
              sx={{ p: 0.25 }}
            />
          }
          label={<Typography variant="caption">{label}</Typography>}
          sx={{ display: 'flex', alignItems: 'center', gap: 0.25, m: 0, py: 0.15 }}
        />
      ))}
    </Box>
  );
}

export default function MapControls({
  mapRef,
  baseTileLayerRef,
  parcelLayerRef,
  edgeLayerRef,
  splitLineLayerRef,
  splitSectionLayerRef,
  proposedLotLayerRef,
  floodZoneLayerRef,
  footprintLayerRef,
}) {
  const [baseMapId, setBaseMapId]       = useState(BASE_MAPS[0].id);
  const [layerVisible, setLayerVisible] = useState({
    parcels: true, edges: true, splitLines: true, splitSections: true, proposedLots: true, footprints: true,
    floodZones: true,
  });
  const [popover, setPopover] = useState({ panel: null, anchor: null });

  const handleFlyTo = useCallback((lon, lat) => {
    mapRef.current?.getView().animate({ center: fromLonLat([lon, lat]), zoom: 17, duration: 500 });
  }, [mapRef]);

  const handleBaseMapChange = useCallback((id) => {
    setBaseMapId(id);
    const bm = BASE_MAPS.find((b) => b.id === id);
    if (!bm || !baseTileLayerRef.current) return;
    showBaseMap(baseTileLayerRef.current, bm);
  }, [baseTileLayerRef]);

  const handleLayerToggle = useCallback((key, visible) => {
    setLayerVisible((prev) => ({ ...prev, [key]: visible }));
    const refs = {
      parcels:       parcelLayerRef,
      edges:         edgeLayerRef,
      splitLines:    splitLineLayerRef,
      splitSections: splitSectionLayerRef,
      proposedLots:  proposedLotLayerRef,
      footprints:    footprintLayerRef,
      floodZones:    floodZoneLayerRef,
    };
    refs[key]?.current?.setVisible(visible);
  }, [parcelLayerRef, edgeLayerRef, splitLineLayerRef, splitSectionLayerRef, proposedLotLayerRef, floodZoneLayerRef, footprintLayerRef]);

  const openPanel = (panel) => (e) =>
    setPopover((prev) =>
      prev.panel === panel
        ? { panel: null, anchor: null }
        : { panel, anchor: e.currentTarget }
    );

  const closePopover = useCallback(() => setPopover({ panel: null, anchor: null }), []);

  return (
    <Box
      sx={{
        position: 'absolute',
        top: 12,
        left: 12,
        zIndex: 100,
        display: 'flex',
        flexDirection: 'column',
        gap: 1,
      }}
    >
      <ToolButton
        icon={<SearchIcon sx={{ fontSize: 18 }} />}
        active={popover.panel === 'search'}
        onClick={openPanel('search')}
        tooltip="Find a place"
      />

      <ZoomWidget mapRef={mapRef} />

      <ToolButton
        icon={<MapOutlinedIcon sx={{ fontSize: 18 }} />}
        active={popover.panel === 'basemap'}
        onClick={openPanel('basemap')}
        tooltip="Base map"
      />

      <ToolButton
        icon={<LayersOutlinedIcon sx={{ fontSize: 18 }} />}
        active={popover.panel === 'layers'}
        onClick={openPanel('layers')}
        tooltip="Layers"
      />

      <Popover
        open={popover.panel !== null}
        anchorEl={popover.anchor}
        onClose={closePopover}
        anchorOrigin={{ vertical: 'top', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'left' }}
        sx={{ ml: 1 }}
        disableRestoreFocus
      >
        <Box sx={{ p: 1.5 }}>
          {popover.panel === 'search' && (
            <Geocoder onFlyTo={handleFlyTo} onClose={closePopover} />
          )}
          {popover.panel === 'basemap' && (
            <>
              <SectionLabel>Base map</SectionLabel>
              <BaseMapPicker value={baseMapId} onChange={handleBaseMapChange} />
            </>
          )}
          {popover.panel === 'layers' && (
            <>
              <SectionLabel>Layers</SectionLabel>
              <LayerList layerVisible={layerVisible} onToggle={handleLayerToggle} />
            </>
          )}
        </Box>
      </Popover>
    </Box>
  );
}
