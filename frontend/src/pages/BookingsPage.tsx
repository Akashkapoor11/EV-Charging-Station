import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert, Box, Button, Card, CardContent, Chip, Dialog, DialogActions, DialogContent,
  DialogTitle, Grid, MenuItem, Stack, TextField, Tooltip, Typography,
} from '@mui/material';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import EventAvailableRoundedIcon from '@mui/icons-material/EventAvailableRounded';
import ScheduleRoundedIcon from '@mui/icons-material/ScheduleRounded';
import CancelRoundedIcon from '@mui/icons-material/CancelRounded';
import EditCalendarRoundedIcon from '@mui/icons-material/EditCalendarRounded';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import { api } from '../app/apiClient';
import { useAppSelector } from '../app/hooks';
import { PageHeader } from '../components/PageHeader';
import { StatusChip } from '../components/StatusChip';
import { ErrorState, LoadingState } from '../components/feedback';
import type { Booking, Station, Vehicle } from '../types/domain';
import { countUpcomingConfirmedBookings, isChargerSelectableForBooking } from '../utils/bookingDisplay';

function localInput(value: Date) {
  const offset = value.getTimezoneOffset();
  return new Date(value.getTime() - offset * 60_000).toISOString().slice(0, 16);
}

const dateTime = (value: string) =>
  new Date(value).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });

const relativeTime = (value: string) => {
  const diff = new Date(value).getTime() - Date.now();
  const abs = Math.abs(diff);
  if (abs < 60_000) return 'just now';
  if (abs < 3_600_000) return `${Math.round(abs / 60_000)}m ${diff > 0 ? 'away' : 'ago'}`;
  if (abs < 86_400_000) return `${Math.round(abs / 3_600_000)}h ${diff > 0 ? 'away' : 'ago'}`;
  return `${Math.round(abs / 86_400_000)}d ${diff > 0 ? 'away' : 'ago'}`;
};

const slotDuration = (startAt: string, endAt: string) => {
  const mins = Math.round((new Date(endAt).getTime() - new Date(startAt).getTime()) / 60_000);
  return `${Math.floor(mins / 60)}h ${mins % 60}m`;
};

const statusColor: Record<string, { bg: string; border: string }> = {
  CONFIRMED: { bg: '#E8F5EC', border: '#C3E0CB' },
  CANCELLED: { bg: '#F7F5F3', border: '#E0DAD5' },
  NO_SHOW: { bg: '#FFF8E8', border: '#EDD99A' },
  COMPLETED: { bg: '#E8F0FA', border: '#BAD0EE' },
};

