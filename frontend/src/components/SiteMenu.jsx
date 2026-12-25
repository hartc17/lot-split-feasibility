import { ListItemText, Menu, MenuItem } from '@mui/material';

/** What can be done with a site, from its row in the table or its name in the header. */
export default function SiteMenu({ site, anchorEl, onClose, onEditDetails, onRemove }) {
  const run = (action) => () => { onClose(); action(site); };
  return (
    <Menu anchorEl={anchorEl} open={anchorEl !== null} onClose={onClose} MenuListProps={{ dense: true }}>
      <MenuItem onClick={run(onEditDetails)}><ListItemText>Name and notes</ListItemText></MenuItem>
      {site?.reportId && (
        <MenuItem component="a" href={`/r/${site.reportId}`} target="_blank" onClick={onClose}>
          <ListItemText>Open shared report</ListItemText>
        </MenuItem>
      )}
      <MenuItem onClick={run(onRemove)}><ListItemText>Remove</ListItemText></MenuItem>
    </Menu>
  );
}
