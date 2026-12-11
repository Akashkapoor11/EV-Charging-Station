import { useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  Alert, Box, Button, Card, CardContent, Chip, FormControl, Grid, InputLabel, LinearProgress,
  MenuItem, Select, Stack, Tab, Tabs, Tooltip, Typography,
} from '@mui/material';
import { DataGrid, GridColDef } from '@mui/x-data-grid';
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart,
  ResponsiveContainer, Tooltip as RechartTooltip, XAxis, YAxis,
} from 'recharts';
import FileDownloadRoundedIcon from '@mui/icons-material/FileDownloadRounded';
import TrendingUpRoundedIcon from '@mui/icons-material/TrendingUpRounded';
import BoltRoundedIcon from '@mui/icons-material/BoltRounded';
import ReceiptLongRoundedIcon from '@mui/icons-material/ReceiptLongRounded';
import BugReportRoundedIcon from '@mui/icons-material/BugReportRounded';
import { api } from '../app/apiClient';
import { PageHeader } from '../components/PageHeader';
import { LoadingState, ErrorState } from '../components/feedback';

const currency = (v: number) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(v || 0);
const chartColors = ['#1D8A5D', '#5C9FB1', '#D5A14C', '#C7655C', '#8C78B7', '#3D7A5A', '#B07A3A'];
const durationLabel = (minutes: number) => `${Math.floor((minutes || 0) / 60)}h ${(minutes || 0) % 60}m`;

function exportCsv(filename: string, rows: Record<string, unknown>[]) {
  if (!rows.length) return;
  const headers = Object.keys(rows[0]);
  const csvContent = [
    headers.join(','),
    ...rows.map((row) => headers.map((h) => JSON.stringify(row[h] ?? '')).join(',')),
  ].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}

const PERIODS = [
  { label: '7 days', value: 7 },
  { label: '30 days', value: 30 },
  { label: '90 days', value: 90 },
];

// Custom Recharts tooltip
function ChartTooltipContent({ active, payload, label, formatter }: any) {
  if (!active || !payload?.length) return null;
  return (
    <Box sx={{ bgcolor: '#fff', border: '1px solid #E6ECE7', borderRadius: 2, p: 1.4, boxShadow: '0 4px 16px rgba(0,0,0,.08)' }}>
      {label && <Typography variant="caption" fontWeight={800} sx={{ display: 'block', mb: .5 }}>{label}</Typography>}
      {payload.map((entry: any, i: number) => (
        <Stack key={i} direction="row" spacing={1} alignItems="center">
          <Box sx={{ width: 8, height: 8, bgcolor: entry.color, borderRadius: '50%' }} />
          <Typography variant="caption" color="text.secondary">{entry.name}:</Typography>
          <Typography variant="caption" fontWeight={800}>{formatter ? formatter(entry.value, entry.name) : entry.value}</Typography>
        </Stack>
      ))}
    </Box>
  );
}

