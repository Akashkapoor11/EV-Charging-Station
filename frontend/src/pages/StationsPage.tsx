import { useEffect, useMemo, useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert, Box, Button, Card, CardContent, Chip, Dialog, DialogActions, DialogContent,
  DialogTitle, FormControl, Grid, InputAdornment, InputLabel, LinearProgress, MenuItem, Select,
  Stack, Switch, TextField, Tooltip, Typography,
} from '@mui/material';
import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import LocationOnRoundedIcon from '@mui/icons-material/LocationOnRounded';
import AccessTimeRoundedIcon from '@mui/icons-material/AccessTimeRounded';
import BoltRoundedIcon from '@mui/icons-material/BoltRounded';
import { CircleMarker, MapContainer, Popup, TileLayer } from 'react-leaflet';
import { api } from '../app/apiClient';
import { useAppSelector } from '../app/hooks';
import { PageHeader } from '../components/PageHeader';
import { StatCard } from '../components/StatCard';
import CheckCircleRoundedIcon from '@mui/icons-material/CheckCircleRounded';
import HubRoundedIcon from '@mui/icons-material/HubRounded';
import EvStationRoundedIcon from '@mui/icons-material/EvStationRounded';
import { StatusChip } from '../components/StatusChip';
import { ErrorState, LoadingState } from '../components/feedback';
import type { Station } from '../types/domain';

const CONNECTORS = ['CCS2', 'Type 2', 'CHAdeMO', 'GB/T', 'Type 1 (J1772)'];

const statusDotColor: Record<string, string> = {
  AVAILABLE: '#16845B',
  RESERVED: '#D49A38',
  CHARGING: '#4A8BBF',
  FAULTY: '#CA5C54',
  UNDER_MAINTENANCE: '#9275B8',
};

function ChargerStatusRow({ charger, staff, onSetAvailable, isPending }: {
  charger: any; staff: boolean; onSetAvailable: () => void; isPending: boolean;
}) {
  const color = statusDotColor[charger.status] || '#8B8B8B';
  return (
    <Box sx={{ p: 1.5, border: '1px solid #E8EFEB', borderRadius: 2.5, bgcolor: '#FAFCFA', transition: 'all .18s ease', '&:hover': { borderColor: '#BFD9C8', bgcolor: '#F5FAF6' } }}>
      <Stack direction="row" justifyContent="space-between" alignItems="center" gap={1}>
        <Stack direction="row" spacing={1} alignItems="center">
          <Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: color, flexShrink: 0 }} />
          <Typography fontWeight={900} variant="body2">{charger.chargerCode}</Typography>
        </Stack>
        <StatusChip status={charger.effectiveStatus || charger.status} />
      </Stack>
      <Typography variant="caption" color="text.secondary">{charger.connectorType} · {charger.powerKw} kW</Typography>
      {staff && ['FAULTY', 'UNDER_MAINTENANCE'].includes(charger.status) && (
        <Button fullWidth size="small" sx={{ mt: 1 }} variant="outlined" disabled={isPending} onClick={onSetAvailable}>
          Set available after repair
        </Button>
      )}
    </Box>
  );
}

