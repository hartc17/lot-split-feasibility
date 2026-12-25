import { Box, Typography } from '@mui/material';

/** Tells the user what to do on the map while a drawing tool is on. Buttons go in children. */
export default function MapBanner({ text, children }) {
  return (
    <Box
      role="status"
      sx={{
        position: 'absolute', top: 12, left: 64, right: 12, mx: 'auto', width: 'fit-content', zIndex: 10,
        display: 'flex', alignItems: 'center', gap: 1,
        pl: 2, pr: 1, py: 1, bgcolor: 'background.paper', border: '1px solid', borderColor: 'text.primary',
      }}
    >
      <Typography variant="body2" sx={{ mr: 1 }}>{text}</Typography>
      {children}
    </Box>
  );
}
