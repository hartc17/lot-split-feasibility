import { useState, useRef, useCallback } from 'react';
import {
  Box, TextField, Typography, ToggleButtonGroup, ToggleButton,
  IconButton, FormControlLabel, Checkbox, List, ListItem, Paper,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import RemoveIcon from '@mui/icons-material/Remove';
import SearchIcon from '@mui/icons-material/Search';
import { fromLonLat } from 'ol/proj';
import OSM from 'ol/source/OSM';
import XYZ from 'ol/source/XYZ';
import { BASE_MAPS } from '../config';

// ── Geocoder ─────────────────────────────────────────────────────────────────

function Geocoder({ onFlyTo }) {
  const [query, setQuery]       = useState('');
  const [results, setResults]   = useState([]);
  const [open, setOpen]         = useState(false);
  const debounceRef             = useRef(null);
  const abortRef                = useRef(null);

  const search = useCallback(async (q) => {
    if (abortRef.current) abortRef.current.abort();
    if (!q.trim()) { setResults([]); setOpen(false); return; }
    abortRef.current = new AbortController();
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=5&q=${encodeURIComponent(q)}`,
        { signal: abortRef.current.signal },
      );
      const data = await res.json();
      setResults(data);
      setOpen(data.length > 0);
    } catch {
      // aborted or network error — ignore
    }
  }, []);

  const handleChange = (e) => {
    const val = e.target.value;
    setQuery(val);
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => search(val), 400);
  };

  const handleSelect = (item) => {
    setQuery(item.display_name);
    setOpen(false);
    onFlyTo(parseFloat(item.lon), parseFloat(item.lat));
  };

  return (
    <Box sx={{ position: 'relative' }}>
      <TextField
        size="small"
        placeholder="Search location…"
        value={query}
        onChange={handleChange}
        onFocus={() => results.length > 0 && setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        InputProps={{ startAdornment: <SearchIcon sx={{ fontSize: 16, color: '#94a3b8', mr: 0.5 }} /> }}
        sx={{ '& .MuiInputBase-root': { fontSize: 12 } }}
        fullWidth
      />
      {open && (
        <Paper
          elevation={4}
          sx={{
            position: 'absolute',
            top: '100%',
            left: 0,
            right: 0,
            zIndex: 200,
            maxHeight: 200,
            overflowY: 'auto',
          }}
        >
          <List dense disablePadding>
            {results.map((r) => (
              <ListItem
                key={r.place_id}
                button
                onMouseDown={() => handleSelect(r)}
                sx={{ fontSize: 11, py: 0.5, cursor: 'pointer', '&:hover': { bgcolor: '#f1f5f9' } }}
              >
                <Typography variant="caption" sx={{ lineHeight: 1.4 }}>
                  {r.display_name}
                </Typography>
              </ListItem>
            ))}
          </List>
        </Paper>
      )}
    </Box>
  );
}

// ── Zoom controls ─────────────────────────────────────────────────────────────

function ZoomControls({ mapRef }) {
  const zoom = (delta) => {
    const view = mapRef.current?.getView();
    if (!view) return;
    view.animate({ zoom: view.getZoom() + delta, duration: 200 });
  };
  return (
    <Box sx={{ display: 'flex', gap: 0.5 }}>
      <IconButton size="small" onClick={() => zoom(1)}  sx={{ border: '1px solid #e2e8f0', borderRadius: 1 }}>
        <AddIcon sx={{ fontSize: 16 }} />
      </IconButton>
      <IconButton size="small" onClick={() => zoom(-1)} sx={{ border: '1px solid #e2e8f0', borderRadius: 1 }}>
        <RemoveIcon sx={{ fontSize: 16 }} />
      </IconButton>
    </Box>
  );
}

// ── Base map picker ───────────────────────────────────────────────────────────

function BaseMapPicker({ value, onChange }) {
  return (
    <ToggleButtonGroup
      value={value}
      exclusive
      onChange={(_, v) => v && onChange(v)}
      size="small"
      sx={{ flexWrap: 'wrap', gap: 0.5 }}
    >
      {BASE_MAPS.map((bm) => (
        <ToggleButton
          key={bm.id}
          value={bm.id}
          sx={{
            fontSize: 11,
            px: 1,
            py: 0.25,
            border: '1px solid #e2e8f0 !important',
            borderRadius: '4px !important',
            textTransform: 'none',
            '&.Mui-selected': { bgcolor: '#2563eb', color: '#fff', '&:hover': { bgcolor: '#1d4ed8' } },
          }}
        >
          {bm.label}
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  );
}

// ── Layer list ────────────────────────────────────────────────────────────────

const LAYER_LABELS = {
  parcels:       'Parcels',
  edges:         'Road Edges',
  splitLines:    'Split Lines',
  splitSections: 'Sections',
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

// ── Section heading ───────────────────────────────────────────────────────────

function Heading({ children }) {
  return (
    <Typography
      variant="caption"
      fontWeight={700}
      sx={{ color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.06em', display: 'block', mb: 0.5 }}
    >
      {children}
    </Typography>
  );
}

// ── Root export ───────────────────────────────────────────────────────────────

export default function MapControls({
  mapRef,
  baseTileLayerRef,
  parcelLayerRef,
  edgeLayerRef,
  splitLineLayerRef,
  splitSectionLayerRef,
}) {
  const [baseMapId, setBaseMapId]     = useState('osm');
  const [layerVisible, setLayerVisible] = useState({
    parcels: true, edges: true, splitLines: true, splitSections: true,
  });

  const handleFlyTo = useCallback((lon, lat) => {
    mapRef.current?.getView().animate({ center: fromLonLat([lon, lat]), zoom: 17, duration: 500 });
  }, [mapRef]);

  const handleBaseMapChange = useCallback((id) => {
    setBaseMapId(id);
    const bm = BASE_MAPS.find((b) => b.id === id);
    if (!bm || !baseTileLayerRef.current) return;
    baseTileLayerRef.current.setSource(
      bm.url ? new XYZ({ url: bm.url, crossOrigin: 'anonymous' }) : new OSM(),
    );
  }, [baseTileLayerRef]);

  const handleLayerToggle = useCallback((key, visible) => {
    setLayerVisible((prev) => ({ ...prev, [key]: visible }));
    const refs = {
      parcels:       parcelLayerRef,
      edges:         edgeLayerRef,
      splitLines:    splitLineLayerRef,
      splitSections: splitSectionLayerRef,
    };
    refs[key]?.current?.setVisible(visible);
  }, [parcelLayerRef, edgeLayerRef, splitLineLayerRef, splitSectionLayerRef]);

  return (
    <Box
      sx={{
        position: 'absolute',
        top: 12,
        left: 12,
        zIndex: 100,
        width: 200,
        bgcolor: 'rgba(255,255,255,0.96)',
        borderRadius: 1.5,
        boxShadow: '0 2px 8px rgba(0,0,0,0.18)',
        p: 1.25,
        display: 'flex',
        flexDirection: 'column',
        gap: 1.25,
      }}
    >
      <Box>
        <Heading>Search</Heading>
        <Geocoder onFlyTo={handleFlyTo} />
      </Box>

      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <Heading>Zoom</Heading>
        <ZoomControls mapRef={mapRef} />
      </Box>

      <Box>
        <Heading>Base Map</Heading>
        <BaseMapPicker value={baseMapId} onChange={handleBaseMapChange} />
      </Box>

      <Box>
        <Heading>Layers</Heading>
        <LayerList layerVisible={layerVisible} onToggle={handleLayerToggle} />
      </Box>
    </Box>
  );
}
