import { Chip } from '@mui/material';
const styles: Record<string, { color: 'success'|'warning'|'error'|'info'|'default'; variant?: 'filled'|'outlined' }> = {
  AVAILABLE: { color: 'success' }, RESERVED: { color: 'warning' }, CHARGING: { color: 'info' },
  FAULTY: { color: 'error' }, UNDER_MAINTENANCE: { color: 'error', variant: 'outlined' },
  CONFIRMED: { color: 'success' }, CANCELLED: { color: 'default' }, NO_SHOW: { color: 'warning' }, COMPLETED: { color: 'info' },
  OPEN: { color: 'error' }, IN_PROGRESS: { color: 'warning' }, RESOLVED: { color: 'success' }, PAID: { color: 'success' }, UNPAID: { color: 'warning' },
};
export function StatusChip({ status }: { status: string }) {
  const style = styles[status] || { color: 'default' as const };
  return <Chip size="small" label={status.replaceAll('_', ' ')} color={style.color} variant={style.variant || 'filled'} sx={{ fontWeight: 800, letterSpacing: '.02em' }} />;
}
