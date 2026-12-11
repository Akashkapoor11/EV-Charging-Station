import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert, Box, Button, Card, CardContent, Chip, Dialog, DialogActions, DialogContent,
  DialogTitle, Grid, MenuItem, Stack, TextField, Tooltip, Typography,
} from '@mui/material';
import PlayCircleFilledRoundedIcon from '@mui/icons-material/PlayCircleFilledRounded';
import StopCircleRoundedIcon from '@mui/icons-material/StopCircleRounded';
import ReceiptLongRoundedIcon from '@mui/icons-material/ReceiptLongRounded';
import LinkOffRoundedIcon from '@mui/icons-material/LinkOffRounded';
import CurrencyRupeeRoundedIcon from '@mui/icons-material/CurrencyRupeeRounded';
import BoltRoundedIcon from '@mui/icons-material/BoltRounded';
import AccessTimeRoundedIcon from '@mui/icons-material/AccessTimeRounded';
import { api } from '../app/apiClient';
import { useAppSelector } from '../app/hooks';
import { PageHeader } from '../components/PageHeader';
import { StatusChip } from '../components/StatusChip';
import { ErrorState, LoadingState } from '../components/feedback';
import type { ChargingSession, Station, Vehicle } from '../types/domain';
import { formatDuration } from '../utils/formatDuration';
import { isChargerAvailableForWalkIn } from '../utils/bookingDisplay';

const money = (amount: number | string, currency = 'INR') =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency, maximumFractionDigits: 2 }).format(Number(amount) || 0);
const dateTime = (value: string | Date) =>
  new Date(value).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });

function SessionStatusBadge({ status }: { status: string }) {
  const map: Record<string, { label: string; bg: string; color: string }> = {
    IN_PROGRESS: { label: '⚡ Charging', bg: '#E5F1FF', color: '#3265A8' },
    COMPLETED: { label: '✓ Completed', bg: '#E8F5EC', color: '#176B4F' },
    CANCELLED: { label: 'Cancelled', bg: '#F5F3F1', color: '#7B6F69' },
  };
  const s = map[status] || { label: status, bg: '#F3F3F3', color: '#555' };
  return <Chip size="small" label={s.label} sx={{ bgcolor: s.bg, color: s.color, fontWeight: 850, fontSize: 10.5 }} />;
}

