import { Box, Button, IconButton, Tooltip, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import GitHubIcon from '@mui/icons-material/GitHub';
import Logo from './Logo';
import { NEXT_PARCEL_HASH, REPO_URL, SITES_HASH } from '../config';

const HOME_SX = {
  display: 'flex', alignItems: 'center', gap: 1.25, flexShrink: 0,
  color: 'inherit', textDecoration: 'none', fontSize: 16, fontWeight: 600, whiteSpace: 'nowrap',
};

/**
 * The bar across every page. Its left end is the only way back to the sites table.
 *
 * `trail` is the page inside "Sites": the name of the open site, usually with its menu.
 */
export default function Header({ trail, showNew = true }) {
  return (
    <Box
      component="header"
      sx={{
        display: 'flex', alignItems: 'center', gap: 1.25, flexShrink: 0,
        height: 56, px: 2, bgcolor: 'primary.main', color: 'primary.contrastText',
        '& :focus-visible': { outlineColor: 'currentColor' },
      }}
    >
      <Box component="a" href={`/${SITES_HASH}`} sx={{ ...HOME_SX, '&:hover .home-label': { textDecoration: 'underline', textUnderlineOffset: 4 } }}>
        <Logo />
        <span className="home-label">{trail ? 'Sites' : 'Lot Split Feasibility'}</span>
      </Box>
      {trail && (
        <>
          <Typography component="span" aria-hidden sx={{ fontSize: 17, mr: -0.75, opacity: 0.5 }}>/</Typography>
          <Box sx={{ minWidth: 0, display: 'flex' }}>{trail}</Box>
        </>
      )}
      <Box sx={{ ml: 'auto', display: 'flex', alignItems: 'center', gap: 1, flexShrink: 0 }}>
        <Tooltip title="Source on GitHub">
          <IconButton href={REPO_URL} target="_blank" rel="noopener" color="inherit" size="small" aria-label="Source on GitHub" sx={{ display: { xs: trail ? 'none' : 'inline-flex', sm: 'inline-flex' } }}>
            <GitHubIcon fontSize="small" />
          </IconButton>
        </Tooltip>
        {showNew && (
          <Button variant="contained" href={`/${NEXT_PARCEL_HASH}`} aria-label="New site" sx={{ minWidth: 0, px: { xs: 1, sm: 1.75 }, '&, &:hover': { bgcolor: 'background.paper', color: 'primary.main' } }}>
            <AddIcon sx={{ fontSize: 20 }} />
            <Box component="span" sx={{ ml: 0.5, display: { xs: 'none', sm: 'inline' } }}>New site</Box>
          </Button>
        )}
      </Box>
    </Box>
  );
}
