import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert, Box, Button, Card, CardContent, Dialog, DialogActions, DialogContent, DialogTitle,
  Grid, InputAdornment, MenuItem, Snackbar, Stack, Tab, Tabs, TextField, Tooltip, Typography,
} from '@mui/material';
import { DataGrid, GridColDef } from '@mui/x-data-grid';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import PersonAddAltRoundedIcon from '@mui/icons-material/PersonAddAltRounded';
import PriceChangeRoundedIcon from '@mui/icons-material/PriceChangeRounded';
import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
import LockOpenRoundedIcon from '@mui/icons-material/LockOpenRounded';
import BlockRoundedIcon from '@mui/icons-material/BlockRounded';
import PeopleRoundedIcon from '@mui/icons-material/PeopleRounded';
import ReceiptLongRoundedIcon from '@mui/icons-material/ReceiptLongRounded';
import { api } from '../app/apiClient';
import { PageHeader } from '../components/PageHeader';
import { ErrorState, LoadingState } from '../components/feedback';
import { StatusChip } from '../components/StatusChip';
import type { Station } from '../types/domain';

interface UserRow {
  id: string; name: string; email: string; phone?: string; roleCode: string;
  isActive: boolean; createdAt: string;
}
interface TariffRow {
  id: string; name: string; station: { name: string; city: string };
  baseRatePerKwh: number | string; peakRatePerKwh: number | string;
  peakStartTime: string; peakEndTime: string; idleFeePerMinute: number | string;
  currency: string; isActive: boolean; effectiveFrom: string; effectiveTo: string | null;
}

const ROLE_OPTIONS = ['EV_OWNER', 'STATION_OPERATOR', 'MAINTENANCE_TECHNICIAN', 'OPERATIONS_MANAGER', 'ADMIN'];
const ROLE_DESCRIPTIONS: Record<string, string> = {
  EV_OWNER: 'Can book chargers, manage vehicles, start/stop sessions',
  STATION_OPERATOR: 'Manages stations, chargers and monitors sessions',
  MAINTENANCE_TECHNICIAN: 'Receives fault tickets and resolves charger issues',
  OPERATIONS_MANAGER: 'Full operational visibility, reports, audit access',
  ADMIN: 'Full system control including user and tariff management',
};

