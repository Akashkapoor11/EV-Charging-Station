import { Box, Button, Stack, Typography } from '@mui/material';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import ArrowForwardRoundedIcon from '@mui/icons-material/ArrowForwardRounded';

export function PageHeader({ eyebrow, title, description, actionLabel, onAction, actionIcon }: {
  eyebrow?: string; title: string; description?: string; actionLabel?: string; onAction?: () => void; actionIcon?: React.ReactNode;
}) {
  return (
    <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ xs: 'stretch', sm: 'flex-end' }} spacing={2} sx={{ mb: 3.1 }}>
      <Box sx={{ minWidth: 0 }}>
        {eyebrow && <Typography className="gh-eyebrow" sx={{ mb: .65 }}>{eyebrow}</Typography>}
        <Typography variant="h4" sx={{ fontSize: { xs: 25, md: 31 }, color: '#18372A' }}>{title}</Typography>
        {description && <Typography color="text.secondary" sx={{ mt: .7, maxWidth: 760, fontSize: 13, lineHeight: 1.65 }}>{description}</Typography>}
      </Box>
      {actionLabel && <Button variant="contained" onClick={onAction} endIcon={actionIcon ? undefined : <ArrowForwardRoundedIcon />} startIcon={actionIcon || <AddRoundedIcon />} sx={{ flexShrink: 0, alignSelf: { xs: 'flex-start', sm: 'auto' } }}>{actionLabel}</Button>}
    </Stack>
  );
}
