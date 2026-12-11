import { Alert, Box, CircularProgress, Typography } from '@mui/material';

export function LoadingState({ label = 'Loading data…' }: { label?: string }) {
  return <Box sx={{ py: 7, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 1.5 }}><CircularProgress size={22} /><Typography color="text.secondary">{label}</Typography></Box>;
}
export function ErrorState({ error }: { error: unknown }) {
  const message = (error as any)?.response?.data?.message || (error as Error)?.message || 'Something went wrong';
  return <Alert severity="error" sx={{ my: 2 }}>{Array.isArray(message) ? message.join(', ') : message}</Alert>;
}
export function EmptyState({ title, description }: { title: string; description?: string }) {
  return <Box sx={{ py: 5, textAlign: 'center' }}><Typography fontWeight={800}>{title}</Typography><Typography color="text.secondary" variant="body2">{description || 'There is no data to display yet.'}</Typography></Box>;
}