export function AdminPage() {
  const qc = useQueryClient();
  const [tab, setTab] = useState(0);
  const [userOpen, setUserOpen] = useState(false);
  const [tariffOpen, setTariffOpen] = useState(false);
  const [userSearch, setUserSearch] = useState('');
  const [toast, setToast] = useState('');
  const [userForm, setUserForm] = useState({
    name: '', email: '', password: '', roleCode: 'STATION_OPERATOR', phone: '',
  });
  const [tariffForm, setTariffForm] = useState({
    stationId: '', name: 'Standard EV Tariff', baseRatePerKwh: '8', peakRatePerKwh: '12',
    peakStartTime: '18:00', peakEndTime: '22:00', idleFeePerMinute: '2', currency: 'INR',
  });

  const users = useQuery({ queryKey: ['admin-users'], queryFn: async () => (await api.get<UserRow[]>('/users')).data });
  const tariffs = useQuery({ queryKey: ['tariffs'], queryFn: async () => (await api.get<TariffRow[]>('/tariffs')).data });
  const stations = useQuery({ queryKey: ['stations'], queryFn: async () => (await api.get<Station[]>('/stations')).data });

  const createUser = useMutation({
    mutationFn: () => api.post('/users', userForm),
    onSuccess: () => {
      setUserOpen(false);
      setUserForm({ name: '', email: '', password: '', roleCode: 'STATION_OPERATOR', phone: '' });
      setToast('User account created. Share the temporary password through a secure channel.');
      void qc.invalidateQueries({ queryKey: ['admin-users'] });
    },
  });
  const deactivate = useMutation({
    mutationFn: (id: string) => api.patch(`/users/${id}/deactivate`),
    onSuccess: () => { setToast('User account deactivated and refresh sessions revoked.'); void qc.invalidateQueries({ queryKey: ['admin-users'] }); },
  });
  const reactivate = useMutation({
    mutationFn: (id: string) => api.patch(`/users/${id}/reactivate`),
    onSuccess: () => { setToast('User account reactivated.'); void qc.invalidateQueries({ queryKey: ['admin-users'] }); },
  });
  const createTariff = useMutation({
    mutationFn: () => api.post(`/tariffs/${tariffForm.stationId}`, {
      ...tariffForm,
      baseRatePerKwh: Number(tariffForm.baseRatePerKwh),
      peakRatePerKwh: Number(tariffForm.peakRatePerKwh),
      idleFeePerMinute: Number(tariffForm.idleFeePerMinute),
    }),
    onSuccess: () => {
      setTariffOpen(false);
      setToast('Tariff schedule saved. The preceding tariff period ends at the new effective time.');
      void qc.invalidateQueries({ queryKey: ['tariffs'] });
    },
  });
  const deactivateTariff = useMutation({
    mutationFn: (id: string) => api.patch(`/tariffs/${id}/deactivate`),
    onSuccess: () => { setToast('Tariff deactivated.'); void qc.invalidateQueries({ queryKey: ['tariffs'] }); },
  });

  const filteredUsers = useMemo(() => {
    const q = userSearch.toLowerCase();
    return (users.data || []).filter(
      (u) => !q || u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q) || u.roleCode.toLowerCase().includes(q)
    );
  }, [users.data, userSearch]);

  const activeCount = (users.data || []).filter((u) => u.isActive).length;
  const inactiveCount = (users.data || []).length - activeCount;

  const activeTariffs = (tariffs.data || []).filter((t) => {
    if (!t.isActive) return false;
    const now = new Date();
    return new Date(t.effectiveFrom) <= now && (!t.effectiveTo || new Date(t.effectiveTo) > now);
  }).length;

  if (users.isLoading || tariffs.isLoading || stations.isLoading) return <LoadingState />;
  if (users.isError) return <ErrorState error={users.error} />;

  const userColumns: GridColDef[] = [
    { field: 'name', headerName: 'Name', flex: 1, minWidth: 150 },
    { field: 'email', headerName: 'Email', flex: 1.2, minWidth: 210 },
    { field: 'phone', headerName: 'Phone', width: 130, valueGetter: (_v, row) => row.phone || '—' },
    {
      field: 'roleCode', headerName: 'Role', flex: 1, minWidth: 175,
      renderCell: (p) => (
        <Tooltip title={ROLE_DESCRIPTIONS[p.value] || p.value}>
          <Typography variant="caption" fontWeight={800}>{String(p.value).replaceAll('_', ' ')}</Typography>
        </Tooltip>
      ),
    },
    { field: 'isActive', headerName: 'Status', width: 115, renderCell: (p) => <StatusChip status={p.value ? 'AVAILABLE' : 'FAULTY'} /> },
    {
      field: 'createdAt', headerName: 'Joined', width: 110,
      valueFormatter: (v) => new Date(v).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: '2-digit' }),
    },
    {
      field: 'actions', headerName: 'Action', width: 145, sortable: false,
      renderCell: (p) => (
        p.row.isActive ? (
          <Tooltip title="Deactivate user and revoke sessions">
            <Button
              size="small" color="error" startIcon={<BlockRoundedIcon />}
              disabled={deactivate.isPending}
              onClick={() => deactivate.mutate(p.row.id)}
            >
              Deactivate
            </Button>
          </Tooltip>
        ) : (
          <Tooltip title="Reactivate user account">
            <Button
              size="small" color="success" startIcon={<LockOpenRoundedIcon />}
              disabled={reactivate.isPending}
              onClick={() => reactivate.mutate(p.row.id)}
            >
              Reactivate
            </Button>
          </Tooltip>
        )
      ),
    },
  ];

  const tariffColumns: GridColDef[] = [
    { field: 'name', headerName: 'Tariff', flex: 1, minWidth: 150 },
    { field: 'station', headerName: 'Station', flex: 1.3, minWidth: 190, valueGetter: (_value, row) => `${row.station.name} · ${row.station.city}` },
    { field: 'baseRatePerKwh', headerName: 'Normal / kWh', width: 125, valueFormatter: (v) => `₹${Number(v).toFixed(2)}` },
    { field: 'peakRatePerKwh', headerName: 'Peak / kWh', width: 115, valueFormatter: (v) => `₹${Number(v).toFixed(2)}` },
    { field: 'peakStartTime', headerName: 'Peak window', width: 130, valueGetter: (_v, row) => `${row.peakStartTime}–${row.peakEndTime}` },
    { field: 'idleFeePerMinute', headerName: 'Idle / min', width: 105, valueFormatter: (v) => `₹${Number(v).toFixed(2)}` },
    { field: 'effectiveFrom', headerName: 'Effective from', width: 155, valueFormatter: (v) => new Date(v).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' }) },
    {
      field: 'tariffState', headerName: 'State', width: 110,
      valueGetter: (_v, row) =>
        !row.isActive ? 'Inactive'
          : new Date(row.effectiveFrom) > new Date() ? 'Scheduled'
          : row.effectiveTo && new Date(row.effectiveTo) <= new Date() ? 'Expired'
          : 'Current',
      renderCell: ({ value }) => {
        const color = value === 'Current' ? '#1D8A5D' : value === 'Scheduled' ? '#3977A8' : '#9E9E9E';
        return <Typography variant="caption" fontWeight={800} sx={{ color }}>{value}</Typography>;
      },
    },
    {
      field: 'actions', headerName: 'Action', width: 120, sortable: false,
      renderCell: (p) => (
        <Button size="small" color="error" disabled={deactivateTariff.isPending} onClick={() => deactivateTariff.mutate(p.row.id)}>
          Deactivate
        </Button>
      ),
    },
  ];

  const userFormValid = userForm.name.trim() && userForm.email.trim() && userForm.password.length >= 8;

  return (
    <>
      <PageHeader
        eyebrow="CONTROL PLANE"
        title="Network administration"
        description="Manage stakeholder accounts and station tariff master data with full audit history."
      />

      {(createUser.isError || deactivate.isError || reactivate.isError || createTariff.isError || deactivateTariff.isError) && (
        <ErrorState error={createUser.error || deactivate.error || reactivate.error || createTariff.error || deactivateTariff.error} />
      )}

      {/* Summary stat row */}
      <Grid container spacing={1.5} sx={{ mb: 2.5 }}>
        <Grid size={{ xs: 6, sm: 3 }}>
          <Card>
            <CardContent sx={{ py: 2 }}>
              <Stack direction="row" spacing={1.5} alignItems="center">
                <Box sx={{ width: 36, height: 36, borderRadius: 2, bgcolor: '#EAF6EE', display: 'grid', placeItems: 'center' }}>
                  <PeopleRoundedIcon sx={{ color: '#176B4F', fontSize: 20 }} />
                </Box>
                <Box>
                  <Typography variant="caption" color="text.secondary">Total users</Typography>
                  <Typography variant="h4" fontWeight={900}>{users.data?.length || 0}</Typography>
                </Box>
              </Stack>
            </CardContent>
          </Card>
        </Grid>
        <Grid size={{ xs: 6, sm: 3 }}>
          <Card>
            <CardContent sx={{ py: 2 }}>
              <Stack direction="row" spacing={1.5} alignItems="center">
                <Box sx={{ width: 36, height: 36, borderRadius: 2, bgcolor: '#EAF6EE', display: 'grid', placeItems: 'center' }}>
                  <LockOpenRoundedIcon sx={{ color: '#176B4F', fontSize: 20 }} />
                </Box>
                <Box>
                  <Typography variant="caption" color="text.secondary">Active</Typography>
                  <Typography variant="h4" fontWeight={900}>{activeCount}</Typography>
                </Box>
              </Stack>
            </CardContent>
          </Card>
        </Grid>
        <Grid size={{ xs: 6, sm: 3 }}>
          <Card>
            <CardContent sx={{ py: 2 }}>
              <Stack direction="row" spacing={1.5} alignItems="center">
                <Box sx={{ width: 36, height: 36, borderRadius: 2, bgcolor: '#FCEDEC', display: 'grid', placeItems: 'center' }}>
                  <BlockRoundedIcon sx={{ color: '#B44D47', fontSize: 20 }} />
                </Box>
                <Box>
                  <Typography variant="caption" color="text.secondary">Deactivated</Typography>
                  <Typography variant="h4" fontWeight={900}>{inactiveCount}</Typography>
                </Box>
              </Stack>
            </CardContent>
          </Card>
        </Grid>
        <Grid size={{ xs: 6, sm: 3 }}>
          <Card>
            <CardContent sx={{ py: 2 }}>
              <Stack direction="row" spacing={1.5} alignItems="center">
                <Box sx={{ width: 36, height: 36, borderRadius: 2, bgcolor: '#E8F3FA', display: 'grid', placeItems: 'center' }}>
                  <ReceiptLongRoundedIcon sx={{ color: '#3977A8', fontSize: 20 }} />
                </Box>
                <Box>
                  <Typography variant="caption" color="text.secondary">Active tariffs</Typography>
                  <Typography variant="h4" fontWeight={900}>{activeTariffs}</Typography>
                </Box>
              </Stack>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      <Card>
        <Box sx={{ borderBottom: 1, borderColor: 'divider', px: 2 }}>
          <Tabs value={tab} onChange={(_, v) => setTab(v)}>
            <Tab label={`Users (${users.data?.length || 0})`} icon={<PeopleRoundedIcon sx={{ fontSize: 16 }} />} iconPosition="start" sx={{ minHeight: 52 }} />
            <Tab label={`Tariffs (${tariffs.data?.length || 0})`} icon={<ReceiptLongRoundedIcon sx={{ fontSize: 16 }} />} iconPosition="start" sx={{ minHeight: 52 }} />
          </Tabs>
        </Box>

        {tab === 0 && (
          <CardContent sx={{ p: 2.5 }}>
            <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ sm: 'center' }} sx={{ mb: 2 }} gap={1.5}>
              <Box>
                <Typography fontWeight={900}>User directory</Typography>
                <Typography color="text.secondary" variant="caption">Five role groups from the BRD — full RBAC enforcement at API layer</Typography>
              </Box>
              <Stack direction="row" spacing={1}>
                <TextField
                  size="small" placeholder="Search name, email, role…"
                  value={userSearch} onChange={(e) => setUserSearch(e.target.value)}
                  sx={{ minWidth: 240 }}
                  InputProps={{
                    startAdornment: <InputAdornment position="start"><SearchRoundedIcon sx={{ fontSize: 18, color: 'text.secondary' }} /></InputAdornment>,
                  }}
                />
                <Button variant="contained" startIcon={<PersonAddAltRoundedIcon />} onClick={() => setUserOpen(true)}>
                  Create user
                </Button>
              </Stack>
            </Stack>
            <Box sx={{ height: 510 }}>
              <DataGrid
                rows={filteredUsers} columns={userColumns}
                disableRowSelectionOnClick
                pageSizeOptions={[10, 25, 50]}
                initialState={{ pagination: { paginationModel: { pageSize: 10, page: 0 } } }}
                sx={{ border: 0, '& .MuiDataGrid-columnHeaders': { bgcolor: '#F7FAF8' } }}
              />
            </Box>
          </CardContent>
        )}

        {tab === 1 && (
          <CardContent sx={{ p: 2.5 }}>
            <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 2 }}>
              <Box>
                <Typography fontWeight={900}>Tariff master</Typography>
                <Typography color="text.secondary" variant="caption">Normal rate, peak-hour rate, idle fee and schedule per station</Typography>
              </Box>
              <Button variant="contained" startIcon={<PriceChangeRoundedIcon />} onClick={() => setTariffOpen(true)}>
                Add tariff
              </Button>
            </Stack>
            <Box sx={{ height: 510 }}>
              <DataGrid
                rows={tariffs.data || []} columns={tariffColumns}
                getRowId={(row) => row.id}
                disableRowSelectionOnClick
                pageSizeOptions={[10, 25]}
                initialState={{ pagination: { paginationModel: { pageSize: 10, page: 0 } } }}
                sx={{ border: 0, '& .MuiDataGrid-columnHeaders': { bgcolor: '#F7FAF8' } }}
              />
            </Box>
          </CardContent>
        )}
      </Card>

      {/* Create User dialog */}
      <Dialog open={userOpen} onClose={() => setUserOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle>Create a system user</DialogTitle>
        <DialogContent>
          <Stack spacing={1.8} sx={{ pt: 1 }}>
            <TextField
              label="Full name" value={userForm.name}
              onChange={(e) => setUserForm({ ...userForm, name: e.target.value })}
              required
            />
            <TextField
              label="Email" type="email" value={userForm.email}
              onChange={(e) => setUserForm({ ...userForm, email: e.target.value })}
              required
            />
            <TextField
              label="Temporary password" type="password" value={userForm.password}
              onChange={(e) => setUserForm({ ...userForm, password: e.target.value })}
              helperText="Minimum 8 characters"
              error={userForm.password.length > 0 && userForm.password.length < 8}
              required
            />
            <TextField
              label="Phone (optional)" value={userForm.phone}
              onChange={(e) => setUserForm({ ...userForm, phone: e.target.value })}
            />
            <TextField
              select label="Role" value={userForm.roleCode}
              onChange={(e) => setUserForm({ ...userForm, roleCode: e.target.value })}
            >
              {ROLE_OPTIONS.map((r) => (
                <MenuItem key={r} value={r}>
                  <Box>
                    <Typography variant="body2" fontWeight={700}>{r.replaceAll('_', ' ')}</Typography>
                    <Typography variant="caption" color="text.secondary">{ROLE_DESCRIPTIONS[r]}</Typography>
                  </Box>
                </MenuItem>
              ))}
            </TextField>
            <Alert severity="warning" sx={{ fontSize: 11 }}>
              Share the temporary password through a secure out-of-band channel. The user should change it on first sign-in.
            </Alert>
          </Stack>
        </DialogContent>
        <DialogActions sx={{ p: 2 }}>
          <Button color="inherit" onClick={() => setUserOpen(false)}>Cancel</Button>
          <Button variant="contained" disabled={!userFormValid || createUser.isPending} onClick={() => createUser.mutate()}>
            {createUser.isPending ? 'Creating…' : 'Create account'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Create Tariff dialog */}
      <Dialog open={tariffOpen} onClose={() => setTariffOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle>Create station tariff</DialogTitle>
        <DialogContent>
          <Stack spacing={1.5} sx={{ pt: 1 }}>
            <TextField
              select label="Station" value={tariffForm.stationId}
              onChange={(e) => setTariffForm({ ...tariffForm, stationId: e.target.value })}
              required
            >
              {(stations.data || []).map((s) => (
                <MenuItem value={s.id} key={s.id}>{s.name} · {s.city}</MenuItem>
              ))}
            </TextField>
            <TextField
              label="Tariff name" value={tariffForm.name}
              onChange={(e) => setTariffForm({ ...tariffForm, name: e.target.value })}
            />
            <Grid container spacing={1}>
              <Grid size={6}>
                <TextField label="Normal rate / kWh" type="number" value={tariffForm.baseRatePerKwh}
                  onChange={(e) => setTariffForm({ ...tariffForm, baseRatePerKwh: e.target.value })}
                  InputProps={{ startAdornment: <InputAdornment position="start">₹</InputAdornment> }}
                />
              </Grid>
              <Grid size={6}>
                <TextField label="Peak rate / kWh" type="number" value={tariffForm.peakRatePerKwh}
                  onChange={(e) => setTariffForm({ ...tariffForm, peakRatePerKwh: e.target.value })}
                  InputProps={{ startAdornment: <InputAdornment position="start">₹</InputAdornment> }}
                />
              </Grid>
              <Grid size={6}>
                <TextField label="Peak starts" type="time" value={tariffForm.peakStartTime}
                  onChange={(e) => setTariffForm({ ...tariffForm, peakStartTime: e.target.value })}
                  InputLabelProps={{ shrink: true }}
                />
              </Grid>
              <Grid size={6}>
                <TextField label="Peak ends" type="time" value={tariffForm.peakEndTime}
                  onChange={(e) => setTariffForm({ ...tariffForm, peakEndTime: e.target.value })}
                  InputLabelProps={{ shrink: true }}
                />
              </Grid>
            </Grid>
            <TextField
              label="Idle fee per minute" type="number" value={tariffForm.idleFeePerMinute}
              onChange={(e) => setTariffForm({ ...tariffForm, idleFeePerMinute: e.target.value })}
              InputProps={{ startAdornment: <InputAdornment position="start">₹</InputAdornment> }}
              helperText="Applied after a 10-minute grace period post-session stop"
            />
            <Alert severity="info">
              The new tariff begins at its effective time. Preceding tariffs remain applicable for historical invoices (tariff snapshot preserved).
            </Alert>
          </Stack>
        </DialogContent>
        <DialogActions sx={{ p: 2 }}>
          <Button color="inherit" onClick={() => setTariffOpen(false)}>Cancel</Button>
          <Button variant="contained" onClick={() => createTariff.mutate()} disabled={!tariffForm.stationId || createTariff.isPending}>
            {createTariff.isPending ? 'Saving…' : 'Save tariff'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Toast notifications */}
      <Snackbar
        open={Boolean(toast)} onClose={() => setToast('')} autoHideDuration={5000}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        <Alert severity="success" onClose={() => setToast('')} sx={{ minWidth: 320 }}>{toast}</Alert>
      </Snackbar>
    </>
  );
}
