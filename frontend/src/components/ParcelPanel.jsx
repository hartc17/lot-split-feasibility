import { Box, Button, Typography } from '@mui/material';
import { formatParcelSize } from '../config';

/** The open parcel's size and notes, and what can be done with it. */
export default function ParcelPanel({ parcel, editMode, onEditShape, onEditDetails, onRemove }) {
  return (
    <>
      <Typography variant="body2">
        {formatParcelSize(parcel.areaSqft)}{parcel.credit && ` · ${parcel.credit}`}
      </Typography>
      {parcel.notes && (
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>
          {parcel.notes}
        </Typography>
      )}
      <Box sx={{ display: 'flex', gap: 1, ml: -0.625, mt: 0.5 }}>
        <Button onClick={onEditShape}>{editMode ? 'Stop editing' : 'Edit shape'}</Button>
        <Button onClick={onEditDetails}>Name and notes</Button>
        <Button color="inherit" onClick={onRemove}>Remove</Button>
      </Box>
    </>
  );
}
