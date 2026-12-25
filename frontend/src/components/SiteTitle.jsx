import { useState } from 'react';
import { ButtonBase, Typography } from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import SiteMenu from './SiteMenu';

/** The open site's name in the header. Clicking it opens the site's menu. */
export default function SiteTitle({ site, onEditDetails, onRemove }) {
  const [anchorEl, setAnchorEl] = useState(null);
  return (
    <>
      <ButtonBase
        onClick={(e) => setAnchorEl(e.currentTarget)}
        aria-haspopup="menu"
        aria-label={`Actions for ${site.label}`}
        sx={{ minWidth: 0, px: 0.75, py: 0.5, borderRadius: 1, '&:hover': { bgcolor: 'rgba(255,255,255,0.12)' } }}
      >
        <Typography component="h1" noWrap title={site.label} sx={{ fontSize: 16, fontWeight: 600 }}>{site.label}</Typography>
        <ExpandMoreIcon sx={{ fontSize: 20, ml: 0.25 }} />
      </ButtonBase>
      <SiteMenu site={site} anchorEl={anchorEl} onClose={() => setAnchorEl(null)} onEditDetails={onEditDetails} onRemove={onRemove} />
    </>
  );
}
