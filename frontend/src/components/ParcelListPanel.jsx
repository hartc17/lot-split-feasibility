import { Box, CircularProgress, IconButton, List, ListItemButton, Tooltip, Typography } from '@mui/material';
import DeleteIcon from '@mui/icons-material/DeleteOutlined';
import EditIcon from '@mui/icons-material/EditOutlined';
import { formatParcelSize, scoreColor } from '../config';

export default function ParcelListPanel({
  parcels, activeParcelId, editMode, onActivate, onEditParcel, onRemove,
}) {
  return (
    <List dense disablePadding sx={{ mb: 1 }}>
      {parcels.map((p) => {
        const isActive  = p.id === activeParcelId;
        const isEditing = isActive && editMode;
        const score     = p.results?.score?.overall ?? null;
        return (
          <ListItemButton
            key={p.id}
            selected={isActive}
            onClick={() => onActivate(p.id)}
            sx={{
              borderRadius: 1,
              border: '1px solid',
              borderColor: isActive ? 'primary.main' : 'divider',
              mb: 0.5,
              pl: 1.25,
              pr: 0.5,
              py: 0.25,
            }}
          >
            <Box sx={{ flexGrow: 1, minWidth: 0 }}>
              <Typography variant="body2" fontWeight={isActive ? 600 : 400} noWrap>{p.label}</Typography>
              <Typography variant="caption" color="text.secondary" component="p">
                {formatParcelSize(p.areaSqft)}{p.credit && ` · ${p.credit}`}
              </Typography>
            </Box>
            {score !== null && (
              <Typography variant="body2" fontWeight={700} sx={{ color: scoreColor(score), mx: 0.5 }}>
                {score}
              </Typography>
            )}
            {p.loading && <CircularProgress size={14} sx={{ mx: 0.5 }} />}
            <Tooltip title={isEditing ? 'Stop editing the shape' : 'Edit the shape'} placement="top">
              <IconButton
                size="small"
                color={isEditing ? 'primary' : 'default'}
                onClick={(e) => { e.stopPropagation(); onEditParcel(p.id); }}
              >
                <EditIcon sx={{ fontSize: 18 }} />
              </IconButton>
            </Tooltip>
            <Tooltip title="Remove parcel" placement="top">
              <IconButton size="small" onClick={(e) => { e.stopPropagation(); onRemove(p.id); }}>
                <DeleteIcon sx={{ fontSize: 18 }} />
              </IconButton>
            </Tooltip>
          </ListItemButton>
        );
      })}
    </List>
  );
}