export function SessionsPage() {
  const user = useAppSelector((s) => s.auth.user)!;
  const owner = user.roleCode === 'EV_OWNER';
  const qc = useQueryClient();

  const sessions = useQuery({
    queryKey: ['sessions'],
    queryFn: async () => (await api.get<ChargingSession[]>('/sessions')).data,
    refetchInterval: 15_000,
  });
  const stations = useQuery({
    queryKey: ['stations'],
    queryFn: async () => (await api.get<Station[]>('/stations')).data,
    enabled: owner,
  });
  const vehicles = useQuery({
    queryKey: ['vehicles'],
    queryFn: async () => (await api.get<Vehicle[]>('/vehicles')).data,
    enabled: owner,
  });

  const [startOpen, setStartOpen] = useState(false);
  const [form, setForm] = useState({ bookingRef: '', chargerId: '', vehicleId: '' });
  const [energy, setEnergy] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const start = useMutation({
    mutationFn: () => api.post('/sessions/start', form.bookingRef.trim()
      ? { bookingRef: form.bookingRef.trim() }
      : { chargerId: form.chargerId, vehicleId: form.vehicleId }),
    onSuccess: () => {
      setStartOpen(false);
      setNotice('Walk-in charging session started.');
      qc.invalidateQueries({ queryKey: ['sessions'] });
      qc.invalidateQueries({ queryKey: ['stations'] });
    },
  });
  const stop = useMutation({
    mutationFn: ({ id, kwh }: { id: string; kwh: number }) => api.post(`/sessions/${id}/stop`, { energyKwh: kwh }),
    onSuccess: () => {
      setNotice('Session completed and invoice generated. Disconnect the vehicle to finalize any idle fee.');
      qc.invalidateQueries({ queryKey: ['sessions'] });
      qc.invalidateQueries({ queryKey: ['stations'] });
    },
  });
  const unplug = useMutation({
    mutationFn: (id: string) => api.post(`/sessions/${id}/unplug`),
    onSuccess: () => {
      setNotice('Vehicle disconnected; invoice updated with any applicable idle fee.');
      qc.invalidateQueries({ queryKey: ['sessions'] });
      qc.invalidateQueries({ queryKey: ['stations'] });
    },
  });
  const pay = useMutation({
    mutationFn: (id: string) => api.post(`/sessions/${id}/pay`),
    onSuccess: () => {
      setNotice('Mock payment completed. Invoice marked as paid.');
      qc.invalidateQueries({ queryKey: ['sessions'] });
    },
  });

  const activeStations = stations.data || [];
  const availableChargers = useMemo(
    () => activeStations.flatMap((s) => s.chargers.filter(isChargerAvailableForWalkIn).map((c) => ({ ...c, stationName: s.name }))),
    [activeStations]
  );

  if (sessions.isLoading || (owner && (stations.isLoading || vehicles.isLoading))) return <LoadingState />;
  if (sessions.isError) return <ErrorState error={sessions.error} />;

  const rows = sessions.data || [];
  const filtered = statusFilter ? rows.filter((s) => s.status === statusFilter) : rows;
  const inProgress = rows.filter((s) => s.status === 'IN_PROGRESS').length;
  const completed = rows.filter((s) => s.status === 'COMPLETED').length;
  const totalEnergy = rows.filter((s) => s.status === 'COMPLETED').reduce((sum, s) => sum + Number(s.energyKwh || 0), 0);
  const totalBilled = rows.filter((s) => s.invoice).reduce((sum, s) => sum + Number(s.invoice?.totalAmount || 0), 0);

  const canStart = owner || ['ADMIN', 'STATION_OPERATOR'].includes(user.roleCode);

  return (
    <>
      <PageHeader
        eyebrow="ENERGY MANAGEMENT"
        title="Charging sessions"
        description="Start from a valid booking or an available walk-in charger, monitor energy and complete transparent billing."
        actionLabel={canStart ? 'Start session' : undefined}
        onAction={() => setStartOpen(true)}
        actionIcon={<PlayCircleFilledRoundedIcon />}
      />

      {notice && <Alert severity="success" onClose={() => setNotice('')} sx={{ mb: 2 }}>{notice}</Alert>}
      {(start.isError || stop.isError || unplug.isError || pay.isError) && (
        <ErrorState error={start.error || stop.error || unplug.error || pay.error} />
      )}

      {/* Summary cards */}
      <Grid container spacing={1.6} sx={{ mb: 2.3 }}>
        <Grid size={{ xs: 6, sm: 3 }}>
          <Card>
            <CardContent sx={{ py: 1.8 }}>
              <Stack direction="row" spacing={1} alignItems="center">
                <Box sx={{ width: 34, height: 34, borderRadius: 2, bgcolor: '#E5F1FF', color: '#3265A8', display: 'grid', placeItems: 'center' }}><BoltRoundedIcon fontSize="small" /></Box>
                <Box><Typography variant="caption" color="text.secondary">In progress</Typography><Typography variant="h5" fontWeight={850} color="#3265A8">{inProgress}</Typography></Box>
              </Stack>
            </CardContent>
          </Card>
        </Grid>
        <Grid size={{ xs: 6, sm: 3 }}>
          <Card>
            <CardContent sx={{ py: 1.8 }}>
              <Stack direction="row" spacing={1} alignItems="center">
                <Box sx={{ width: 34, height: 34, borderRadius: 2, bgcolor: '#E8F5EC', color: '#176B4F', display: 'grid', placeItems: 'center' }}><PlayCircleFilledRoundedIcon fontSize="small" /></Box>
                <Box><Typography variant="caption" color="text.secondary">Completed</Typography><Typography variant="h5" fontWeight={850} color="#176B4F">{completed}</Typography></Box>
              </Stack>
            </CardContent>
          </Card>
        </Grid>
        <Grid size={{ xs: 6, sm: 3 }}>
          <Card>
            <CardContent sx={{ py: 1.8 }}>
              <Stack direction="row" spacing={1} alignItems="center">
                <Box sx={{ width: 34, height: 34, borderRadius: 2, bgcolor: '#FFF5DA', color: '#B7791F', display: 'grid', placeItems: 'center' }}><AccessTimeRoundedIcon fontSize="small" /></Box>
                <Box><Typography variant="caption" color="text.secondary">Total energy</Typography><Typography variant="h5" fontWeight={850}>{totalEnergy.toFixed(1)} kWh</Typography></Box>
              </Stack>
            </CardContent>
          </Card>
        </Grid>
        <Grid size={{ xs: 6, sm: 3 }}>
          <Card>
            <CardContent sx={{ py: 1.8 }}>
              <Stack direction="row" spacing={1} alignItems="center">
                <Box sx={{ width: 34, height: 34, borderRadius: 2, bgcolor: '#EAF3FA', color: '#3977A8', display: 'grid', placeItems: 'center' }}><CurrencyRupeeRoundedIcon fontSize="small" /></Box>
                <Box><Typography variant="caption" color="text.secondary">Total billed</Typography><Typography variant="h5" fontWeight={850}>{money(totalBilled)}</Typography></Box>
              </Stack>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Status filter chips */}
      <Stack direction="row" spacing={1} sx={{ mb: 2 }} flexWrap="wrap">
        {[
          { key: '', label: 'All sessions', count: rows.length },
          { key: 'IN_PROGRESS', label: '⚡ In progress', count: inProgress },
          { key: 'COMPLETED', label: 'Completed', count: completed },
        ].map((f) => (
          <Chip
            key={f.key}
            label={`${f.label} (${f.count})`}
            onClick={() => setStatusFilter(f.key)}
            variant={statusFilter === f.key ? 'filled' : 'outlined'}
            color={statusFilter === f.key ? 'primary' : 'default'}
            size="small"
            sx={{ fontWeight: 800 }}
          />
        ))}
      </Stack>

      <Stack spacing={1.5}>
        {filtered.map((session) => (
          <Card key={session.id} sx={{ border: session.status === 'IN_PROGRESS' ? '1px solid #BAD0EE' : '1px solid #E5ECE7' }}>
            <CardContent sx={{ p: 2.5 }}>
              <Stack direction={{ xs: 'column', lg: 'row' }} spacing={2} alignItems={{ lg: 'center' }}>
                <Box sx={{
                  width: 48, height: 48, borderRadius: 2.5,
                  bgcolor: session.status === 'IN_PROGRESS' ? '#E5F1FF' : '#E4F5EC',
                  color: session.status === 'IN_PROGRESS' ? '#3265A8' : 'primary.main',
                  display: 'grid', placeItems: 'center',
                }}>
                  <PlayCircleFilledRoundedIcon />
                </Box>
                <Box sx={{ flex: 1 }}>
                  <Stack direction="row" spacing={1} flexWrap="wrap" alignItems="center">
                    <Typography fontWeight={900}>{session.sessionRef}</Typography>
                    <SessionStatusBadge status={session.status} />
                    {session.booking && <Chip size="small" label={`Booking: ${session.booking.bookingRef}`} variant="outlined" sx={{ fontSize: 9, height: 20 }} />}
                  </Stack>
                  <Typography variant="body2" color="text.secondary">
                    {session.station.name} · {session.charger.chargerCode} · {session.vehicle.registrationNo}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    Started {dateTime(session.startedAt)}
                    {session.completedAt ? ` · Completed ${dateTime(session.completedAt)}` : ''}
                    {' · '}Duration {formatDuration(session.startedAt, session.completedAt || new Date())}
                  </Typography>
                </Box>
                <Box sx={{ minWidth: 115 }}>
                  <Typography variant="caption" color="text.secondary">ENERGY</Typography>
                  <Typography variant="h6" fontWeight={900}>{session.energyKwh.toFixed(2)} kWh</Typography>
                  {session.charger.powerKw && (
                    <Typography variant="caption" color="text.secondary">{session.charger.powerKw} kW charger</Typography>
                  )}
                </Box>
                {session.status === 'IN_PROGRESS' && (
                  <Stack direction="row" spacing={1} alignItems="center">
                    <TextField
                      size="small"
                      label="Energy kWh"
                      type="number"
                      sx={{ width: 125 }}
                      value={energy[session.id] || ''}
                      onChange={(e) => setEnergy({ ...energy, [session.id]: e.target.value })}
                      inputProps={{ min: 0.01, step: 0.01 }}
                    />
                    <Tooltip title="Stop session and generate invoice">
                      <span>
                        <Button
                          color="warning"
                          variant="contained"
                          startIcon={<StopCircleRoundedIcon />}
                          onClick={() => stop.mutate({ id: session.id, kwh: Number(energy[session.id]) })}
                          disabled={stop.isPending || Number(energy[session.id]) <= 0}
                        >
                          Stop
                        </Button>
                      </span>
                    </Tooltip>
                  </Stack>
                )}
              </Stack>

              {/* Invoice section */}
              {session.invoice && (
                <Box sx={{ mt: 2, p: 2, borderRadius: 2.5, bgcolor: '#F7FAF8', border: '1px solid #E5EDEA' }}>
                  <Stack direction={{ xs: 'column', md: 'row' }} justifyContent="space-between" alignItems={{ md: 'center' }} spacing={1}>
                    <Box>
                      <Stack direction="row" spacing={1} alignItems="center">
                        <ReceiptLongRoundedIcon color="action" fontSize="small" />
                        <Typography fontWeight={900}>{session.invoice.invoiceNumber}</Typography>
                        <StatusChip status={session.invoice.paymentStatus} />
                      </Stack>
                      <Stack direction="row" spacing={1.5} sx={{ mt: .5 }} flexWrap="wrap">
                        <Typography variant="caption" color="text.secondary">
                          Energy: {money(session.invoice.energyCharges, session.invoice.currency)}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          Idle fee: {money(session.invoice.idleFee, session.invoice.currency)}
                        </Typography>
                      </Stack>
                    </Box>
                    <Stack direction="row" spacing={1} alignItems="center">
                      <Typography variant="h6" fontWeight={900}>{money(session.invoice.totalAmount, session.invoice.currency)}</Typography>
                      {!session.disconnectedAt && (
                        <Tooltip title="Record vehicle disconnect and finalize idle fee">
                          <Button size="small" variant="outlined" startIcon={<LinkOffRoundedIcon />} onClick={() => unplug.mutate(session.id)} disabled={unplug.isPending}>
                            Disconnect
                          </Button>
                        </Tooltip>
                      )}
                      {owner && session.disconnectedAt && session.invoice.paymentStatus === 'UNPAID' && (
                        <Tooltip title="Simulate mock payment">
                          <Button size="small" variant="contained" startIcon={<CurrencyRupeeRoundedIcon />} onClick={() => pay.mutate(session.id)} disabled={pay.isPending}>
                            Pay (mock)
                          </Button>
                        </Tooltip>
                      )}
                      {session.invoice.paymentStatus === 'PAID' && (
                        <Chip size="small" label="✓ Paid" sx={{ bgcolor: '#E8F5EC', color: '#176B4F', fontWeight: 900 }} />
                      )}
                    </Stack>
                  </Stack>
                </Box>
              )}
            </CardContent>
          </Card>
        ))}
      </Stack>

      {!filtered.length && (
        <Card>
          <CardContent sx={{ py: 6, textAlign: 'center' }}>
            <BoltRoundedIcon color="disabled" sx={{ fontSize: 42 }} />
            <Typography fontWeight={800} sx={{ mt: 1 }}>No charging sessions recorded</Typography>
            <Typography variant="body2" color="text.secondary">Start a walk-in session or start from a valid booking reference.</Typography>
            {canStart && (
              <Button variant="contained" sx={{ mt: 2 }} onClick={() => setStartOpen(true)}>Start a session</Button>
            )}
          </CardContent>
        </Card>
      )}

      {/* Start session dialog */}
      <Dialog open={startOpen} onClose={() => setStartOpen(false)} fullWidth maxWidth="xs">
        <DialogTitle>Start a charging session</DialogTitle>
        <DialogContent>
          <Stack spacing={1.5} sx={{ pt: 1 }}>
            <TextField
              label="Booking reference (preferred)"
              value={form.bookingRef}
              onChange={(e) => setForm({ bookingRef: e.target.value, chargerId: '', vehicleId: '' })}
              helperText="Enter a confirmed booking reference to start its reserved session."
            />
            <Alert severity="info">Or leave the reference blank and choose a vehicle and a free charger for a walk-in session.</Alert>
            <TextField select label="Vehicle" value={form.vehicleId} onChange={(e) => setForm({ ...form, vehicleId: e.target.value, chargerId: '' })}>
              {(vehicles.data || []).map((v) => <MenuItem value={v.id} key={v.id}>{v.make} {v.model} · {v.registrationNo} · {v.connectorType}</MenuItem>)}
            </TextField>
            <TextField select label="Available compatible charger" value={form.chargerId} onChange={(e) => setForm({ ...form, chargerId: e.target.value })}>
              {availableChargers
                .filter((c) => !form.vehicleId || c.connectorType.toLowerCase() === vehicles.data?.find((v) => v.id === form.vehicleId)?.connectorType.toLowerCase())
                .map((c) => <MenuItem value={c.id} key={c.id}>{c.stationName} · {c.chargerCode} · {c.connectorType} · {c.powerKw} kW</MenuItem>)}
            </TextField>
            <Alert severity="info">Walk-in start is allowed only when the charger is available, compatible and not reserved for an active booking.</Alert>
          </Stack>
        </DialogContent>
        <DialogActions sx={{ p: 2 }}>
          <Button color="inherit" onClick={() => setStartOpen(false)}>Cancel</Button>
          <Button
            variant="contained"
            onClick={() => start.mutate()}
            disabled={start.isPending || (!form.bookingRef.trim() && (!form.vehicleId || !form.chargerId))}
          >
            {start.isPending ? 'Starting…' : 'Start session'}
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
