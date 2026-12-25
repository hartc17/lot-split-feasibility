import { useRef, useState } from 'react';
import { Box, IconButton, InputAdornment, List, ListItemButton, TextField, Typography } from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import { findPlaces } from '../geocode';

/** Finds a place in the United States and hands it to onSelect. */
export default function AddressSearch({ onSelect, autoFocus = false }) {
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
      const { places, note } = await findPlaces(query, controller.signal);
      setResults(places);
      setStatus(note);
    } catch {
      if (!controller.signal.aborted) setStatus('Search is not available right now.');
    }
  };

  const handleSelect = (place) => {
    setResults([]);
    setStatus(null);
    onSelect(place);
  };

  return (
    <Box component="form" role="search" onSubmit={handleSubmit}>
      <TextField
        size="small"
        placeholder="Street address, city, state"
        inputProps={{ 'aria-label': 'Street address, city, state', enterKeyHint: 'search' }}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        autoFocus={autoFocus}
        InputProps={{
          endAdornment: (
            <InputAdornment position="end">
              <IconButton type="submit" size="small" edge="end" color="primary" aria-label="Search">
                <SearchIcon sx={{ fontSize: 20 }} />
              </IconButton>
            </InputAdornment>
          ),
        }}
        fullWidth
      />
      <Box role="status">
        {status && (
          <Typography variant="caption" color="text.secondary" component="p" sx={{ mt: 0.75 }}>{status}</Typography>
        )}
      </Box>
      {results.length > 0 && (
        <List
          dense
          disablePadding
          sx={{ mt: 0.75, border: '1px solid', borderColor: 'divider', borderRadius: 1, overflow: 'hidden' }}
        >
          {results.map((r) => (
            <ListItemButton key={r.id} onClick={() => handleSelect(r)} sx={{ py: 0.5 }}>
              <Typography variant="caption">{r.label}</Typography>
            </ListItemButton>
          ))}
        </List>
      )}
    </Box>
  );
}
