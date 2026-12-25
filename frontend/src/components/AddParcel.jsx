import { Box, Button, Typography } from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import AddParcelButtons from './AddParcelButtons';
import AddressSearch from './AddressSearch';

/** Every way to add a parcel: by address, from a file or on the map. */
export function AddParcel({ onUploadFiles, onStartPick, onFindLot }) {
  return (
    <>
      <Typography variant="h3" sx={{ mb: 1 }}>Find a lot by address</Typography>
      <AddressSearch onSelect={onFindLot} />
      <Typography variant="caption" color="text.secondary" component="p" sx={{ mt: 1.5, mb: 1 }}>
        Already have the parcel shape, or know where it is?
      </Typography>
      <AddParcelButtons onUploadFiles={onUploadFiles} onStartPick={onStartPick} />
    </>
  );
}

/** Shown instead of the current parcel while the user adds the next one. */
export function NextParcelPanel({ backLabel, onBack, ...addParcelProps }) {
  return (
    <Box sx={{ px: 3, py: 3 }}>
      {backLabel && (
        <Button startIcon={<ArrowBackIcon />} onClick={onBack} sx={{ ml: -1, mb: 1.5, maxWidth: '100%' }}>
          <Box component="span" sx={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>Back to {backLabel}</Box>
        </Button>
      )}
      <Typography variant="h1" sx={{ mb: 2.5 }}>New site</Typography>
      <AddParcel {...addParcelProps} />
    </Box>
  );
}