export function ReportsPage() {
  const [days, setDays] = useState(30);
  const [chartTab, setChartTab] = useState(0);

  const dashboard = useQuery({
    queryKey: ['dashboard', days],
    queryFn: async () => (await api.get('/reports/dashboard', { params: { days } })).data,
    placeholderData: keepPreviousData,
  });
  const utilization = useQuery({
    queryKey: ['reports-utilization', days],
    queryFn: async () => (await api.get('/reports/utilization', { params: { days } })).data,
    placeholderData: keepPreviousData,
  });
  const revenue = useQuery({
    queryKey: ['reports-revenue', days],
    queryFn: async () => (await api.get('/reports/revenue', { params: { days } })).data,
    placeholderData: keepPreviousData,
  });
  const faults = useQuery({
    queryKey: ['reports-faults'],
    queryFn: async () => (await api.get('/reports/faults')).data,
  });
  const bookings = useQuery({
    queryKey: ['reports-bookings', days],
    queryFn: async () => (await api.get('/reports/bookings', { params: { days } })).data,
    placeholderData: keepPreviousData,
  });

  const isLoading = dashboard.isLoading || utilization.isLoading || revenue.isLoading || faults.isLoading || bookings.isLoading;
  if (isLoading) return <LoadingState />;
  const error = dashboard.error || utilization.error || revenue.error || faults.error || bookings.error;
  if (error) return <ErrorState error={error} />;

  const d = dashboard.data;
  const chargerData = Object.entries(d.chargers?.byStatus || {}).map(([name, value]) => ({
    name: name.replaceAll('_', ' '), value: value as number,
  }));
  const bookingStatusData = Object.entries(d.bookings?.byStatus || bookings.data?.counts || {}).map(([name, value]) => ({
    name: name.replaceAll('_', ' '), value: value as number,
  }));

  const dailySeries: Array<{ day: string; energy: number; revenue: number; sessions: number }> =
    (d.daily || []).map((pt: any) => ({
      day: new Date(pt.day || pt.date || '').toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }),
      energy: Number(pt.energyKwh ?? pt.energy ?? 0),
      revenue: Number(pt.revenue ?? 0),
      sessions: Number(pt.sessions ?? 0),
    }));

  // Utilization rows with uptime %
  const utilRows = (utilization.data || []).map((station: any) => ({
    ...station,
    uptimePercent: station.utilizationPercent ?? station.uptime ?? 0,
  }));
  const dayPartRows = (utilization.data || []).flatMap((station: any) =>
    (station.byTimeOfDay || []).map((part: any) => ({
      id: `${station.stationId}-${part.dayPart}`,
      station: station.station, city: station.city,
      dayPart: part.label || part.dayPart,
      usedMinutes: part.usedMinutes, capacityMinutes: part.capacityMinutes,
      utilizationPercent: part.utilizationPercent,
    }))
  );

  const collectionRate = d.billedRevenue > 0
    ? Math.round((d.paidRevenue / d.billedRevenue) * 100)
    : 0;

  const utilColumns: GridColDef[] = [
    { field: 'station', headerName: 'Station', flex: 1.3, minWidth: 180 },
    { field: 'city', headerName: 'City', width: 130 },
    { field: 'chargerCount', headerName: 'Chargers', width: 100 },
    { field: 'usedMinutes', headerName: 'Used (min)', width: 120 },
    {
      field: 'uptimePercent', headerName: 'Utilization', width: 160,
      renderCell: ({ value }) => (
        <Stack direction="row" alignItems="center" spacing={1} sx={{ width: '100%' }}>
          <LinearProgress
            variant="determinate" value={Math.min(100, Number(value))}
            sx={{ flex: 1, height: 6, borderRadius: 4, bgcolor: '#E9EFEB', '& .MuiLinearProgress-bar': { bgcolor: '#1D8A5D' } }}
          />
          <Typography variant="caption" fontWeight={800}>{Number(value).toFixed(1)}%</Typography>
        </Stack>
      ),
    },
  ];
  const dayPartColumns: GridColDef[] = [
    { field: 'station', headerName: 'Station', flex: 1.2, minWidth: 170 },
    { field: 'city', headerName: 'City', width: 120 },
    { field: 'dayPart', headerName: 'Time of day', flex: 1, minWidth: 160 },
    { field: 'usedMinutes', headerName: 'Used (min)', width: 115 },
    { field: 'capacityMinutes', headerName: 'Capacity (min)', width: 130 },
    { field: 'utilizationPercent', headerName: 'Utilization', width: 110, valueFormatter: (v) => `${Number(v).toFixed(1)}%` },
  ];
  const revenueColumns: GridColDef[] = [
    { field: 'station', headerName: 'Station', flex: 1, minWidth: 160 },
    { field: 'city', headerName: 'City', width: 120 },
    { field: 'sessions', headerName: 'Sessions', width: 90 },
    { field: 'energyKwh', headerName: 'Energy (kWh)', width: 125, valueFormatter: (v) => `${Number(v).toFixed(1)}` },
    { field: 'revenue', headerName: 'Billed', width: 120, valueFormatter: (v) => currency(Number(v)) },
    { field: 'paidRevenue', headerName: 'Collected', width: 120, valueFormatter: (v) => currency(Number(v)) },
    {
      field: 'collectionRate', headerName: 'Collection %', width: 120,
      valueGetter: (_v, row) => row.revenue > 0 ? Math.round((row.paidRevenue / row.revenue) * 100) : 0,
      valueFormatter: (v) => `${v}%`,
    },
  ];

  return (
    <>
      <PageHeader
        eyebrow="OPERATIONS INTELLIGENCE"
        title="Network reports"
        description="Utilization, revenue, charging activity, fault downtime and booking outcomes for the selected reporting period."
      />

      {/* Period selector */}
      <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 2.5 }} flexWrap="wrap" gap={1}>
        <FormControl size="small" sx={{ minWidth: 150 }}>
          <InputLabel>Reporting period</InputLabel>
          <Select value={days} label="Reporting period" onChange={(e) => setDays(Number(e.target.value))}>
            {PERIODS.map((p) => <MenuItem key={p.value} value={p.value}>{p.label}</MenuItem>)}
          </Select>
        </FormControl>
        <Stack direction="row" spacing={1}>
          <Tooltip title="Export revenue data as CSV">
            <Button
              size="small" variant="outlined" startIcon={<FileDownloadRoundedIcon />}
              onClick={() => exportCsv(`revenue-${days}d.csv`, revenue.data || [])}
            >
              Export revenue
            </Button>
          </Tooltip>
          <Tooltip title="Export utilization data as CSV">
            <Button
              size="small" variant="outlined" startIcon={<FileDownloadRoundedIcon />}
              onClick={() => exportCsv(`utilization-${days}d.csv`, utilRows)}
            >
              Export utilization
            </Button>
          </Tooltip>
        </Stack>
      </Stack>

      {/* KPI summary cards */}
      <Grid container spacing={2} sx={{ mb: 2.5 }}>
        <Grid size={{ xs: 6, md: 3 }}>
          <Card sx={{ borderTop: '3px solid #1D8A5D' }}>
            <CardContent sx={{ p: 2.2 }}>
              <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 1 }}>
                <Box sx={{ width: 30, height: 30, bgcolor: '#E7F5EC', borderRadius: 1.5, display: 'grid', placeItems: 'center' }}>
                  <BoltRoundedIcon sx={{ color: '#1D8A5D', fontSize: 17 }} />
                </Box>
                <Typography variant="caption" color="text.secondary" fontWeight={700}>Energy delivered</Typography>
              </Stack>
              <Typography variant="h4" fontWeight={900}>{Number(d.energyDeliveredKwh || 0).toFixed(1)}</Typography>
              <Typography variant="caption" color="text.secondary">kWh · last {d.periodDays || days} days</Typography>
            </CardContent>
          </Card>
        </Grid>
        <Grid size={{ xs: 6, md: 3 }}>
          <Card sx={{ borderTop: '3px solid #3977A8' }}>
            <CardContent sx={{ p: 2.2 }}>
              <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 1 }}>
                <Box sx={{ width: 30, height: 30, bgcolor: '#E8F3FA', borderRadius: 1.5, display: 'grid', placeItems: 'center' }}>
                  <ReceiptLongRoundedIcon sx={{ color: '#3977A8', fontSize: 17 }} />
                </Box>
                <Typography variant="caption" color="text.secondary" fontWeight={700}>Billed revenue</Typography>
              </Stack>
              <Typography variant="h4" fontWeight={900}>{currency(d.billedRevenue || 0)}</Typography>
              <Stack direction="row" alignItems="center" spacing={.8}>
                <Typography variant="caption" color="text.secondary">Collected {currency(d.paidRevenue || 0)}</Typography>
                <Chip
                  size="small" label={`${collectionRate}%`}
                  sx={{
                    height: 18, fontSize: 10, fontWeight: 800,
                    bgcolor: collectionRate >= 80 ? '#E7F5EC' : '#FFF4E1',
                    color: collectionRate >= 80 ? '#176B4F' : '#A66D18',
                  }}
                />
              </Stack>
            </CardContent>
          </Card>
        </Grid>
        <Grid size={{ xs: 6, md: 3 }}>
          <Card sx={{ borderTop: '3px solid #C7655C' }}>
            <CardContent sx={{ p: 2.2 }}>
              <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 1 }}>
                <Box sx={{ width: 30, height: 30, bgcolor: '#FCEDEC', borderRadius: 1.5, display: 'grid', placeItems: 'center' }}>
                  <BugReportRoundedIcon sx={{ color: '#C7655C', fontSize: 17 }} />
                </Box>
                <Typography variant="caption" color="text.secondary" fontWeight={700}>Open fault tickets</Typography>
              </Stack>
              <Typography variant="h4" fontWeight={900}>{faults.data?.openCount ?? 0}</Typography>
              <Typography variant="caption" color="text.secondary">
                {faults.data?.criticalCount ?? 0} critical · {durationLabel(faults.data?.openDowntimeMinutes ?? 0)} open downtime
              </Typography>
            </CardContent>
          </Card>
        </Grid>
        <Grid size={{ xs: 6, md: 3 }}>
          <Card sx={{ borderTop: '3px solid #D5A14C' }}>
            <CardContent sx={{ p: 2.2 }}>
              <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 1 }}>
                <Box sx={{ width: 30, height: 30, bgcolor: '#FFF4E1', borderRadius: 1.5, display: 'grid', placeItems: 'center' }}>
                  <TrendingUpRoundedIcon sx={{ color: '#D5A14C', fontSize: 17 }} />
                </Box>
                <Typography variant="caption" color="text.secondary" fontWeight={700}>Unpaid invoices</Typography>
              </Stack>
              <Typography variant="h4" fontWeight={900}>{d.unpaidInvoices ?? 0}</Typography>
              <Typography variant="caption" color="text.secondary">Awaiting mock settlement</Typography>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Trend charts */}
      <Card sx={{ mb: 2.5 }}>
        <CardContent sx={{ p: 2.5 }}>
          <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ sm: 'center' }} sx={{ mb: 2 }} gap={1}>
            <Box>
              <Typography fontWeight={900} variant="h6">Daily network activity</Typography>
              <Typography color="text.secondary" variant="caption">Energy delivered and revenue trend over the reporting period</Typography>
            </Box>
            <Box sx={{ borderBottom: 1, borderColor: 'divider' }}>
              <Tabs value={chartTab} onChange={(_, v) => setChartTab(v)} sx={{ minHeight: 36 }}>
                <Tab label="Energy (kWh)" sx={{ fontSize: 11, minHeight: 36, py: 0 }} />
                <Tab label="Revenue (₹)" sx={{ fontSize: 11, minHeight: 36, py: 0 }} />
                <Tab label="Sessions" sx={{ fontSize: 11, minHeight: 36, py: 0 }} />
              </Tabs>
            </Box>
          </Stack>
          {dailySeries.length > 0 ? (
            <Box sx={{ height: 240 }}>
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={dailySeries} margin={{ top: 5, right: 15, bottom: 5, left: 0 }}>
                  <defs>
                    <linearGradient id="colorEnergy" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#1D8A5D" stopOpacity={0.18} />
                      <stop offset="95%" stopColor="#1D8A5D" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="colorRevenue" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#3977A8" stopOpacity={0.18} />
                      <stop offset="95%" stopColor="#3977A8" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="colorSessions" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#D5A14C" stopOpacity={0.18} />
                      <stop offset="95%" stopColor="#D5A14C" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="#E9EFEB" vertical={false} />
                  <XAxis dataKey="day" tick={{ fontSize: 10 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 10 }} axisLine={false} tickLine={false} />
                  <RechartTooltip
                    content={<ChartTooltipContent
                      formatter={
                        chartTab === 1
                          ? (v: number) => currency(v)
                          : chartTab === 0
                            ? (v: number) => `${v.toFixed(1)} kWh`
                            : (v: number) => `${v} sessions`
                      }
                    />}
                  />
                  {chartTab === 0 && (
                    <Area type="monotone" dataKey="energy" name="Energy" stroke="#1D8A5D" strokeWidth={2} fill="url(#colorEnergy)" dot={false} />
                  )}
                  {chartTab === 1 && (
                    <Area type="monotone" dataKey="revenue" name="Revenue" stroke="#3977A8" strokeWidth={2} fill="url(#colorRevenue)" dot={false} />
                  )}
                  {chartTab === 2 && (
                    <Area type="monotone" dataKey="sessions" name="Sessions" stroke="#D5A14C" strokeWidth={2} fill="url(#colorSessions)" dot={false} />
                  )}
                </AreaChart>
              </ResponsiveContainer>
            </Box>
          ) : (
            <Alert severity="info">No daily data available for this period yet.</Alert>
          )}
        </CardContent>
      </Card>

      {/* Charger status pie + Station revenue bar */}
      <Grid container spacing={2.5} sx={{ mb: 2.5 }}>
        <Grid size={{ xs: 12, md: 5 }}>
          <Card sx={{ height: '100%' }}>
            <CardContent sx={{ p: 2.5 }}>
              <Typography fontWeight={900} variant="h6">Charger status mix</Typography>
              <Typography color="text.secondary" variant="caption">Current operational state across all network chargers</Typography>
              <Box sx={{ height: 230, mt: 1 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={chargerData} dataKey="value" nameKey="name" innerRadius={55} outerRadius={90} paddingAngle={3}>
                      {chargerData.map((_, i) => <Cell key={i} fill={chartColors[i % chartColors.length]} />)}
                    </Pie>
                    <RechartTooltip />
                  </PieChart>
                </ResponsiveContainer>
              </Box>
              <Stack spacing={.8}>
                {chargerData.map((x, i) => (
                  <Stack direction="row" justifyContent="space-between" key={x.name}>
                    <Stack direction="row" alignItems="center" spacing={1}>
                      <Box sx={{ width: 9, height: 9, bgcolor: chartColors[i % chartColors.length], borderRadius: '50%' }} />
                      <Typography variant="caption">{x.name}</Typography>
                    </Stack>
                    <Typography variant="caption" fontWeight={900}>{x.value}</Typography>
                  </Stack>
                ))}
              </Stack>
            </CardContent>
          </Card>
        </Grid>
        <Grid size={{ xs: 12, md: 7 }}>
          <Card sx={{ height: '100%' }}>
            <CardContent sx={{ p: 2.5 }}>
              <Stack direction="row" justifyContent="space-between" alignItems="flex-start" sx={{ mb: 1 }}>
                <Box>
                  <Typography fontWeight={900} variant="h6">Station revenue</Typography>
                  <Typography color="text.secondary" variant="caption">Billed vs collected revenue by station</Typography>
                </Box>
                <Tooltip title="Export station revenue CSV">
                  <Button size="small" startIcon={<FileDownloadRoundedIcon />} onClick={() => exportCsv('station-revenue.csv', revenue.data || [])}>
                    Export
                  </Button>
                </Tooltip>
              </Stack>
              <Box sx={{ height: 310, mt: 1 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={revenue.data || []} margin={{ top: 10, right: 10, bottom: 40, left: 0 }}>
                    <CartesianGrid stroke="#E9EFEB" vertical={false} />
                    <XAxis dataKey="station" angle={-20} textAnchor="end" interval={0} tick={{ fontSize: 10 }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 10 }} axisLine={false} tickLine={false} />
                    <RechartTooltip formatter={(v: any) => [currency(Number(v)), '']} />
                    <Legend verticalAlign="top" height={28} wrapperStyle={{ fontSize: 11 }} />
                    <Bar dataKey="revenue" name="Billed" fill="#1D8A5D" radius={[5, 5, 0, 0]} />
                    <Bar dataKey="paidRevenue" name="Collected" fill="#B7EF79" radius={[5, 5, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </Box>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Booking outcomes + open faults */}
      <Grid container spacing={2.5} sx={{ mb: 2.5 }}>
        <Grid size={{ xs: 12, lg: 6 }}>
          <Card sx={{ height: '100%' }}>
            <CardContent sx={{ p: 2.5 }}>
              <Typography fontWeight={900} variant="h6" sx={{ mb: 1.5 }}>Booking outcomes</Typography>
              <Box sx={{ height: 200 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={bookingStatusData} layout="vertical" margin={{ left: 10, right: 20, top: 5, bottom: 5 }}>
                    <XAxis type="number" tick={{ fontSize: 10 }} axisLine={false} tickLine={false} />
                    <YAxis type="category" dataKey="name" tick={{ fontSize: 11 }} axisLine={false} tickLine={false} width={90} />
                    <RechartTooltip />
                    <Bar dataKey="value" name="Bookings" radius={[0, 5, 5, 0]}>
                      {bookingStatusData.map((_, i) => <Cell key={i} fill={chartColors[i % chartColors.length]} />)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </Box>
              <Stack direction="row" flexWrap="wrap" gap={1} sx={{ mt: 1.5 }}>
                {Object.entries(bookings.data?.counts || {}).map(([key, value]) => (
                  <Chip key={key} label={`${key.replaceAll('_', ' ')} · ${value}`} size="small" sx={{ fontWeight: 700 }} />
                ))}
              </Stack>
            </CardContent>
          </Card>
        </Grid>
        <Grid size={{ xs: 12, lg: 6 }}>
          <Card sx={{ height: '100%' }}>
            <CardContent sx={{ p: 2.5 }}>
              <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1.5 }}>
                <Typography fontWeight={900} variant="h6">Open maintenance issues</Typography>
                <Typography variant="caption" color="text.secondary">All-time downtime: {durationLabel(faults.data?.totalDowntimeMinutes ?? 0)}</Typography>
              </Stack>
              {(faults.data?.tickets || []).slice(0, 5).map((ticket: any) => (
                <Stack key={ticket.id} direction="row" justifyContent="space-between" alignItems="center" sx={{ py: 1.1, borderBottom: '1px solid #EEF2EF' }}>
                  <Box>
                    <Typography variant="body2" fontWeight={800}>{ticket.ticketNo}</Typography>
                    <Typography variant="caption" color="text.secondary">{ticket.charger?.station?.name} · {ticket.charger?.chargerCode}</Typography>
                  </Box>
                  <Chip
                    size="small"
                    color={ticket.priority === 'CRITICAL' || ticket.priority === 'HIGH' ? 'error' : 'warning'}
                    label={ticket.priority}
                    sx={{ fontWeight: 800 }}
                  />
                </Stack>
              ))}
              {!faults.data?.tickets?.length && (
                <Alert severity="success" sx={{ mt: 1 }}>No open faults in the maintenance queue.</Alert>
              )}
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Utilization tables */}
      <Card sx={{ mb: 2.5 }}>
        <CardContent sx={{ p: 2.5 }}>
          <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1 }}>
            <Box>
              <Typography variant="h6" fontWeight={900}>Utilization by station</Typography>
              <Typography variant="caption" color="text.secondary">
                Charging minutes divided by charger capacity minutes in the reporting period
              </Typography>
            </Box>
            <Tooltip title="Export utilization CSV">
              <Button size="small" startIcon={<FileDownloadRoundedIcon />} onClick={() => exportCsv(`util-station-${days}d.csv`, utilRows)}>
                Export
              </Button>
            </Tooltip>
          </Stack>
          <Box sx={{ height: 390, mt: 1 }}>
            <DataGrid
              rows={utilRows} columns={utilColumns}
              getRowId={(r) => r.stationId}
              pageSizeOptions={[10, 25]} initialState={{ pagination: { paginationModel: { pageSize: 10, page: 0 } } }}
              sx={{ border: 0, '& .MuiDataGrid-columnHeaders': { bgcolor: '#F6F9F7' } }}
            />
          </Box>
        </CardContent>
      </Card>

      <Card sx={{ mb: 2.5 }}>
        <CardContent sx={{ p: 2.5 }}>
          <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1 }}>
            <Box>
              <Typography variant="h6" fontWeight={900}>Utilization by time of day</Typography>
              <Typography variant="caption" color="text.secondary">
                Night 00:00–05:59 · Morning 06:00–11:59 · Afternoon 12:00–17:59 · Evening 18:00–23:59
              </Typography>
            </Box>
            <Tooltip title="Export day-part CSV">
              <Button size="small" startIcon={<FileDownloadRoundedIcon />} onClick={() => exportCsv(`util-daypart-${days}d.csv`, dayPartRows)}>
                Export
              </Button>
            </Tooltip>
          </Stack>
          <Box sx={{ height: 390, mt: 1 }}>
            <DataGrid
              rows={dayPartRows} columns={dayPartColumns}
              getRowId={(r) => r.id}
              pageSizeOptions={[10, 20]} initialState={{ pagination: { paginationModel: { pageSize: 10, page: 0 } } }}
              sx={{ border: 0, '& .MuiDataGrid-columnHeaders': { bgcolor: '#F6F9F7' } }}
            />
          </Box>
        </CardContent>
      </Card>

      <Card>
        <CardContent sx={{ p: 2.5 }}>
          <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1 }}>
            <Box>
              <Typography variant="h6" fontWeight={900}>Revenue and energy by station</Typography>
              <Typography variant="caption" color="text.secondary">Billed vs collected revenue, energy delivered and collection rate</Typography>
            </Box>
            <Tooltip title="Export revenue table CSV">
              <Button size="small" startIcon={<FileDownloadRoundedIcon />} onClick={() => exportCsv(`rev-table-${days}d.csv`, revenue.data || [])}>
                Export
              </Button>
            </Tooltip>
          </Stack>
          <Box sx={{ height: 390, mt: 1 }}>
            <DataGrid
              rows={revenue.data || []} columns={revenueColumns}
              getRowId={(r) => r.stationId}
              pageSizeOptions={[10, 25]} initialState={{ pagination: { paginationModel: { pageSize: 10, page: 0 } } }}
              sx={{ border: 0, '& .MuiDataGrid-columnHeaders': { bgcolor: '#F6F9F7' } }}
            />
          </Box>
        </CardContent>
      </Card>
    </>
  );
}
