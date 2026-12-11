import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert, Box, Button, Card, CardContent, Chip, Dialog, DialogActions, DialogContent,
  DialogTitle, FormControl, Grid, InputLabel, MenuItem, Select, Stack, TextField,
  ToggleButton, ToggleButtonGroup, Tooltip, Typography,
} from '@mui/material';
import AddAlertRoundedIcon from '@mui/icons-material/AddAlertRounded';
import BuildCircleRoundedIcon from '@mui/icons-material/BuildCircleRounded';
import WarningAmberRoundedIcon from '@mui/icons-material/WarningAmberRounded';
import CheckCircleRoundedIcon from '@mui/icons-material/CheckCircleRounded';
import AccessTimeRoundedIcon from '@mui/icons-material/AccessTimeRounded';
import PersonRoundedIcon from '@mui/icons-material/PersonRounded';
import { api } from '../app/apiClient';
import { useAppSelector } from '../app/hooks';
import { PageHeader } from '../components/PageHeader';
import { StatusChip } from '../components/StatusChip';
import { ErrorState, LoadingState } from '../components/feedback';
import type { MaintenanceTicket, Station } from '../types/domain';

const priorityOrder: Record<string, number> = { CRITICAL: 0, HIGH: 1, MEDIUM: 2, LOW: 3 };
const priorityColor: Record<string, { bg: string; color: string; border: string }> = {
  CRITICAL: { bg: '#FDE8E7', color: '#B53028', border: '#F5BABA' },
  HIGH: { bg: '#FFF0E0', color: '#A86020', border: '#F5D4A8' },
  MEDIUM: { bg: '#FFF8E5', color: '#8A6A10', border: '#EDD98A' },
  LOW: { bg: '#F3F9F5', color: '#3B6E52', border: '#C0DBCA' },
};

function DowntimeBadge({ openedAt, status }: { openedAt: string; status: string }) {
  if (status === 'RESOLVED') return null;
  const mins = Math.floor((Date.now() - new Date(openedAt).getTime()) / 60_000);
  const hours = Math.floor(mins / 60);
  const label = hours >= 1 ? `${hours}h ${mins % 60}m downtime` : `${mins}m downtime`;
  const urgent = hours >= 4;
  return (
    <Chip
      size="small"
      icon={<AccessTimeRoundedIcon sx={{ fontSize: '12px !important' }} />}
      label={label}
      sx={{ bgcolor: urgent ? '#FDE8E7' : '#FFF5DA', color: urgent ? '#B53028' : '#9A6210', fontWeight: 800, fontSize: 9.5, height: 20 }}
    />
  );
}

