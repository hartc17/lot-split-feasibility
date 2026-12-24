import { useState, useCallback } from 'react';
import {
  Box, Typography, ToggleButtonGroup, ToggleButton,
  IconButton, FormControlLabel, Checkbox,
  Popover, Tooltip, Divider,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import RemoveIcon from '@mui/icons-material/Remove';
import SearchIcon from '@mui/icons-material/Search';
import MapOutlinedIcon from '@mui/icons-material/MapOutlined';
import LayersOutlinedIcon from '@mui/icons-material/LayersOutlined';
import { BASE_MAPS } from '../config';
import AddressSearch from './AddressSearch';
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
  baseMapId,
  onBaseMapChange,
  onFindPlace,
  parcelLayerRef,
  edgeLayerRef,
  splitLineLayerRef,
  splitSectionLayerRef,
  proposedLotLayerRef,
  floodZoneLayerRef,
  footprintLayerRef,
}) {
  const [layerVisible, setLayerVisible] = useState({
    parcels: true, edges: true, splitLines: true, splitSections: true, proposedLots: true, footprints: true,
    floodZones: true,
  });
  const [popover, setPopover] = useState({ panel: null, anchor: null });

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
      {onFindPlace && (
        <ToolButton
          icon={<SearchIcon sx={{ fontSize: 18 }} />}
          active={popover.panel === 'search'}
          onClick={openPanel('search')}
          tooltip="Find an address"
        />
      )}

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
            <Box sx={{ width: 260 }}>
              <AddressSearch autoFocus onSelect={(place) => { closePopover(); onFindPlace(place); }} />
            </Box>
          )}
          {popover.panel === 'basemap' && (
            <>
              <SectionLabel>Base map</SectionLabel>
              <BaseMapPicker value={baseMapId} onChange={onBaseMapChange} />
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
