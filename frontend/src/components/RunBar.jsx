import { Box, Button, CircularProgress, Typography } from '@mui/material';
import { VERDICT_CONFIG } from '../config';
import { headline } from '../sites';

/**
 * The foot of the setup: the button that checks the parcel, then the answer.
 * The answer stays in view while the user tries other rules.
 */
export default function RunBar({ results, status, onShowResults }) {
  const verdict = results && VERDICT_CONFIG[results.score.recommendation];
  return (
    <Box role="status" sx={{ display: 'flex', alignItems: 'center', flexShrink: 0, height: 72, px: 2.5, borderTop: '1px solid', borderColor: 'divider' }}>
      {results ? (
        <>
          <Box sx={{ flexGrow: 1, minWidth: 0 }}>
            <Typography noWrap sx={{ fontSize: 16, fontWeight: 650 }}>{headline(results)}</Typography>
            <Typography variant="caption" component="p" noWrap sx={{ fontWeight: 600, color: verdict.color }}>
              {verdict.label}, {results.score.overall} of 100
            </Typography>
          </Box>
          <Button variant="contained" onClick={onShowResults} sx={{ flexShrink: 0 }}>See results</Button>
        </>
      ) : (
        <Button
          fullWidth
          size="large"
          variant="contained"
          type="submit"
          form="zoning-form"
          aria-disabled={status !== null}
          startIcon={status && <CircularProgress size={16} color="inherit" />}
        >
          {status ?? 'Check this parcel'}
        </Button>
      )}
    </Box>
  );
}