export function StationsPage() {
  const user = useAppSelector((s) => s.auth.user)!;
  const admin = user.roleCode === 'ADMIN';
  const staff = admin || user.roleCode === 'STATION_OPERATOR';
  const qc = useQueryClient();

  const [city, setCity] = useState('');
  const [debouncedCity, setDebouncedCity] = useState('');
  const [connector, setConnector] = useState('');
  const [availableOnly, setAvailableOnly] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedCity(city.trim()), 250);
    return () => clearTimeout(timer);
  }, [city]);
  const [stationOpen, setStationOpen] = useState(false);
  const [chargerOpen, setChargerOpen] = useState<string | null>(null);
  const [stationForm, setStationForm] = useState({
    stationCode: '', name: '', address: '', city: '', state: 'Uttar Pradesh', country: 'India',
    timeZone: 'Asia/Kolkata', latitude: '26.8467', longitude: '80.9462',
    openingTime: '00:00', closingTime: '23:59',
  });
  const [chargerForm, setChargerForm] = useState({ chargerCode: '', connectorType: 'CCS2', powerKw: '60' });
  const [notice, setNotice] = useState('');
  const [sortBy, setSortBy] = useState<'name' | 'available' | 'city'>('name');

  const query = useQuery({
    queryKey: ['stations', debouncedCity, connector, availableOnly],
    queryFn: async () => (await api.get<Station[]>('/stations', {
      params: { city: debouncedCity || undefined, connectorType: connector || undefined, availableOnly: availableOnly || undefined },
    })).data,
    placeholderData: keepPreviousData,
    refetchInterval: 30_000,
  });

  const createStation = useMutation({
    mutationFn: () => api.post('/stations', { ...stationForm, latitude: Number(stationForm.latitude), longitude: Number(stationForm.longitude) }),
    onSuccess: () => { setStationOpen(false); setNotice('Station registered successfully.'); qc.invalidateQueries({ queryKey: ['stations'] }); },
  });
  const createCharger = useMutation({
    mutationFn: () => api.post(`/stations/${chargerOpen}/chargers`, { ...chargerForm, powerKw: Number(chargerForm.powerKw) }),
    onSuccess: () => { setChargerOpen(null); setNotice('Charger added successfully.'); qc.invalidateQueries({ queryKey: ['stations'] }); },
  });
  const changeStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) => api.patch(`/chargers/${id}/status`, { status, reason: 'Updated from station operations screen' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['stations'] }),
  });

  const rawStations = query.data || [];
  const stations = useMemo(() => {
    const s = [...rawStations];
    if (sortBy === 'available') s.sort((a, b) => b.availableChargers - a.availableChargers);
    else if (sortBy === 'city') s.sort((a, b) => a.city.localeCompare(b.city));
    else s.sort((a, b) => a.name.localeCompare(b.name));
    return s;
  }, [rawStations, sortBy]);

  const center = useMemo<[number, number]>(() => stations.length ? [stations[0].latitude, stations[0].longitude] : [26.8467, 80.9462], [stations]);
  const totalChargers = stations.reduce((sum, s) => sum + s.chargers.length, 0);
  const availableChargers = stations.reduce((sum, s) => sum + s.availableChargers, 0);
  const unavailableChargers = Math.max(0, totalChargers - availableChargers);
  const faultyChargers = stations.reduce((sum, s) => sum + s.chargers.filter((c) => c.status === 'FAULTY').length, 0);

  if (query.isLoading) return <LoadingState />;
  if (query.isError) return <ErrorState error={query.error} />;

  return (
    <>
      <PageHeader
        eyebrow="NETWORK DIRECTORY"
        title="Charging stations"
        description="Explore the network, check connector compatibility and monitor charger availability."
        actionLabel={admin ? 'Register station' : undefined}
        onAction={() => setStationOpen(true)}
      />

      {/* Stats */}
      <Grid container spacing={1.6} sx={{ mb: 2.3 }}>
        <Grid size={{ xs: 6, sm: 3 }}><StatCard label="Stations in view" value={stations.length} caption="Matching your current filters" icon={<HubRoundedIcon />} /></Grid>
        <Grid size={{ xs: 6, sm: 3 }}><StatCard label="Available chargers" value={availableChargers} caption="Ready for a compatible booking" icon={<CheckCircleRoundedIcon />} tone="green" /></Grid>
        <Grid size={{ xs: 6, sm: 3 }}><StatCard label="In-use chargers" value={unavailableChargers - faultyChargers} caption="Reserved or charging" icon={<BoltRoundedIcon />} tone="blue" /></Grid>
        <Grid size={{ xs: 6, sm: 3 }}><StatCard label="Faulty chargers" value={faultyChargers} caption="Out of service" icon={<EvStationRoundedIcon />} tone="red" /></Grid>
      </Grid>

      {notice && <Alert severity="success" onClose={() => setNotice('')} sx={{ mb: 2 }}>{notice}</Alert>}
      {(createStation.isError || createCharger.isError || changeStatus.isError) && (
        <ErrorState error={createStation.error || createCharger.error || changeStatus.error} />
      )}

      {/* Search + filter card */}
      <Card sx={{ mb: 2.3, overflow: 'visible' }}>
        <CardContent sx={{ p: { xs: 1.6, md: 2.1 } }}>
          <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 1.5 }}>
            <Box>
              <Typography sx={{ fontWeight: 850, color: '#18372A', fontSize: 13 }}>Find your next charge</Typography>
              <Typography sx={{ color: '#859188', fontSize: 10.5, mt: .25 }}>Filter by city, connector and live availability</Typography>
            </Box>
            <Chip size="small" label="NETWORK SEARCH" sx={{ display: { xs: 'none', sm: 'inline-flex' }, bgcolor: '#F0F6F1', color: '#557664', fontWeight: 900, fontSize: 9 }} />
          </Stack>
          <Grid container spacing={1.5} alignItems="center">
            <Grid size={{ xs: 12, md: 4 }}>
              <TextField
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="Search by city or station name…"
                InputProps={{ startAdornment: <InputAdornment position="start"><SearchRoundedIcon sx={{ color: 'text.secondary' }} /></InputAdornment> }}
              />
            </Grid>
            <Grid size={{ xs: 6, md: 2.5 }}>
              <FormControl fullWidth size="small">
                <InputLabel>Connector type</InputLabel>
                <Select value={connector} label="Connector type" onChange={(e) => setConnector(e.target.value)}>
                  <MenuItem value="">All connectors</MenuItem>
                  {CONNECTORS.map((c) => <MenuItem key={c} value={c}>{c}</MenuItem>)}
                </Select>
              </FormControl>
            </Grid>
            <Grid size={{ xs: 6, md: 2.5 }}>
              <FormControl fullWidth size="small">
                <InputLabel>Sort by</InputLabel>
                <Select value={sortBy} label="Sort by" onChange={(e) => setSortBy(e.target.value as any)}>
                  <MenuItem value="name">Station name</MenuItem>
                  <MenuItem value="available">Most available</MenuItem>
                  <MenuItem value="city">City</MenuItem>
                </Select>
              </FormControl>
            </Grid>
            <Grid size={{ xs: 12, md: 3 }}>
              <Stack direction="row" spacing={1.5} alignItems="center">
                <Switch checked={availableOnly} onChange={(e) => setAvailableOnly(e.target.checked)} color="success" />
                <Typography fontSize={12.5} fontWeight={700} color={availableOnly ? 'success.main' : 'text.secondary'}>
                  Available chargers only
                </Typography>
                <Chip label={`${stations.length}`} size="small" sx={{ ml: 'auto !important' }} />
              </Stack>
            </Grid>
          </Grid>
          {query.isFetching && <LinearProgress sx={{ mt: 1.5, borderRadius: 1, height: 2 }} />}
        </CardContent>
      </Card>

      {/* Map */}
      <Card sx={{ mb: 2.5, overflow: 'hidden' }}>
        <CardContent sx={{ p: 0 }}>
          <Box sx={{ p: { xs: 1.8, md: 2.4 }, pb: 1.7, background: 'linear-gradient(110deg,#F8FBF8,#F0F7F1)' }}>
            <Stack direction="row" justifyContent="space-between" alignItems="center">
              <Box>
                <Stack direction="row" alignItems="center" spacing={.8}>
                  <Typography fontWeight={900} sx={{ color: '#18372A', fontSize: 14 }}>Network map</Typography>
                  <Chip size="small" label="LIVE DIRECTORY" sx={{ bgcolor: '#E3F3E8', color: '#176B4F', fontSize: 8.5, fontWeight: 900 }} />
                </Stack>
                <Typography color="text.secondary" sx={{ fontSize: 10.5, mt: .35 }}>
                  Explore registered stations by their configured geographic coordinates. Click a marker for details.
                </Typography>
              </Box>
              <Chip size="small" label="OpenStreetMap" variant="outlined" sx={{ bgcolor: '#fff', borderColor: '#DCE8DF', fontSize: 9 }} />
            </Stack>
          </Box>
          <Box className="gh-leaflet">
            <MapContainer center={center} zoom={5} scrollWheelZoom={false} style={{ height: 320, width: '100%' }}>
              <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
              {stations.map((station) => (
                <CircleMarker
                  key={station.id}
                  center={[station.latitude, station.longitude]}
                  radius={station.availableChargers > 0 ? 12 : 8}
                  pathOptions={{
                    color: '#FFFFFF',
                    weight: 3,
                    fillColor: station.availableChargers > 0 ? '#16845B' : '#CA5C54',
                    fillOpacity: .92,
                  }}
                >
                  <Popup>
                    <strong>{station.name}</strong><br />
                    {station.city}, {station.state}<br />
                    <span style={{ color: '#176B4F', fontWeight: 700 }}>{station.availableChargers} available</span>
                    {' / '}{station.chargers.length} total chargers<br />
                    <small style={{ color: '#888' }}>Hours: {station.openingTime || '00:00'}–{station.closingTime || '23:59'}</small>
                  </Popup>
                </CircleMarker>
              ))}
            </MapContainer>
          </Box>
          <Box sx={{ px: 2.3, py: 1.4, borderTop: '1px solid #E9F0EA', bgcolor: '#FCFDFC' }}>
            <Stack direction="row" spacing={2} flexWrap="wrap" alignItems="center">
              <Stack direction="row" alignItems="center" spacing={.65}><Box sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: '#16845B' }} /><Typography sx={{ color: '#718078', fontSize: 10 }}>Has available chargers</Typography></Stack>
              <Stack direction="row" alignItems="center" spacing={.65}><Box sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: '#CA5C54' }} /><Typography sx={{ color: '#718078', fontSize: 10 }}>No available chargers</Typography></Stack>
              <Typography sx={{ color: '#9AA69F', fontSize: 10 }}>Map tiles: OpenStreetMap contributors</Typography>
            </Stack>
          </Box>
        </CardContent>
      </Card>

      {/* Station cards */}
      <Grid container spacing={2}>
        {stations.map((station) => (
          <Grid size={{ xs: 12, xl: 6 }} key={station.id}>
            <Card className="gh-card-hover" sx={{ height: '100%', overflow: 'hidden' }}>
              <Box sx={{ height: 5, background: station.availableChargers > 0 ? 'linear-gradient(90deg,#136B4E,#9AD77E)' : 'linear-gradient(90deg,#C0564F,#E89090)' }} />
              <CardContent sx={{ p: { xs: 2, md: 2.4 } }}>
                <Stack direction="row" justifyContent="space-between" alignItems="flex-start" gap={1}>
                  <Box>
                    <Typography variant="h6" fontWeight={850} sx={{ color: '#18372A', fontSize: 16 }}>{station.name}</Typography>
                    <Stack direction="row" spacing={.5} alignItems="center" sx={{ mt: .5 }}>
                      <LocationOnRoundedIcon fontSize="small" color="action" />
                      <Typography variant="body2" color="text.secondary">{station.address}, {station.city}</Typography>
                    </Stack>
                    <Stack direction="row" spacing={1} sx={{ mt: .4 }}>
                      <Typography variant="caption" color="text.secondary">{station.stationCode} · {station.state}</Typography>
                      {(station.openingTime || station.closingTime) && (
                        <Tooltip title="Station operating hours">
                          <Stack direction="row" alignItems="center" spacing={.4}>
                            <AccessTimeRoundedIcon sx={{ fontSize: 11, color: 'text.disabled' }} />
                            <Typography variant="caption" color="text.disabled">
                              {station.openingTime || '00:00'}–{station.closingTime || '23:59'}
                            </Typography>
                          </Stack>
                        </Tooltip>
                      )}
                    </Stack>
                  </Box>
                  <Chip
                    color="success"
                    label={`${station.availableChargers} available`}
                    sx={{ bgcolor: station.availableChargers > 0 ? '#E8F5EC' : '#F5F3F1', color: station.availableChargers > 0 ? '#176B4F' : '#7B6F69', fontWeight: 850 }}
                  />
                </Stack>

                <Grid container spacing={1} sx={{ mt: 1.5 }}>
                  {station.chargers.map((charger) => (
                    <Grid size={{ xs: 12, sm: 6 }} key={charger.id}>
                      <ChargerStatusRow
                        charger={charger}
                        staff={staff}
                        isPending={changeStatus.isPending}
                        onSetAvailable={() => changeStatus.mutate({ id: charger.id, status: 'AVAILABLE' })}
                      />
                    </Grid>
                  ))}
                </Grid>

                {!station.chargers.length && (
                  <Alert severity="info" sx={{ mt: 1.5 }}>No chargers registered at this station yet.</Alert>
                )}

                {admin && (
                  <Button
                    startIcon={<AddRoundedIcon />}
                    size="small"
                    sx={{ mt: 1.5 }}
                    onClick={() => { setChargerOpen(station.id); setChargerForm({ chargerCode: '', connectorType: 'CCS2', powerKw: '60' }); }}
                  >
                    Add charger
                  </Button>
                )}
              </CardContent>
            </Card>
          </Grid>
        ))}
      </Grid>

      {!stations.length && (
        <Alert severity="info" sx={{ mt: 2 }}>
          No stations match the selected filters. Try clearing the city search or disabling the availability filter.
        </Alert>
      )}

      {/* Register station dialog */}
      <Dialog open={stationOpen} onClose={() => setStationOpen(false)} fullWidth maxWidth="sm">
        <DialogTitle>Register a charging station</DialogTitle>
        <DialogContent>
          <Grid container spacing={1.5} sx={{ pt: 1 }}>
            <Grid size={{ xs: 12, sm: 6 }}>
              <TextField label="Station code" value={stationForm.stationCode} onChange={(e) => setStationForm({ ...stationForm, stationCode: e.target.value.toUpperCase() })} />
            </Grid>
            <Grid size={{ xs: 12, sm: 6 }}>
              <TextField label="Station name" value={stationForm.name} onChange={(e) => setStationForm({ ...stationForm, name: e.target.value })} />
            </Grid>
            <Grid size={{ xs: 12 }}>
              <TextField label="Address" value={stationForm.address} onChange={(e) => setStationForm({ ...stationForm, address: e.target.value })} />
            </Grid>
            <Grid size={{ xs: 6 }}>
              <TextField label="City" value={stationForm.city} onChange={(e) => setStationForm({ ...stationForm, city: e.target.value })} />
            </Grid>
            <Grid size={{ xs: 6 }}>
              <TextField label="State" value={stationForm.state} onChange={(e) => setStationForm({ ...stationForm, state: e.target.value })} />
            </Grid>
            <Grid size={{ xs: 6 }}>
              <TextField label="Latitude" type="number" value={stationForm.latitude} onChange={(e) => setStationForm({ ...stationForm, latitude: e.target.value })} />
            </Grid>
            <Grid size={{ xs: 6 }}>
              <TextField label="Longitude" type="number" value={stationForm.longitude} onChange={(e) => setStationForm({ ...stationForm, longitude: e.target.value })} />
            </Grid>
            <Grid size={{ xs: 6 }}>
              <TextField label="Opening time" type="time" value={stationForm.openingTime} onChange={(e) => setStationForm({ ...stationForm, openingTime: e.target.value })} InputLabelProps={{ shrink: true }} />
            </Grid>
            <Grid size={{ xs: 6 }}>
              <TextField label="Closing time" type="time" value={stationForm.closingTime} onChange={(e) => setStationForm({ ...stationForm, closingTime: e.target.value })} InputLabelProps={{ shrink: true }} />
            </Grid>
            <Grid size={{ xs: 6 }}>
              <TextField label="Time zone" value={stationForm.timeZone} onChange={(e) => setStationForm({ ...stationForm, timeZone: e.target.value })} />
            </Grid>
            <Grid size={{ xs: 6 }}>
              <TextField label="Country" value={stationForm.country} onChange={(e) => setStationForm({ ...stationForm, country: e.target.value })} />
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions sx={{ p: 2 }}>
          <Button onClick={() => setStationOpen(false)} color="inherit">Cancel</Button>
          <Button variant="contained" disabled={createStation.isPending || !stationForm.stationCode || !stationForm.name} onClick={() => createStation.mutate()}>
            {createStation.isPending ? 'Creating…' : 'Create station'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Add charger dialog */}
      <Dialog open={Boolean(chargerOpen)} onClose={() => setChargerOpen(null)} fullWidth maxWidth="xs">
        <DialogTitle>Add charger to station</DialogTitle>
        <DialogContent>
          <Stack spacing={1.5} sx={{ pt: 1 }}>
            <TextField label="Charger code" value={chargerForm.chargerCode} onChange={(e) => setChargerForm({ ...chargerForm, chargerCode: e.target.value.toUpperCase() })} />
            <FormControl fullWidth>
              <InputLabel>Connector type</InputLabel>
              <Select value={chargerForm.connectorType} label="Connector type" onChange={(e) => setChargerForm({ ...chargerForm, connectorType: e.target.value })}>
                {CONNECTORS.map((c) => <MenuItem key={c} value={c}>{c}</MenuItem>)}
              </Select>
            </FormControl>
            <TextField label="Power rating (kW)" type="number" value={chargerForm.powerKw} onChange={(e) => setChargerForm({ ...chargerForm, powerKw: e.target.value })} />
          </Stack>
        </DialogContent>
        <DialogActions sx={{ p: 2 }}>
          <Button onClick={() => setChargerOpen(null)} color="inherit">Cancel</Button>
          <Button variant="contained" onClick={() => createCharger.mutate()} disabled={createCharger.isPending || !chargerForm.chargerCode}>
            {createCharger.isPending ? 'Adding…' : 'Add charger'}
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
