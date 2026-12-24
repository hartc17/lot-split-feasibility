import { useState } from 'react';
import { Box, Button, List, ListItemButton, Typography } from '@mui/material';
import { formatFeet } from '../config';

const SHORT_EDGE_FT = 10;

export default function EdgePanel({ edges, selectedEdgeIndices, onToggleEdge }) {
  const [showShort, setShowShort] = useState(false);

  const isSelected = (e) => selectedEdgeIndices.includes(e.index);
  const isShort    = (e) => e.length_ft < SHORT_EDGE_FT && !isSelected(e);
  const shortCount = edges.filter(isShort).length;
  // A parcel made only of short edges, such as a circle, still needs something to pick.
  const showAll    = showShort || shortCount === edges.length;
  const visible    = showAll ? edges : edges.filter((e) => !isShort(e));
  const totalFt    = edges.filter(isSelected).reduce((sum, e) => sum + e.length_ft, 0);

  return (
    <Box>
      <Typography variant="caption" color="text.secondary" component="p" sx={{ mb: 1 }}>
        Click the side that faces the road, on the map or below. If the road side has several
        pieces, pick the first and last.
      </Typography>

      <List dense disablePadding sx={{ maxHeight: 176, overflowY: 'auto' }}>
        {visible.map((edge) => {
          const selected = isSelected(edge);
          return (
            <ListItemButton
              key={edge.index}
              selected={selected}
              aria-pressed={selected}
              onClick={() => onToggleEdge(edge.index)}
              sx={{
                justifyContent: 'space-between',
                borderRadius: 1,
                py: 0.5,
                px: 1,
                mb: 0.25,
                '&.Mui-selected, &.Mui-selected:hover': { bgcolor: '#dcfce7', color: '#166534' },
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

      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mt: 0.5, minHeight: 30 }}>
        <Typography variant="caption" fontWeight={600} sx={{ px: 1 }}>
          {selectedEdgeIndices.length > 0 && `${formatFeet(totalFt)} on the road`}
        </Typography>
        {shortCount > 0 && shortCount < edges.length && (
          <Button onClick={() => setShowShort((s) => !s)}>
            {showShort ? 'Hide' : 'Show'} {shortCount} under {SHORT_EDGE_FT} ft
          </Button>
        )}
      </Box>
    </Box>
  );
}
