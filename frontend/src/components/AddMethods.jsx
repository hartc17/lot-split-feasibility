import { useRef } from 'react';
import { Box, Button, List, ListItemButton, Stack, Typography } from '@mui/material';
import DrawIcon from '@mui/icons-material/PolylineOutlined';
import PlaceIcon from '@mui/icons-material/PlaceOutlined';
import UploadFileIcon from '@mui/icons-material/UploadFile';
import { CLICK } from '../config';

const ON_MAP = [
  { id: 'pick', Icon: PlaceIcon, title: 'Pick on the map', detail: `${CLICK} a lot in North Carolina to load it.` },
  { id: 'draw', Icon: DrawIcon, title: 'Draw it', detail: 'Mark its corners on the satellite photo.' },
];

function Method({ Icon, title, detail, ...buttonProps }) {
  return (
    <ListItemButton
      component="button"
      type="button"
      {...buttonProps}
      sx={{
        width: '100%', gap: 1.5, px: 1.75, py: 1.25, textAlign: 'left',
        '&:not(:last-of-type)': { borderBottom: '1px solid', borderColor: 'divider' },
        '&.Mui-selected, &.Mui-selected:hover': { bgcolor: 'action.selected', boxShadow: (theme) => `inset 3px 0 ${theme.palette.primary.main}` },
      }}
    >
      <Icon sx={{ fontSize: 22, color: 'primary.main' }} />
      <Box>
        <Typography variant="h3" component="span" display="block">{title}</Typography>
        <Typography variant="caption" component="span" display="block" color="text.secondary">{detail}</Typography>
      </Box>
    </ListItemButton>
  );
}

/** The ways to add a lot without an address. `active` is the one in use on the map, if any. */
export function AddMethods({ active, onStart, onUploadFiles }) {
  const fileInputRef = useRef(null);

  const handleFileChange = (e) => {
    if (e.target.files.length) {
      onUploadFiles(e.target.files);
      e.target.value = '';
    }
  };

  return (
    <>
      <input
        ref={fileInputRef}
        type="file"
        accept=".geojson,.json,.kml,.zip"
        multiple
        style={{ display: 'none' }}
        onChange={handleFileChange}
      />
      <List disablePadding sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 1, overflow: 'hidden' }} component="div">
        {ON_MAP.map(({ id, ...method }) => (
          <Method key={id} {...method} selected={active === id} aria-pressed={active === id} onClick={() => onStart(id)} />
        ))}
        <Method
          Icon={UploadFileIcon}
          title="Upload a file"
          detail="GeoJSON, KML or a zipped shapefile."
          onClick={() => fileInputRef.current.click()}
        />
      </List>
    </>
  );
}

/** Switches between picking and drawing on a phone, where the map needs the room. */
export function MapMethodSwitch({ active, onStart }) {
  return (
    <Stack direction="row" spacing={1} sx={{ p: 2 }}>
      {ON_MAP.map(({ id, Icon, title }) => (
        <Button
          key={id}
          fullWidth
          variant={active === id ? 'contained' : 'outlined'}
          aria-pressed={active === id}
          startIcon={<Icon />}
          onClick={() => onStart(id)}
        >
          {title}
        </Button>
      ))}
    </Stack>
  );
}
