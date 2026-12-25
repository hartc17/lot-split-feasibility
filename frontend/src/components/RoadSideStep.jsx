import { useState } from 'react';
import { Button, List, ListItemButton, Typography } from '@mui/material';
import { Step } from './shared';
import { CLICK, formatFeet } from '../config';
import { roadSides } from '../sides';

const SHORT_SIDE_FT = 10;

/** Where the user marks the road. Shrinks to a summary once a side is picked, to make room for the rules. */
export default function RoadSideStep({ sides, selectedEdgeIndices, isMissing, onToggleSide, onHoverSide }) {
  const [isChanging, setIsChanging] = useState(false);

  const picked     = roadSides(sides, selectedEdgeIndices);
  const isDone     = picked.length > 0;
  const isOpen     = !isDone || isChanging;
  const mainSides  = sides.filter((s) => s.lengthFt >= SHORT_SIDE_FT || picked.includes(s));
  const visible    = mainSides.length > 0 ? mainSides : sides;
  const totalFt    = picked.reduce((sum, s) => sum + s.lengthFt, 0);

  return (
    <Step
      number={2}
      title="Road side"
      isDone={isDone}
      summary={`${picked.length === 1 ? picked[0].name : `${picked.length} sides`}, ${formatFeet(totalFt)}`}
      action={isDone && (
        <Button onClick={() => setIsChanging(!isChanging)} aria-label={isChanging ? 'Done picking the road side' : 'Change the road side'}>
          {isChanging ? 'Done' : 'Change'}
        </Button>
      )}
    >
      {isOpen && (
        <>
          <Typography variant="caption" component="p" role={isMissing ? 'alert' : undefined} color={isMissing ? 'error' : 'text.secondary'} sx={{ mb: 0.5 }}>
            {CLICK} the side that faces the road, on the map or here.
          </Typography>
          <List dense disablePadding sx={{ mx: -1 }}>
            {visible.map((side) => {
              const isPicked = picked.includes(side);
              return (
                <ListItemButton
                  key={side.edges[0]}
                  selected={isPicked}
                  aria-pressed={isPicked}
                  onClick={() => { onHoverSide(null); onToggleSide(side.edges); }}
                  onMouseEnter={() => onHoverSide(side.edges[0])}
                  onMouseLeave={() => onHoverSide(null)}
                  sx={{
                    justifyContent: 'space-between', px: 1, py: 0.625, borderRadius: 0.8,
                    '&.Mui-selected, &.Mui-selected:hover': { bgcolor: 'action.selected', color: 'secondary.main' },
                  }}
                >
                  <Typography variant="body2" fontWeight={isPicked ? 600 : 400}>{side.name}</Typography>
                  <Typography variant="body2" fontWeight={isPicked ? 600 : 400}>{formatFeet(side.lengthFt)}</Typography>
                </ListItemButton>
              );
            })}
          </List>
        </>
      )}
    </Step>
  );
}
