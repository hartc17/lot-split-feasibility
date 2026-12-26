import { Box, Button, Typography } from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import { AddMethods } from './AddMethods';
import AddressSearch from './AddressSearch';

/** Every way to add a parcel. Stays open while the user picks or draws, so they can switch. */
export function AddParcel({ activeMethod, onStartMethod, onUploadFiles, onFindLot }) {
  return (
    <>
      <Typography variant="h3" sx={{ mb: 1 }}>Find a lot by address</Typography>
      <AddressSearch onSelect={onFindLot} />
      <Typography variant="h3" sx={{ mt: 2.5, mb: 1 }}>Or add it another way</Typography>
      <AddMethods active={activeMethod} onStart={onStartMethod} onUploadFiles={onUploadFiles} />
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