export function MaintenancePage() {
  const user = useAppSelector((s) => s.auth.user)!;
  const canReport = ['EV_OWNER', 'STATION_OPERATOR', 'ADMIN'].includes(user.roleCode);
  const canAssign = ['ADMIN', 'STATION_OPERATOR'].includes(user.roleCode);
  const technician = user.roleCode === 'MAINTENANCE_TECHNICIAN';
  const qc = useQueryClient();

  const tickets = useQuery({ queryKey: ['maintenance'], queryFn: async () => (await api.get<MaintenanceTicket[]>('/maintenance')).data, refetchInterval: 30_000 });
  const stations = useQuery({ queryKey: ['stations'], queryFn: async () => (await api.get<Station[]>('/stations')).data, enabled: canReport });
  const technicians = useQuery({ queryKey: ['technicians'], queryFn: async () => (await api.get('/maintenance/technicians')).data, enabled: canAssign });

  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ chargerId: '', description: '', priority: 'MEDIUM' });
  const [assignments, setAssignments] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [priorityFilter, setPriorityFilter] = useState<string>('ALL');

  const create = useMutation({
    mutationFn: () => api.post('/maintenance', form),
    onSuccess: () => { setOpen(false); setNotice('Fault ticket created and charger marked faulty.'); qc.invalidateQueries({ queryKey: ['maintenance'] }); qc.invalidateQueries({ queryKey: ['stations'] }); },
  });
  const assign = useMutation({
    mutationFn: ({ id, technicianId }: { id: string; technicianId: string }) => api.patch(`/maintenance/${id}/assign`, { technicianId }),
    onSuccess: () => { setNotice('Technician assigned. Ticket moved to In Progress.'); qc.invalidateQueries({ queryKey: ['maintenance'] }); },
  });
  const changeStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) => api.patch(`/maintenance/${id}/status`, { status }),
    onSuccess: () => { setNotice('Maintenance status updated. Resolved chargers are reactivated after all open tickets are closed.'); qc.invalidateQueries({ queryKey: ['maintenance'] }); qc.invalidateQueries({ queryKey: ['stations'] }); },
  });

  // useMemo must be called before any early return (Rules of Hooks)
  const rows = tickets.data || [];
  const chargers = (stations.data || []).flatMap((s) =>
    s.chargers.map((c) => ({
      ...c,
      stationName: s.name,
      stationAddress: [s.address, s.city, s.state].filter(Boolean).join(', '),
    })),
  );
  const selectedCharger = chargers.find((c) => c.id === form.chargerId);

  const filtered = useMemo(() => {
    let result = rows;
    if (statusFilter !== 'ALL') result = result.filter((t) => t.status === statusFilter);
    if (priorityFilter !== 'ALL') result = result.filter((t) => t.priority === priorityFilter);
    return [...result].sort((a, b) => (priorityOrder[a.priority] ?? 9) - (priorityOrder[b.priority] ?? 9));
  }, [rows, statusFilter, priorityFilter]);

  if (tickets.isLoading || (canReport && stations.isLoading) || (canAssign && technicians.isLoading)) return <LoadingState />;
  if (tickets.isError) return <ErrorState error={tickets.error} />;

  const counts = {
    OPEN: rows.filter((t) => t.status === 'OPEN').length,
    IN_PROGRESS: rows.filter((t) => t.status === 'IN_PROGRESS').length,
    RESOLVED: rows.filter((t) => t.status === 'RESOLVED').length,
    CRITICAL: rows.filter((t) => t.priority === 'CRITICAL' && t.status !== 'RESOLVED').length,
  };

  return (
    <>
      <PageHeader
        eyebrow="ASSET RELIABILITY"
        title="Maintenance desk"
        description="Report charger faults, assign technicians and track repairs through resolution."
        actionLabel={canReport ? 'Report a fault' : undefined}
        onAction={() => setOpen(true)}
        actionIcon={<AddAlertRoundedIcon />}
      />

      {notice && <Alert severity="success" onClose={() => setNotice('')} sx={{ mb: 2 }}>{notice}</Alert>}
      {(create.isError || assign.isError || changeStatus.isError) && (
        <ErrorState error={create.error || assign.error || changeStatus.error} />
      )}

      {counts.CRITICAL > 0 && (
        <Alert severity="error" sx={{ mb: 2 }}>
          <strong>{counts.CRITICAL} critical fault{counts.CRITICAL > 1 ? 's' : ''}</strong> require immediate attention. Chargers are out of service until resolved.
        </Alert>
      )}

      {/* Summary stat cards */}
      <Grid container spacing={1.6} sx={{ mb: 2.3 }}>
        {[
          { label: 'Open', count: counts.OPEN, icon: <WarningAmberRoundedIcon fontSize="small" />, bg: '#FFF5DA', color: '#B7791F', key: 'OPEN' },
          { label: 'In Progress', count: counts.IN_PROGRESS, icon: <BuildCircleRoundedIcon fontSize="small" />, bg: '#E5F1FF', color: '#3265A8', key: 'IN_PROGRESS' },
          { label: 'Resolved', count: counts.RESOLVED, icon: <CheckCircleRoundedIcon fontSize="small" />, bg: '#E8F5EC', color: '#176B4F', key: 'RESOLVED' },
          { label: 'Critical open', count: counts.CRITICAL, icon: <AddAlertRoundedIcon fontSize="small" />, bg: '#FDE8E7', color: '#B53028', key: 'CRITICAL_OPEN' },
        ].map((s) => (
          <Grid size={{ xs: 6, sm: 3 }} key={s.key}>
            <Card>
              <CardContent sx={{ py: 1.8 }}>
                <Stack direction="row" spacing={1} alignItems="center">
                  <Box sx={{ width: 34, height: 34, borderRadius: 2, bgcolor: s.bg, color: s.color, display: 'grid', placeItems: 'center' }}>{s.icon}</Box>
                  <Box><Typography variant="caption" color="text.secondary">{s.label}</Typography><Typography variant="h5" fontWeight={850} color={s.color}>{s.count}</Typography></Box>
                </Stack>
              </CardContent>
            </Card>
          </Grid>
        ))}
      </Grid>

      {/* Filters */}
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} alignItems={{ sm: 'center' }} sx={{ mb: 2 }}>
        <ToggleButtonGroup size="small" value={statusFilter} exclusive onChange={(_, v) => v && setStatusFilter(v)}>
          <ToggleButton value="ALL">All</ToggleButton>
          <ToggleButton value="OPEN">Open</ToggleButton>
          <ToggleButton value="IN_PROGRESS">In Progress</ToggleButton>
          <ToggleButton value="RESOLVED">Resolved</ToggleButton>
        </ToggleButtonGroup>
        <ToggleButtonGroup size="small" value={priorityFilter} exclusive onChange={(_, v) => v && setPriorityFilter(v)}>
          <ToggleButton value="ALL">All priority</ToggleButton>
          <ToggleButton value="CRITICAL">Critical</ToggleButton>
          <ToggleButton value="HIGH">High</ToggleButton>
          <ToggleButton value="MEDIUM">Medium</ToggleButton>
          <ToggleButton value="LOW">Low</ToggleButton>
        </ToggleButtonGroup>
        <Typography variant="caption" color="text.secondary" sx={{ ml: 'auto !important' }}>
          Showing {filtered.length} of {rows.length} tickets · sorted by priority
        </Typography>
      </Stack>

      <Stack spacing={1.5}>
        {filtered.map((ticket) => {
          const pc = priorityColor[ticket.priority] || priorityColor.LOW;
          return (
            <Card key={ticket.id} sx={{ border: `1px solid ${pc.border}`, bgcolor: ticket.status === 'RESOLVED' ? '#FAFCFA' : pc.bg }}>
              <CardContent sx={{ p: 2.5 }}>
                <Stack direction={{ xs: 'column', lg: 'row' }} alignItems={{ lg: 'center' }} spacing={2}>
                  <Box sx={{ width: 46, height: 46, borderRadius: 2.5, bgcolor: pc.bg, color: pc.color, display: 'grid', placeItems: 'center', flexShrink: 0, border: `1px solid ${pc.border}` }}>
                    <BuildCircleRoundedIcon />
                  </Box>
                  <Box sx={{ flex: 1 }}>
                    <Stack direction="row" spacing={1} flexWrap="wrap" alignItems="center">
                      <Typography fontWeight={900}>{ticket.ticketNo}</Typography>
                      <StatusChip status={ticket.status} />
                      <Chip size="small" label={ticket.priority} sx={{ bgcolor: pc.bg, color: pc.color, border: `1px solid ${pc.border}`, fontWeight: 850, fontSize: 9.5, height: 22 }} />
                      <DowntimeBadge openedAt={ticket.openedAt} status={ticket.status} />
                    </Stack>
                    <Typography variant="body2" color="text.secondary" sx={{ mt: .3 }}>
                      {ticket.charger.station?.name} · {ticket.charger.chargerCode} · Reported by {ticket.reportedBy.name}
                    </Typography>
                    <Typography variant="body2" sx={{ mt: .5 }}>{ticket.description}</Typography>
                    <Stack direction="row" spacing={1.5} sx={{ mt: .5 }} flexWrap="wrap">
                      <Typography variant="caption" color="text.secondary">
                        Opened {new Date(ticket.openedAt).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' })}
                      </Typography>
                      {ticket.assignedTo && (
                        <Stack direction="row" spacing={.5} alignItems="center">
                          <PersonRoundedIcon sx={{ fontSize: 12, color: 'text.disabled' }} />
                          <Typography variant="caption" color="text.secondary">{ticket.assignedTo.name}</Typography>
                        </Stack>
                      )}
                      {!ticket.assignedTo && ticket.status !== 'RESOLVED' && (
                        <Typography variant="caption" color="warning.main" fontWeight={700}>Unassigned</Typography>
                      )}
                    </Stack>
                  </Box>

                  {/* Assignment */}
                  {canAssign && ticket.status !== 'RESOLVED' && (
                    <Stack direction="row" spacing={1} alignItems="center" flexShrink={0}>
                      <FormControl size="small" sx={{ minWidth: 190 }}>
                        <InputLabel>Assign technician</InputLabel>
                        <Select
                          label="Assign technician"
                          value={assignments[ticket.id] || ticket.assignedTo?.id || ''}
                          onChange={(e) => setAssignments({ ...assignments, [ticket.id]: e.target.value })}
                        >
                          {(technicians.data || []).map((t: any) => (
                            <MenuItem key={t.id} value={t.id}>{t.name}</MenuItem>
                          ))}
                        </Select>
                      </FormControl>
                      <Tooltip title="Assign and move to In Progress">
                        <span>
                          <Button
                            size="small"
                            variant="outlined"
                            disabled={!assignments[ticket.id] || assign.isPending}
                            onClick={() => assign.mutate({ id: ticket.id, technicianId: assignments[ticket.id] })}
                          >
                            Assign
                          </Button>
                        </span>
                      </Tooltip>
                    </Stack>
                  )}

                  {/* Status update */}
                  {(technician || canAssign) && ticket.status !== 'RESOLVED' && (
                    <FormControl size="small" sx={{ minWidth: 150, flexShrink: 0 }}>
                      <InputLabel>Update status</InputLabel>
                      <Select
                        label="Update status"
                        value={ticket.status}
                        onChange={(e) => changeStatus.mutate({ id: ticket.id, status: e.target.value })}
                      >
                        <MenuItem value="OPEN">Open</MenuItem>
                        <MenuItem value="IN_PROGRESS">In Progress</MenuItem>
                        <MenuItem value="RESOLVED">Resolved</MenuItem>
                      </Select>
                    </FormControl>
                  )}
                </Stack>
              </CardContent>
            </Card>
          );
        })}
      </Stack>

      {!filtered.length && (
        <Card>
          <CardContent sx={{ py: 6, textAlign: 'center' }}>
            <CheckCircleRoundedIcon color="disabled" sx={{ fontSize: 42 }} />
            <Typography fontWeight={800} sx={{ mt: 1 }}>No maintenance tickets</Typography>
            <Typography color="text.secondary" variant="body2">
              {statusFilter !== 'ALL' || priorityFilter !== 'ALL'
                ? 'No tickets match the current filters.'
                : 'All reported charger assets are currently clear.'}
            </Typography>
          </CardContent>
        </Card>
      )}

      {/* Report fault dialog */}
      <Dialog open={open} onClose={() => setOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Report charger fault</DialogTitle>
        <DialogContent>
          <Stack spacing={1.5} sx={{ pt: 1 }}>
            <TextField select label="Charger" value={form.chargerId} onChange={(e) => setForm({ ...form, chargerId: e.target.value })}>
              {chargers.map((c) => (
                <MenuItem value={c.id} key={c.id}>
                  {c.stationName} · {c.chargerCode} · {c.connectorType} · {c.status}
                </MenuItem>
              ))}
            </TextField>
            <TextField
              label="Address"
              value={selectedCharger?.stationAddress || ''}
              placeholder="Select a charger to view station address"
              InputProps={{ readOnly: true }}
            />
            <TextField select label="Priority" value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>
              <MenuItem value="LOW">Low — minor degradation, charger operational</MenuItem>
              <MenuItem value="MEDIUM">Medium — partial failure, needs scheduling</MenuItem>
              <MenuItem value="HIGH">High — out of service, urgent repair needed</MenuItem>
              <MenuItem value="CRITICAL">Critical — safety concern or complete failure</MenuItem>
            </TextField>
            <TextField
              label="Fault description"
              multiline
              minRows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              helperText="Describe the fault clearly. Include any error codes or observed symptoms."
            />
            <Alert severity="warning">
              Reporting a fault will immediately mark the charger as <strong>FAULTY</strong> and prevent new bookings. Existing active sessions are not affected.
            </Alert>
          </Stack>
        </DialogContent>
        <DialogActions sx={{ p: 2 }}>
          <Button color="inherit" onClick={() => setOpen(false)}>Cancel</Button>
          <Button
            variant="contained"
            color="error"
            onClick={() => create.mutate()}
            disabled={!form.chargerId || form.description.trim().length < 8 || create.isPending}
          >
            {create.isPending ? 'Creating…' : 'Create fault ticket'}
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
