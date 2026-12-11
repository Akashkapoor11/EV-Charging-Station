import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert, Box, Button, Card, CardContent, Chip, Dialog, DialogActions, DialogContent,
  DialogTitle, Grid, MenuItem, Stack, TextField, Typography,
} from '@mui/material';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import DirectionsCarRoundedIcon from '@mui/icons-material/DirectionsCarRounded';
import ElectricCarRoundedIcon from '@mui/icons-material/ElectricCarRounded';
import BoltRoundedIcon from '@mui/icons-material/BoltRounded';
import EvStationRoundedIcon from '@mui/icons-material/EvStationRounded';
import { api } from '../app/apiClient';
import { PageHeader } from '../components/PageHeader';
import { ErrorState, LoadingState } from '../components/feedback';
import type { Vehicle } from '../types/domain';

const CONNECTORS = ['CCS2', 'Type 2', 'CHAdeMO', 'GB/T', 'Type 1 (J1772)'];

const connectorColor: Record<string, string> = {
  CCS2: '#176B4F',
  'Type 2': '#3977A8',
  CHAdeMO: '#B7791F',
  'GB/T': '#7A5BB5',
  'Type 1 (J1772)': '#6E6E6E',
};

export function VehiclesPage() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [editVehicle, setEditVehicle] = useState<Vehicle | null>(null);
  const [form, setForm] = useState({ registrationNo: '', make: '', model: '', connectorType: 'CCS2', batteryCapacityKwh: '40' });
  const [notice, setNotice] = useState('');
  const query = useQuery({ queryKey: ['vehicles'], queryFn: async () => (await api.get<Vehicle[]>('/vehicles')).data });

  const openCreate = () => {
    setEditVehicle(null);
    setForm({ registrationNo: '', make: '', model: '', connectorType: 'CCS2', batteryCapacityKwh: '40' });
    setOpen(true);
  };

  const create = useMutation({
    mutationFn: () => api.post('/vehicles', { ...form, batteryCapacityKwh: Number(form.batteryCapacityKwh) }),
    onSuccess: () => { setOpen(false); setNotice('Vehicle added to your profile.'); qc.invalidateQueries({ queryKey: ['vehicles'] }); },
  });
  const remove = useMutation({
    mutationFn: (id: string) => api.delete(`/vehicles/${id}`),
    onSuccess: () => { setNotice('Vehicle removed from your profile.'); qc.invalidateQueries({ queryKey: ['vehicles'] }); },
  });

  if (query.isLoading) return <LoadingState />;
  if (query.isError) return <ErrorState error={query.error} />;

  const vehicles = query.data || [];
  const totalCapacity = vehicles.reduce((sum, v) => sum + v.batteryCapacityKwh, 0);
  const connectorGroups = [...new Set(vehicles.map((v) => v.connectorType))];

  return (
    <>
      <PageHeader
        eyebrow="YOUR GARAGE"
        title="My vehicles"
        description="Manage EV profiles and connector specifications used by the booking compatibility check."
        actionLabel="Add vehicle"
        onAction={openCreate}
        actionIcon={<AddRoundedIcon />}
      />
      {notice && <Alert severity="success" onClose={() => setNotice('')} sx={{ mb: 2 }}>{notice}</Alert>}
      {create.isError && <ErrorState error={create.error} />}
      {remove.isError && <ErrorState error={remove.error} />}

      {/* Summary row */}
      {vehicles.length > 0 && (
        <Grid container spacing={1.6} sx={{ mb: 2.3 }}>
          <Grid size={{ xs: 12, sm: 4 }}>
            <Card>
              <CardContent sx={{ py: 2 }}>
                <Stack direction="row" spacing={1.2} alignItems="center">
                  <Box sx={{ width: 36, height: 36, borderRadius: 2, bgcolor: '#EAF6EE', color: '#176B4F', display: 'grid', placeItems: 'center' }}><DirectionsCarRoundedIcon fontSize="small" /></Box>
                  <Box><Typography variant="caption" color="text.secondary">Registered EVs</Typography><Typography variant="h5" fontWeight={850}>{vehicles.length}</Typography></Box>
                </Stack>
              </CardContent>
            </Card>
          </Grid>
          <Grid size={{ xs: 12, sm: 4 }}>
            <Card>
              <CardContent sx={{ py: 2 }}>
                <Stack direction="row" spacing={1.2} alignItems="center">
                  <Box sx={{ width: 36, height: 36, borderRadius: 2, bgcolor: '#E8F3FA', color: '#3977A8', display: 'grid', placeItems: 'center' }}><BoltRoundedIcon fontSize="small" /></Box>
                  <Box><Typography variant="caption" color="text.secondary">Total battery capacity</Typography><Typography variant="h5" fontWeight={850}>{totalCapacity.toFixed(0)} kWh</Typography></Box>
                </Stack>
              </CardContent>
            </Card>
          </Grid>
          <Grid size={{ xs: 12, sm: 4 }}>
            <Card>
              <CardContent sx={{ py: 2 }}>
                <Stack direction="row" spacing={1.2} alignItems="center">
                  <Box sx={{ width: 36, height: 36, borderRadius: 2, bgcolor: '#FFF5DA', color: '#B7791F', display: 'grid', placeItems: 'center' }}><EvStationRoundedIcon fontSize="small" /></Box>
                  <Box><Typography variant="caption" color="text.secondary">Connector types</Typography>
                    <Stack direction="row" spacing={.5} flexWrap="wrap" sx={{ mt: .3 }}>
                      {connectorGroups.map((c) => <Chip key={c} size="small" label={c} sx={{ bgcolor: '#F3F9F5', fontSize: 9.5, height: 20 }} />)}
                    </Stack>
                  </Box>
                </Stack>
              </CardContent>
            </Card>
          </Grid>
        </Grid>
      )}

      <Grid container spacing={2}>
        {vehicles.map((vehicle) => (
          <Grid size={{ xs: 12, md: 6, xl: 4 }} key={vehicle.id}>
            <Card sx={{ height: '100%', transition: 'all .18s ease', '&:hover': { transform: 'translateY(-2px)', boxShadow: '0 12px 32px rgba(16,55,38,.1)' } }}>
              <Box sx={{ height: 4, background: `linear-gradient(90deg, ${connectorColor[vehicle.connectorType] || '#176B4F'}, ${connectorColor[vehicle.connectorType] || '#176B4F'}88)` }} />
              <CardContent sx={{ p: 2.6 }}>
                <Stack direction="row" justifyContent="space-between" alignItems="flex-start">
                  <Box sx={{ width: 46, height: 46, borderRadius: 2.5, bgcolor: '#E4F5EC', color: 'primary.main', display: 'grid', placeItems: 'center' }}>
                    <ElectricCarRoundedIcon fontSize="large" />
                  </Box>
                  <Stack direction="row" spacing={.8}>
                    <Button size="small" color="error" onClick={() => remove.mutate(vehicle.id)} disabled={remove.isPending}>Remove</Button>
                  </Stack>
                </Stack>
                <Typography variant="h6" fontWeight={900} sx={{ mt: 2 }}>{vehicle.make} {vehicle.model}</Typography>
                <Typography color="text.secondary" variant="body2" sx={{ mb: 2 }}>{vehicle.registrationNo}</Typography>
                <Grid container spacing={1}>
                  <Grid size={6}>
                    <Box sx={{ p: 1.4, bgcolor: '#F5F8F6', borderRadius: 2 }}>
                      <Typography variant="caption" color="text.secondary">Connector</Typography>
                      <Typography fontWeight={900} fontSize={13}>
                        <Box component="span" sx={{ display: 'inline-block', width: 8, height: 8, borderRadius: '50%', bgcolor: connectorColor[vehicle.connectorType] || '#176B4F', mr: .6, verticalAlign: 'middle' }} />
                        {vehicle.connectorType}
                      </Typography>
                    </Box>
                  </Grid>
                  <Grid size={6}>
                    <Box sx={{ p: 1.4, bgcolor: '#F5F8F6', borderRadius: 2 }}>
                      <Typography variant="caption" color="text.secondary">Battery capacity</Typography>
                      <Typography fontWeight={900} fontSize={13}>{vehicle.batteryCapacityKwh} kWh</Typography>
                    </Box>
                  </Grid>
                </Grid>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1.8 }}>
                  Compatibility is validated by the API before any reservation is created.
                </Typography>
              </CardContent>
            </Card>
          </Grid>
        ))}

        {/* Add vehicle card */}
        <Grid size={{ xs: 12, md: 6, xl: 4 }}>
          <Card onClick={openCreate} sx={{ height: '100%', minHeight: 180, cursor: 'pointer', border: '2px dashed #D9E8DF', bgcolor: '#FAFCFA', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'all .18s ease', '&:hover': { borderColor: '#176B4F', bgcolor: '#F2FAF5' } }}>
            <Box sx={{ textAlign: 'center', p: 3 }}>
              <Box sx={{ width: 48, height: 48, borderRadius: 3, bgcolor: '#E4F5EC', color: '#176B4F', display: 'grid', placeItems: 'center', mx: 'auto', mb: 1.5 }}>
                <AddRoundedIcon />
              </Box>
              <Typography fontWeight={800} fontSize={13} color="#176B4F">Add a vehicle</Typography>
              <Typography variant="caption" color="text.secondary">Register an EV profile to start booking</Typography>
            </Box>
          </Card>
        </Grid>
      </Grid>

      {!vehicles.length && (
        <Card sx={{ mt: 2 }}>
          <CardContent sx={{ py: 6, textAlign: 'center' }}>
            <DirectionsCarRoundedIcon color="disabled" sx={{ fontSize: 42 }} />
            <Typography fontWeight={800} sx={{ mt: 1 }}>No vehicles registered</Typography>
            <Typography color="text.secondary" variant="body2">Add an EV to start checking charger compatibility.</Typography>
            <Button variant="contained" sx={{ mt: 2 }} onClick={openCreate}>Add your first vehicle</Button>
          </CardContent>
        </Card>
      )}

      <Dialog open={open} onClose={() => setOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle>{editVehicle ? 'Update vehicle' : 'Register an EV'}</DialogTitle>
        <DialogContent>
          <Stack spacing={1.5} sx={{ pt: 1 }}>
            <TextField
              label="Registration number"
              value={form.registrationNo}
              onChange={(e) => setForm({ ...form, registrationNo: e.target.value.toUpperCase() })}
              inputProps={{ style: { textTransform: 'uppercase' } }}
            />
            <Grid container spacing={1.5}>
              <Grid size={6}><TextField label="Make" value={form.make} onChange={(e) => setForm({ ...form, make: e.target.value })} /></Grid>
              <Grid size={6}><TextField label="Model" value={form.model} onChange={(e) => setForm({ ...form, model: e.target.value })} /></Grid>
            </Grid>
            <TextField select label="Connector type" value={form.connectorType} onChange={(e) => setForm({ ...form, connectorType: e.target.value })}>
              {CONNECTORS.map((c) => <MenuItem key={c} value={c}>{c}</MenuItem>)}
            </TextField>
            <TextField
              label="Battery capacity (kWh)"
              type="number"
              value={form.batteryCapacityKwh}
              onChange={(e) => setForm({ ...form, batteryCapacityKwh: e.target.value })}
              helperText="Used to show approximate charge time estimates."
            />
            <Alert severity="info" sx={{ fontSize: 12 }}>
              The connector type must match a compatible charger to create a booking. CCS2 and Type 2 are the most common in India.
            </Alert>
          </Stack>
        </DialogContent>
        <DialogActions sx={{ p: 2 }}>
          <Button color="inherit" onClick={() => setOpen(false)}>Cancel</Button>
          <Button
            variant="contained"
            onClick={() => create.mutate()}
            disabled={create.isPending || !form.registrationNo.trim() || !form.make.trim() || !form.model.trim()}
          >
            Save vehicle
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
