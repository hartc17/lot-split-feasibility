import { useState } from 'react';
import { Box, Button, List, ListItemButton, Typography } from '@mui/material';
import { formatFeet } from '../config';

const SHORT_EDGE_FT = 10;

export default function EdgePanel({ edges, selectedEdgeIndices, onToggleEdge, onHoverEdge }) {
  const [showShort, setShowShort] = useState(false);

  const isSelected = (e) => selectedEdgeIndices.includes(e.index);
  const isShort    = (e) => e.length_ft < SHORT_EDGE_FT && !isSelected(e);
  const shortCount = edges.filter(isShort).length;
  // A parcel made only of short edges, such as a circle, still needs something to pick.
  const showAll    = showShort || shortCount === edges.length;
  const visible    = showAll ? edges : edges.filter((e) => !isShort(e));

  return (
    <Box>
      <Typography variant="caption" color="text.secondary" component="p" sx={{ mb: 1 }}>
        Pick the side that faces the road, on the map or below. If the road side has several
        pieces, pick the first and last.
      </Typography>

      <List dense disablePadding sx={{ maxHeight: 176, overflowY: 'auto', borderTop: '1px solid', borderColor: 'divider' }}>
        {visible.map((edge) => {
          const selected = isSelected(edge);
          return (
            <ListItemButton
              key={edge.index}
              selected={selected}
              aria-pressed={selected}
              onClick={() => onToggleEdge(edge.index)}
              onMouseEnter={() => onHoverEdge(edge.index)}
              onMouseLeave={() => onHoverEdge(null)}
              sx={{
                justifyContent: 'space-between',
                py: 0.5,
                px: 1,
                borderBottom: '1px solid',
                borderColor: 'divider',
                '&.Mui-selected, &.Mui-selected:hover': { bgcolor: 'secondary.main', color: 'secondary.contrastText' },
              }}
            >
              <Typography variant="caption" fontWeight={selected ? 600 : 400}>
                Edge {edge.index + 1}
              </Typography>
              <Typography variant="caption" fontWeight={selected ? 600 : 400}>
                {edge.length_ft < 1 ? 'under 1 ft' : formatFeet(edge.length_ft)}
              </Typography>
            </ListItemButton>
          );
        })}
      </List>

      {shortCount > 0 && shortCount < edges.length && (
        <Button onClick={() => setShowShort((s) => !s)} sx={{ mt: 0.5, px: 1 }}>
          {showShort ? 'Hide' : 'Show'} {shortCount} under {SHORT_EDGE_FT} ft
        </Button>
      )}
    </Box>
  );
}
