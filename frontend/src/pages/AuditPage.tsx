import { useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  Alert, Box, Button, Card, CardContent, Chip, FormControl, Grid, InputLabel, MenuItem,
  Select, Stack, TextField, Tooltip, Typography,
} from '@mui/material';
import { DataGrid, GridColDef } from '@mui/x-data-grid';
import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
import HistoryRoundedIcon from '@mui/icons-material/HistoryRounded';
import GppGoodRoundedIcon from '@mui/icons-material/GppGoodRounded';
import { api } from '../app/apiClient';
import { PageHeader } from '../components/PageHeader';
import { ErrorState, LoadingState } from '../components/feedback';

interface AuditRecord {
  id: string;
  action: string;
  entity: string;
  entityId: string | null;
  actorId: string | null;
  actor: { name: string; email: string } | null;
  metadata: Record<string, unknown> | null;
  ipAddress: string | null;
  createdAt: string;
}

const actionColor: Record<string, string> = {
  CREATE: '#176B4F',
  CANCEL: '#B7791F',
  RESCHEDULE: '#3977A8',
  START: '#16845B',
  STOP: '#6B7E8F',
  DISCONNECT: '#7A5BB5',
  MOCK_PAYMENT: '#1A6B8F',
  REGISTER: '#176B4F',
  DEACTIVATE: '#B53028',
};

