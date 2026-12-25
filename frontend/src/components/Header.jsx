import { Box, Button, Typography } from '@mui/material';
import GitHubIcon from '@mui/icons-material/GitHub';
import { REPO_URL } from '../config';

function Logo() {
  return (
    <svg width="28" height="28" viewBox="0 0 32 32" aria-hidden="true">
      <path d="M4 7l11-3v24H4z" fill="#7c3aed" />
      <path d="M17 4l11 3v21H17z" fill="#d97706" />
    </svg>
  );
}

export default function Header() {
  return (
    <Box
      component="header"
      sx={{
        display: 'flex', alignItems: 'center', gap: 1.25, flexShrink: 0,
        height: 56, px: 2, bgcolor: 'background.paper',
        borderBottom: '1px solid', borderColor: 'divider',
      }}
    >
      <Typography component="a" href="/#new" sx={{ display: 'flex', alignItems: 'center', gap: 1.25, color: 'inherit', textDecoration: 'none', fontSize: 16, fontWeight: 700, letterSpacing: '-0.01em', whiteSpace: 'nowrap' }}>
        <Logo />
        Lot Split Feasibility
      </Typography>
      <Typography
        component="span"
        variant="body2"
        color="text.secondary"
        noWrap
        sx={{ ml: 1, display: { xs: 'none', md: 'block' } }}
      >
        Screen a parcel against zoning rules, buildings and flood zones
      </Typography>
      <Button href="/#sites" sx={{ ml: 'auto', flexShrink: 0 }}>Sites</Button>
      <Button
        href={REPO_URL}
        target="_blank"
        rel="noopener"
        color="inherit"
        aria-label="Source on GitHub"
        sx={{ flexShrink: 0, minWidth: 0 }}
      >
        <GitHubIcon fontSize="small" />
        <Box component="span" sx={{ ml: 1, display: { xs: 'none', sm: 'inline' } }}>Source</Box>
      </Button>
    </Box>
  );
}
