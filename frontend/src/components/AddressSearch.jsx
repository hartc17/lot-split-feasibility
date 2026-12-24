import { useRef, useState } from 'react';
import { Box, IconButton, InputAdornment, List, ListItemButton, TextField, Typography } from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';

const STARTS_WITH_HOUSE_NUMBER = /^\s*\d+\s+\S/;

function toPlace(item) {
  const [south, north, west, east] = item.boundingbox.map(Number);
  return {
    lon: Number(item.lon),
    lat: Number(item.lat),
    // A whole street is too long to be a useful view of one lot.
    extent: item.class === 'highway' ? null : [west, south, east, north],
  };
}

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
      const params = new URLSearchParams({
        format: 'json', addressdetails: 1, countrycodes: 'us', limit: 5, q: query,
      });
      const res = await fetch(`https://nominatim.openstreetmap.org/search?${params}`, { signal: controller.signal });
      if (!res.ok) throw new Error(res.statusText);
      const found = await res.json();
      const missesHouse = STARTS_WITH_HOUSE_NUMBER.test(query) && !found.some((r) => r.address?.house_number);
      setResults(found);
      setStatus(
        !found.length ? 'Nothing found. Try the street and city only.'
          : missesHouse ? 'That house number is not in the map data. Pick the closest match, then find the lot by eye.'
          : null,
      );
    } catch {
      if (!controller.signal.aborted) setStatus('Search is not available right now.');
    }
  };

  const handleSelect = (item) => {
    setResults([]);
    setStatus(null);
    onSelect(toPlace(item));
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
            <ListItemButton key={r.place_id} onClick={() => handleSelect(r)} sx={{ py: 0.5 }}>
              <Typography variant="caption">{r.display_name}</Typography>
            </ListItemButton>
          ))}
        </List>
      )}
    </Box>
  );
}