export function AuditPage() {
  const [entity, setEntity] = useState('');
  const [action, setAction] = useState('');
  const [actorSearch, setActorSearch] = useState('');

  const query = useQuery({
    queryKey: ['audit-logs', entity, action],
    queryFn: async () => (await api.get<AuditRecord[]>('/audit', {
      params: { entity: entity || undefined, action: action || undefined, take: 500 },
    })).data,
    placeholderData: keepPreviousData,
  });

  const data = (query.data || []).filter((row) => {
    if (!actorSearch) return true;
    const name = row.actor?.name?.toLowerCase() || '';
    const email = row.actor?.email?.toLowerCase() || '';
    return name.includes(actorSearch.toLowerCase()) || email.includes(actorSearch.toLowerCase());
  });

  const columns: GridColDef<AuditRecord>[] = [
    {
      field: 'createdAt', headerName: 'Timestamp', minWidth: 185, flex: 1,
      valueFormatter: (value) => new Date(value).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'medium' }),
    },
    {
      field: 'actor', headerName: 'Actor', minWidth: 170, flex: 1,
      valueGetter: (_value, row) => row.actor?.name || 'System',
      renderCell: ({ row }) => (
        <Tooltip title={row.actor?.email || 'System process'}>
          <Stack direction="row" spacing={.6} alignItems="center">
            <Box sx={{ width: 6, height: 6, borderRadius: '50%', bgcolor: row.actor ? '#176B4F' : '#9AA69F', flexShrink: 0 }} />
            <Typography variant="caption" fontWeight={row.actor ? 700 : 500}>{row.actor?.name || 'System'}</Typography>
          </Stack>
        </Tooltip>
      ),
    },
    {
      field: 'action', headerName: 'Action', minWidth: 150,
      renderCell: ({ value }) => (
        <Chip
          size="small"
          variant="outlined"
          label={String(value).replaceAll('_', ' ')}
          sx={{ borderColor: actionColor[String(value)] || '#DDE6E0', color: actionColor[String(value)] || '#52645A', fontWeight: 800 }}
        />
      ),
    },
    { field: 'entity', headerName: 'Entity', minWidth: 155 },
    { field: 'entityId', headerName: 'Entity ID', minWidth: 220, flex: 1 },
    {
      field: 'metadata', headerName: 'Event details', minWidth: 230, flex: 1.4,
      valueGetter: (_value, row) => row.metadata ? JSON.stringify(row.metadata) : '—',
    },
  ];

  if (query.isLoading) return <LoadingState />;
  if (query.isError) return <ErrorState error={query.error} />;

  const distinctEntities = [...new Set((query.data || []).map((r) => r.entity))].sort();
  const distinctActions = [...new Set((query.data || []).map((r) => r.action))].sort();
  const systemEvents = data.filter((r) => !r.actorId).length;

  return (
    <>
      <PageHeader
        eyebrow="GOVERNANCE · AUDITABILITY"
        title="Activity audit"
        description="Review traceable administrative and operational events across the charging network."
      />

      <Alert severity="info" sx={{ mb: 2 }}>
        Audit records are append-only from the application workflows. This screen is restricted to <strong>administrators</strong> and <strong>operations managers</strong>.
      </Alert>

      {/* Summary cards */}
      <Grid container spacing={1.5} sx={{ mb: 2.5 }}>
        <Grid size={{ xs: 12, sm: 4 }}>
          <Card>
            <CardContent sx={{ py: 2 }}>
              <Stack direction="row" spacing={1.5} alignItems="center">
                <Box sx={{ width: 36, height: 36, borderRadius: 2, bgcolor: '#EAF6EE', color: '#176B4F', display: 'grid', placeItems: 'center' }}>
                  <HistoryRoundedIcon fontSize="small" />
                </Box>
                <Box>
                  <Typography variant="caption" color="text.secondary">Events returned</Typography>
                  <Typography variant="h4" fontWeight={900}>{data.length}</Typography>
                </Box>
              </Stack>
            </CardContent>
          </Card>
        </Grid>
        <Grid size={{ xs: 12, sm: 4 }}>
          <Card>
            <CardContent sx={{ py: 2 }}>
              <Stack direction="row" spacing={1.5} alignItems="center">
                <Box sx={{ width: 36, height: 36, borderRadius: 2, bgcolor: '#E8F3FA', color: '#3977A8', display: 'grid', placeItems: 'center' }}>
                  <GppGoodRoundedIcon fontSize="small" />
                </Box>
                <Box>
                  <Typography variant="caption" color="text.secondary">Distinct entities</Typography>
                  <Typography variant="h4" fontWeight={900}>{new Set(data.map((r) => r.entity)).size}</Typography>
                </Box>
              </Stack>
            </CardContent>
          </Card>
        </Grid>
        <Grid size={{ xs: 12, sm: 4 }}>
          <Card>
            <CardContent sx={{ py: 2 }}>
              <Stack direction="row" spacing={1.5} alignItems="center">
                <Box sx={{ width: 36, height: 36, borderRadius: 2, bgcolor: '#FFF5DA', color: '#B7791F', display: 'grid', placeItems: 'center' }}>
                  <HistoryRoundedIcon fontSize="small" />
                </Box>
                <Box>
                  <Typography variant="caption" color="text.secondary">System events</Typography>
                  <Typography variant="h4" fontWeight={900}>{systemEvents}</Typography>
                </Box>
              </Stack>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      <Card>
        <CardContent>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ mb: 2 }} flexWrap="wrap">
            <FormControl size="small" sx={{ minWidth: 190 }}>
              <InputLabel>Entity</InputLabel>
              <Select value={entity} label="Entity" onChange={(e) => setEntity(e.target.value)}>
                <MenuItem value="">All entities</MenuItem>
                {distinctEntities.map((v) => <MenuItem key={v} value={v}>{v}</MenuItem>)}
              </Select>
            </FormControl>
            <FormControl size="small" sx={{ minWidth: 190 }}>
              <InputLabel>Action</InputLabel>
              <Select value={action} label="Action" onChange={(e) => setAction(e.target.value)}>
                <MenuItem value="">All actions</MenuItem>
                {distinctActions.map((v) => <MenuItem key={v} value={v}>{v.replaceAll('_', ' ')}</MenuItem>)}
              </Select>
            </FormControl>
            <TextField
              size="small"
              placeholder="Search by actor name or email…"
              value={actorSearch}
              onChange={(e) => setActorSearch(e.target.value)}
              sx={{ minWidth: 240 }}
              InputProps={{ startAdornment: <SearchRoundedIcon sx={{ color: 'text.secondary', mr: 1, fontSize: 18 }} /> }}
            />
            <Box sx={{ flex: 1 }} />
            {(entity || action || actorSearch) && (
              <Button size="small" onClick={() => { setEntity(''); setAction(''); setActorSearch(''); }}>Clear filters</Button>
            )}
            <Typography variant="caption" color="text.secondary" alignSelf="center">
              Showing {data.length} of {query.data?.length || 0} events
            </Typography>
          </Stack>

          <DataGrid
            rows={data}
            columns={columns}
            getRowId={(row) => row.id}
            autoHeight
            density="compact"
            disableRowSelectionOnClick
            pageSizeOptions={[10, 25, 50, 100]}
            initialState={{ pagination: { paginationModel: { pageSize: 25, page: 0 } } }}
            sx={{ border: 0, '& .MuiDataGrid-columnHeaders': { bgcolor: '#F6F9F7' } }}
          />
        </CardContent>
      </Card>
    </>
  );
}
