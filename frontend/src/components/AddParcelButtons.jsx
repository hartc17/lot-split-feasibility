import { useRef } from 'react';
import { Button, Stack } from '@mui/material';
import UploadFileIcon from '@mui/icons-material/UploadFile';
import EditIcon from '@mui/icons-material/Edit';

export default function AddParcelButtons({ onUploadFiles, onStartDraw }) {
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
      <Stack direction="row" spacing={1}>
        <Button
          fullWidth
          variant="outlined"
          startIcon={<UploadFileIcon />}
          onClick={() => fileInputRef.current.click()}
        >
          Upload a file
        </Button>
        <Button fullWidth variant="outlined" startIcon={<EditIcon />} onClick={onStartDraw}>
          Draw on map
        </Button>
      </Stack>
    </>
  );
}
