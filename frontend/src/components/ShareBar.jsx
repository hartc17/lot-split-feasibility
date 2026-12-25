import { useState } from 'react';
import { Alert, Box, Button, CircularProgress, TextField, Typography } from '@mui/material';
import LinkIcon from '@mui/icons-material/Link';

export default function ShareBar({ reportId, onShare, children }) {
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError]   = useState(null);

  const url = reportId && `${window.location.origin}/r/${reportId}`;

  const handleShare = async () => {
    setSaving(true);
    setError(null);
    try {
      await onShare();
    } catch (err) {
      setError(err.message);
    }
    setSaving(false);
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      setError('Could not copy. Select the link and copy it instead.');
    }
  };

  return (
    <Box sx={{ flexShrink: 0, px: 2.5, py: 1.5, borderTop: '1px solid', borderColor: 'divider' }}>
      {error && <Alert severity="error" sx={{ mb: 1 }}>{error}</Alert>}
      {url ? (
        <Box sx={{ display: 'flex', gap: 1 }}>
          <TextField
            fullWidth
            value={url}
            onFocus={(e) => e.target.select()}
            inputProps={{ readOnly: true, 'aria-label': 'Link to this report' }}
          />
          <Button variant="contained" onClick={handleCopy} sx={{ minWidth: 84 }}>
            {copied ? 'Copied' : 'Copy'}
          </Button>
        </Box>
      ) : (
        <Button
          fullWidth
          size="large"
          variant="outlined"
          disabled={saving}
          startIcon={saving ? <CircularProgress size={16} color="inherit" /> : <LinkIcon />}
          onClick={handleShare}
        >
          Create a link to share
        </Button>
      )}
      <Typography variant="caption" color="text.secondary" component="p" align="center" sx={{ mt: 0.75 }}>
        Anyone with the link can see the parcel, its name and these results.
      </Typography>
      {children}
    </Box>
  );
}
