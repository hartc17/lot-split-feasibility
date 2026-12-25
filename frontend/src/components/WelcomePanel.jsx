import { useState } from 'react';
import { Box, Button, CircularProgress, Divider, Typography } from '@mui/material';
import AddParcelButtons from './AddParcelButtons';
import AddressSearch from './AddressSearch';

const STEPS = [
  ['Add a parcel', 'Find it by address, trace it on the satellite photo, or upload GeoJSON, KML or a zipped shapefile.'],
  ['Mark the road side', 'Pick the edge of the parcel that faces the road.'],
  ['Enter the zoning rules', 'Lot size, lot width and setbacks from the local code.'],
];

export default function WelcomePanel({ onLoadSample, onUploadFiles, onStartPick, onFindLot }) {
  const [loadingSample, setLoadingSample] = useState(false);

  const handleSample = async () => {
    setLoadingSample(true);
    await onLoadSample();
    setLoadingSample(false);
  };

  return (
    <Box sx={{ px: 3, py: 3.5 }}>
      <Typography variant="h1">Could this parcel be split into more lots?</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mt: 1, mb: 2.5 }}>
        See which lot layouts fit the zoning rules, where existing buildings and flood zones get in
        the way, and what still needs checking.
      </Typography>

      <Button
        fullWidth
        size="large"
        variant="contained"
        disabled={loadingSample}
        startIcon={loadingSample ? <CircularProgress size={16} color="inherit" /> : null}
        onClick={handleSample}
      >
        Try a sample parcel
      </Button>

      <Divider sx={{ my: 2, color: 'text.secondary', fontSize: 12 }}>or use your own</Divider>

      <Typography variant="h3" sx={{ mb: 1 }}>Find a lot by address</Typography>
      <AddressSearch onSelect={onFindLot} />
      <Typography variant="caption" color="text.secondary" component="p" sx={{ mt: 1.5, mb: 1 }}>
        Already have the parcel shape, or know where it is?
      </Typography>

      <AddParcelButtons onUploadFiles={onUploadFiles} onStartPick={onStartPick} />

      <Box component="ol" sx={{ listStyle: 'none', p: 0, m: 0, mt: 4 }}>
        {STEPS.map(([title, detail], i) => (
          <Box component="li" key={title} sx={{ display: 'flex', gap: 1.5, mb: 2 }}>
            <Box
              aria-hidden
              sx={{
                width: 24, height: 24, flexShrink: 0, borderRadius: '50%',
                display: 'grid', placeItems: 'center',
                border: '1px solid', borderColor: 'divider', color: 'text.secondary',
                fontSize: 12, fontWeight: 600,
              }}
            >
              {i + 1}
            </Box>
            <Box>
              <Typography variant="h2" component="h2">{title}</Typography>
              <Typography variant="caption" color="text.secondary" component="p">{detail}</Typography>
            </Box>
          </Box>
        ))}
      </Box>

      <Typography variant="caption" color="text.secondary" component="p" sx={{ mt: 1 }}>
        A first look, not legal advice or a survey.
      </Typography>
    </Box>
  );
}
