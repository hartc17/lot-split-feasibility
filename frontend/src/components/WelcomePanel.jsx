import { useState } from 'react';
import { Box, Button, CircularProgress, Typography } from '@mui/material';
import { AddParcel } from './AddParcel';
import { COLORS, MAP_LAYER_STYLES } from '../config';

const STEPS = [
  ['Add a parcel', 'Find it by address, trace it on the satellite photo, or upload GeoJSON, KML or a zipped shapefile.'],
  ['Mark the road side', 'Pick the edge of the parcel that faces the road.'],
  ['Enter the zoning rules', 'Lot size, lot width and setbacks from the local code.'],
];

/** The sample parcel, split, drawn the way the map draws a result. */
function SplitFigure() {
  const [first, second] = MAP_LAYER_STYLES.proposedLot.colors;
  const lots = [
    { x: 40, width: 128, fill: first, label: '74 ft' },
    { x: 168, width: 136, fill: second, label: '78 ft' },
  ];
  return (
    <Box component="svg" viewBox="0 0 344 156" role="img" aria-label="A parcel split into two lots" sx={{ display: 'block', width: '100%', mb: 3, p: 2, borderRadius: 1.4, bgcolor: 'background.default' }}>
      {lots.map(({ x, width, fill, label }, i) => (
        <g key={label} fill={COLORS.ink} textAnchor="middle" fontWeight="650">
          <rect x={x} y="8" width={width} height="108" fill={fill} fillOpacity="0.4" stroke={COLORS.ink} strokeWidth="2.5" />
          <rect x={x + 10} y="26" width={width - 20} height="74" fill="none" stroke={COLORS.ink} strokeDasharray="6 4" />
          <circle cx={x + width / 2} cy="62" r="13" fill={COLORS.paper} stroke={COLORS.ink} strokeWidth="1.5" />
          <text x={x + width / 2} y="67.5" fontSize="15">{i + 1}</text>
          <text x={x + width / 2} y="137" fontSize="13">{label}</text>
        </g>
      ))}
      <path d="M40 116H304" stroke={COLORS.mark} strokeWidth="6" />
      <path d="M8 146H336" stroke={COLORS.ink} strokeWidth="1.25" />
    </Box>
  );
}

export default function WelcomePanel({ onLoadSample, ...addParcelProps }) {
  const [loadingSample, setLoadingSample] = useState(false);

  const handleSample = async () => {
    setLoadingSample(true);
    await onLoadSample();
    setLoadingSample(false);
  };

  return (
    <Box sx={{ px: 3, py: 3.5 }}>
      <SplitFigure />
      <Typography variant="h1" sx={{ fontSize: 32 }}>Could this parcel be split into more lots?</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mt: 1.25, mb: 3 }}>
        See which lot layouts fit the zoning rules, where existing buildings and flood zones get in
        the way, and what still needs checking.
      </Typography>

      <AddParcel {...addParcelProps} />

      <Button
        fullWidth
        size="large"
        variant="contained"
        disabled={loadingSample}
        startIcon={loadingSample ? <CircularProgress size={16} color="inherit" /> : null}
        onClick={handleSample}
        sx={{ mt: 3 }}
      >
        Try a sample parcel
      </Button>

      <Box component="ol" sx={{ listStyle: 'none', p: 0, m: 0, mt: 4 }}>
        {STEPS.map(([title, detail], i) => (
          <Box component="li" key={title} sx={{ display: 'flex', gap: 1.5, mb: 2 }}>
            <Box
              aria-hidden
              sx={{
                width: 24, height: 24, flexShrink: 0, borderRadius: '50%',
                display: 'grid', placeItems: 'center',
                bgcolor: 'background.default',
                fontSize: 13, fontWeight: 650,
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