export function BookingsPage() {
  const user = useAppSelector((s) => s.auth.user)!;
  const owner = user.roleCode === 'EV_OWNER';
  const qc = useQueryClient();

  const bookings = useQuery({ queryKey: ['bookings'], queryFn: async () => (await api.get<Booking[]>('/bookings')).data, refetchInterval: 30_000 });
  const stations = useQuery({ queryKey: ['stations'], queryFn: async () => (await api.get<Station[]>('/stations')).data });
  const vehicles = useQuery({ queryKey: ['vehicles'], queryFn: async () => (await api.get<Vehicle[]>('/vehicles')).data, enabled: owner });

  const [open, setOpen] = useState(false);
  const [rescheduleId, setRescheduleId] = useState<string | null>(null);
  const [cancelConfirm, setCancelConfirm] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState('');
  const [form, setForm] = useState({
    vehicleId: '',
    stationId: '',
    chargerId: '',
    startAt: localInput(new Date(Date.now() + 60 * 60_000)),
    endAt: localInput(new Date(Date.now() + 90 * 60_000)),
  });
  const [reschedule, setReschedule] = useState({ startAt: '', endAt: '' });
  const [notice, setNotice] = useState('');

  const selectedStation = useMemo(() => stations.data?.find((x) => x.id === form.stationId), [stations.data, form.stationId]);
  const selectedVehicle = useMemo(() => vehicles.data?.find((x) => x.id === form.vehicleId), [vehicles.data, form.vehicleId]);

  const compatibleChargers = useMemo(
    () => (selectedStation?.chargers || []).filter(
      (c) => isChargerSelectableForBooking(c) && selectedVehicle && c.connectorType.toLowerCase() === selectedVehicle.connectorType.toLowerCase()
    ),
    [selectedStation, selectedVehicle]
  );

  const create = useMutation({
    mutationFn: () => api.post('/bookings', {
      vehicleId: form.vehicleId,
      chargerId: form.chargerId,
      startAt: new Date(form.startAt).toISOString(),
      endAt: new Date(form.endAt).toISOString(),
    }),
    onSuccess: () => {
      setOpen(false);
      setNotice('Slot reserved. Your booking reference is shown in the list.');
      qc.invalidateQueries({ queryKey: ['bookings'] });
      qc.invalidateQueries({ queryKey: ['stations'] });
    },
  });
  const cancel = useMutation({
    mutationFn: (id: string) => api.patch(`/bookings/${id}/cancel`),
    onSuccess: () => {
      setCancelConfirm(null);
      setNotice('Booking cancelled and the slot released.');
      qc.invalidateQueries({ queryKey: ['bookings'] });
      qc.invalidateQueries({ queryKey: ['stations'] });
    },
  });
  const update = useMutation({
    mutationFn: () => api.patch(`/bookings/${rescheduleId}/reschedule`, {
      startAt: new Date(reschedule.startAt).toISOString(),
      endAt: new Date(reschedule.endAt).toISOString(),
    }),
    onSuccess: () => {
      setRescheduleId(null);
      setNotice('Booking rescheduled successfully.');
      qc.invalidateQueries({ queryKey: ['bookings'] });
    },
  });

  if (bookings.isLoading || stations.isLoading || (owner && vehicles.isLoading)) return <LoadingState />;
  if (bookings.isError) return <ErrorState error={bookings.error} />;

  const rows = bookings.data || [];
  const upcomingCount = countUpcomingConfirmedBookings(rows);
  const filtered = statusFilter ? rows.filter((b) => b.status === statusFilter) : rows;

  const stats = {
    CONFIRMED: rows.filter((x) => x.status === 'CONFIRMED').length,
    COMPLETED: rows.filter((x) => x.status === 'COMPLETED').length,
    NO_SHOW: rows.filter((x) => x.status === 'NO_SHOW').length,
    CANCELLED: rows.filter((x) => x.status === 'CANCELLED').length,
  };

  return (
    <>
      <PageHeader
        eyebrow="RESERVATION ENGINE"
        title="Slot bookings"
        description="Reserve compatible chargers with overlap detection, upcoming-booking limits and automatic no-show release."
        actionLabel={owner ? 'Book a slot' : undefined}
        onAction={() => setOpen(true)}
        actionIcon={<AddRoundedIcon />}
      />

      {notice && <Alert severity="success" onClose={() => setNotice('')} sx={{ mb: 2 }}>{notice}</Alert>}
      {(create.isError || cancel.isError || update.isError) && (
        <ErrorState error={create.error || cancel.error || update.error} />
      )}

      {owner && (
        <Alert severity={upcomingCount >= 2 ? 'warning' : 'info'} sx={{ mb: 2 }}>
          You have <strong>{upcomingCount} of 2</strong> permitted upcoming bookings.{upcomingCount >= 2 ? ' Cancel or complete an existing booking to reserve another slot.' : ' A third confirmed upcoming reservation is blocked by the API.'}
        </Alert>
      )}

      {/* Status filter chips + stat cards */}
      <Grid container spacing={1.5} sx={{ mb: 2 }}>
        {[
          { key: '', label: 'All', count: rows.length, bg: '#F3F6F3', color: '#1C3B2B' },
          { key: 'CONFIRMED', label: 'Confirmed', count: stats.CONFIRMED, bg: '#E8F5EC', color: '#176B4F' },
          { key: 'COMPLETED', label: 'Completed', count: stats.COMPLETED, bg: '#E8F0FA', color: '#3977A8' },
          { key: 'NO_SHOW', label: 'No-show', count: stats.NO_SHOW, bg: '#FFF5DA', color: '#B7791F' },
          { key: 'CANCELLED', label: 'Cancelled', count: stats.CANCELLED, bg: '#F5F3F1', color: '#7B756D' },
        ].map((s) => (
          <Grid size={{ xs: 6, sm: 'auto' }} key={s.key}>
            <Card
              onClick={() => setStatusFilter(s.key)}
              sx={{
                cursor: 'pointer',
                border: statusFilter === s.key ? `2px solid ${s.color}` : '1px solid #E5ECE7',
                bgcolor: statusFilter === s.key ? s.bg : '#fff',
                transition: 'all .15s ease',
                '&:hover': { borderColor: s.color, bgcolor: s.bg },
              }}
            >
              <CardContent sx={{ py: 1.4, px: 2 }}>
                <Typography variant="caption" color="text.secondary">{s.label}</Typography>
                <Typography variant="h5" fontWeight={850} color={s.color}>{s.count}</Typography>
              </CardContent>
            </Card>
          </Grid>
        ))}
      </Grid>

      {/* Booking list */}
      <Stack spacing={1.5}>
        {filtered.map((booking) => {
          const sc = statusColor[booking.status] || { bg: '#F7F9F7', border: '#E5ECE7' };
          const isFuture = new Date(booking.startAt) > new Date();
          const duration = slotDuration(booking.startAt, booking.endAt);
          return (
            <Card key={booking.id} sx={{ bgcolor: sc.bg, border: `1px solid ${sc.border}`, '&:hover': { borderColor: '#B8CFB8' } }}>
              <CardContent sx={{ p: 2.3 }}>
                <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} alignItems={{ md: 'center' }}>
                  <Box sx={{ width: 45, height: 45, borderRadius: 2.5, display: 'grid', placeItems: 'center', bgcolor: '#fff', color: 'primary.main', border: `1px solid ${sc.border}` }}>
                    <EventAvailableRoundedIcon />
                  </Box>
                  <Box sx={{ flex: 1 }}>
                    <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
                      <Typography fontWeight={900}>{booking.station.name}</Typography>
                      <StatusChip status={booking.status} />
                      {booking.status === 'CONFIRMED' && isFuture && (
                        <Chip
                          size="small"
                          icon={<ScheduleRoundedIcon sx={{ fontSize: '12px !important' }} />}
                          label={relativeTime(booking.startAt)}
                          sx={{ bgcolor: '#fff', fontSize: 9.5, height: 22, fontWeight: 800 }}
                        />
                      )}
                    </Stack>
                    <Typography color="text.secondary" variant="body2">
                      {booking.station.city} · {booking.charger.chargerCode} · {booking.charger.connectorType} · {booking.charger.powerKw} kW
                    </Typography>
                    <Stack direction="row" spacing={1.5} alignItems="center" sx={{ mt: .3 }} flexWrap="wrap">
                      <Typography color="text.secondary" variant="caption">
                        {booking.vehicle.registrationNo}
                      </Typography>
                      <Typography color="text.secondary" variant="caption">·</Typography>
                      <Typography color="text.secondary" variant="caption">
                        {dateTime(booking.startAt)} – {new Date(booking.endAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                      </Typography>
                      <Chip size="small" label={duration} sx={{ height: 18, fontSize: 9, bgcolor: '#fff' }} />
                    </Stack>
                  </Box>
                  <Box sx={{ minWidth: { md: 170 } }}>
                    <Typography variant="caption" color="text.secondary">BOOKING REFERENCE</Typography>
                    <Typography fontWeight={900} fontFamily="monospace" fontSize={13}>{booking.bookingRef}</Typography>
                    {booking.session?.invoice && (
                      <Tooltip title={`Invoice: ${booking.session.invoice.invoiceNumber}`}>
                        <Chip size="small" label={`Invoice · ${booking.session.invoice.paymentStatus}`} sx={{ mt: .5, fontSize: 9, height: 18 }} />
                      </Tooltip>
                    )}
                  </Box>
                  {booking.status === 'CONFIRMED' && isFuture && (
                    <Stack direction="row" spacing={1}>
                      <Tooltip title="Reschedule booking">
                        <Button
                          size="small"
                          variant="outlined"
                          startIcon={<EditCalendarRoundedIcon />}
                          onClick={() => { setRescheduleId(booking.id); setReschedule({ startAt: localInput(new Date(booking.startAt)), endAt: localInput(new Date(booking.endAt)) }); }}
                        >
                          Reschedule
                        </Button>
                      </Tooltip>
                      <Tooltip title="Cancel and release this slot">
                        <Button
                          size="small"
                          color="error"
                          startIcon={<CancelRoundedIcon />}
                          onClick={() => setCancelConfirm(booking.id)}
                          disabled={cancel.isPending}
                        >
                          Cancel
                        </Button>
                      </Tooltip>
                    </Stack>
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
            <EventAvailableRoundedIcon color="disabled" sx={{ fontSize: 42 }} />
            <Typography fontWeight={800} sx={{ mt: 1 }}>{statusFilter ? `No ${statusFilter.toLowerCase()} bookings` : 'No bookings yet'}</Typography>
            <Typography variant="body2" color="text.secondary">
              {owner ? 'Book a charger that matches your EV connector.' : 'No bookings match the current filter.'}
            </Typography>
            {owner && !statusFilter && (
              <Button variant="contained" sx={{ mt: 2 }} onClick={() => setOpen(true)}>Book a slot</Button>
            )}
          </CardContent>
        </Card>
      )}

      {/* Create booking dialog */}
      <Dialog open={open} onClose={() => setOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Reserve a charging slot</DialogTitle>
        <DialogContent>
          <Stack spacing={1.5} sx={{ pt: 1 }}>
            <TextField select label="Vehicle" value={form.vehicleId} onChange={(e) => setForm({ ...form, vehicleId: e.target.value, chargerId: '' })}>
              {(vehicles.data || []).map((v) => <MenuItem key={v.id} value={v.id}>{v.make} {v.model} · {v.registrationNo} · {v.connectorType}</MenuItem>)}
            </TextField>
            <TextField select label="Station" value={form.stationId} onChange={(e) => setForm({ ...form, stationId: e.target.value, chargerId: '' })}>
              {(stations.data || []).map((s) => <MenuItem key={s.id} value={s.id}>{s.name} · {s.city} ({s.availableChargers} available)</MenuItem>)}
            </TextField>
            <TextField select label="Charger" value={form.chargerId} onChange={(e) => setForm({ ...form, chargerId: e.target.value })}
              helperText={selectedStation && !compatibleChargers.length ? 'No compatible chargers available at this station for your selected vehicle.' : ''}>
              {compatibleChargers.map((c) => (
                <MenuItem key={c.id} value={c.id}>
                  {c.chargerCode} · {c.connectorType} · {c.powerKw} kW
                  {c.status === 'AVAILABLE' ? ' ✓ Available' : ''}
                </MenuItem>
              ))}
            </TextField>
            <Grid container spacing={1.5}>
              <Grid size={6}>
                <TextField label="Start" type="datetime-local" value={form.startAt} onChange={(e) => setForm({ ...form, startAt: e.target.value })} InputLabelProps={{ shrink: true }} />
              </Grid>
              <Grid size={6}>
                <TextField label="End" type="datetime-local" value={form.endAt} onChange={(e) => setForm({ ...form, endAt: e.target.value })} InputLabelProps={{ shrink: true }} />
              </Grid>
            </Grid>
            {form.startAt && form.endAt && new Date(form.endAt) > new Date(form.startAt) && (
              <Chip
                size="small"
                icon={<ScheduleRoundedIcon fontSize="small" />}
                label={`Slot duration: ${slotDuration(new Date(form.startAt).toISOString(), new Date(form.endAt).toISOString())}`}
                sx={{ alignSelf: 'flex-start', bgcolor: '#EAF6EE', color: '#176B4F', fontWeight: 800 }}
              />
            )}
            <Alert severity="info" icon={<InfoOutlinedIcon />}>
              The API checks connector compatibility, requested time overlap, charger faults, connected sessions and your two-upcoming-booking limit in a serializable transaction.
            </Alert>
          </Stack>
        </DialogContent>
        <DialogActions sx={{ p: 2 }}>
          <Button onClick={() => setOpen(false)} color="inherit">Cancel</Button>
          <Button variant="contained" onClick={() => create.mutate()} disabled={create.isPending || !form.vehicleId || !form.chargerId}>
            {create.isPending ? 'Reserving…' : 'Confirm booking'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Reschedule dialog */}
      <Dialog open={Boolean(rescheduleId)} onClose={() => setRescheduleId(null)} maxWidth="xs" fullWidth>
        <DialogTitle>Reschedule booking</DialogTitle>
        <DialogContent>
          <Stack spacing={1.5} sx={{ pt: 1 }}>
            <TextField label="New start" type="datetime-local" value={reschedule.startAt} onChange={(e) => setReschedule({ ...reschedule, startAt: e.target.value })} InputLabelProps={{ shrink: true }} />
            <TextField label="New end" type="datetime-local" value={reschedule.endAt} onChange={(e) => setReschedule({ ...reschedule, endAt: e.target.value })} InputLabelProps={{ shrink: true }} />
            <Alert severity="info">The new slot is validated against existing bookings, station hours and tariff availability.</Alert>
          </Stack>
        </DialogContent>
        <DialogActions sx={{ p: 2 }}>
          <Button onClick={() => setRescheduleId(null)} color="inherit">Cancel</Button>
          <Button variant="contained" onClick={() => update.mutate()} disabled={update.isPending}>Save changes</Button>
        </DialogActions>
      </Dialog>

      {/* Cancel confirm dialog */}
      <Dialog open={Boolean(cancelConfirm)} onClose={() => setCancelConfirm(null)} maxWidth="xs" fullWidth>
        <DialogTitle>Cancel this booking?</DialogTitle>
        <DialogContent>
          <Typography>The charger slot will be released immediately and become available to other users. This action cannot be undone.</Typography>
        </DialogContent>
        <DialogActions sx={{ p: 2 }}>
          <Button onClick={() => setCancelConfirm(null)} color="inherit">Keep booking</Button>
          <Button variant="contained" color="error" onClick={() => cancel.mutate(cancelConfirm!)} disabled={cancel.isPending}>
            {cancel.isPending ? 'Cancelling…' : 'Cancel booking'}
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
