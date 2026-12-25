import { useState } from 'react';
import { Button, Dialog, DialogActions, DialogContent, DialogTitle, TextField } from '@mui/material';

const MAX_NAME = 100; // A shared report keeps this much of the name.
const MAX_NOTES = 2000;

export default function SiteDetailsDialog({ site, onSave, onClose }) {
  const [label, setLabel] = useState(site.label);
  const [notes, setNotes] = useState(site.notes);

  const handleSubmit = (e) => {
    e.preventDefault();
    onSave({ label: label.trim(), notes: notes.trim() });
  };

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="xs" PaperProps={{ component: 'form', onSubmit: handleSubmit }}>
      <DialogTitle variant="h1" component="h2">Name and notes</DialogTitle>
      <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        <TextField
          autoFocus
          label="Name"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          inputProps={{ maxLength: MAX_NAME }}
          sx={{ mt: 1 }}
        />
        <TextField
          label="Notes"
          multiline
          minRows={4}
          maxRows={12}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          inputProps={{ maxLength: MAX_NOTES }}
          helperText="Notes stay in this browser. Shared links do not include them."
        />
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button color="inherit" onClick={onClose}>Cancel</Button>
        <Button type="submit" variant="contained" disabled={label.trim() === ''}>Save</Button>
      </DialogActions>
    </Dialog>
  );
}
