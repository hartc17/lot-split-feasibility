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
      sx={{ display: 'flex', flexDirection: 'column', height: '100%', bgcolor: 'background.default' }}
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
        <Box sx={{ flex: { xs: hidePanel ? '1' : '0 0 42%', md: 1 }, minWidth: 0, minHeight: 0, position: 'relative', overflow: 'hidden', bgcolor: 'background.paper',
          // On phones the panel's rounded top overlaps the map, and the map credit has to stay visible.
          '& .ol-attribution, & .ol-scale-line': { bottom: { xs: 22, md: 6 } } }}>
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
              borderRadius: { xs: '10px 10px 0 0', md: 0 },
              boxShadow: { xs: 4, md: 0 },
              borderLeft: { md: '1px solid' },
              borderColor: { md: 'divider' },
              mt: { xs: -2, md: 0 },
              position: 'relative',
              overflow: 'hidden',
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
