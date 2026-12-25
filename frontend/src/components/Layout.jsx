import { Box } from '@mui/material';
import Header from './Header';

/** The header above a page that fills the rest of the window. */
export function Page({ header = <Header />, children, onDropFiles }) {
  const handleDrop = (e) => {
    e.preventDefault();
    if (e.dataTransfer.files.length) onDropFiles?.(e.dataTransfer.files);
  };

  return (
    // Without these handlers, dropping a file makes the browser leave the page to open it.
    <Box
      onDragOver={(e) => e.preventDefault()}
      onDrop={handleDrop}
      sx={{ display: 'flex', flexDirection: 'column', height: '100%' }}
    >
      {header}
      {children}
    </Box>
  );
}

/** Header, map and side panel. The panel moves below the map on narrow screens. */
export default function Layout({ header, map, children, hidePanel = false, onDropFiles }) {
  return (
    <Page header={header} onDropFiles={onDropFiles}>
      <Box sx={{ display: 'flex', flexDirection: { xs: 'column', md: 'row' }, flex: 1, minHeight: 0 }}>
        <Box sx={{ flex: { xs: hidePanel ? '1' : '0 0 42%', md: 1 }, minWidth: 0, minHeight: 0, position: 'relative' }}>
          {map}
        </Box>
        {!hidePanel && (
          <Box
            component="aside"
            sx={{
              width: { xs: '100%', md: 420 },
              flex: { xs: '1 1 0', md: '0 0 auto' },
              minHeight: 0,
              bgcolor: 'background.paper',
              borderStyle: 'solid',
              borderWidth: { xs: '1px 0 0', md: '0 0 0 1px' },
              borderColor: 'text.primary',
              display: 'flex',
              flexDirection: 'column',
            }}
          >
            {children}
          </Box>
        )}
      </Box>
    </Page>
  );
}
