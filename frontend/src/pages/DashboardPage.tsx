import { useQuery } from '@tanstack/react-query';
import {
  Alert, Box, Button, Card, CardContent, Chip, Divider, Grid, LinearProgress,
  Stack, Tooltip, Typography,
} from '@mui/material';
import { Link as RouterLink } from 'react-router-dom';
import BoltRoundedIcon from '@mui/icons-material/BoltRounded';
import EvStationRoundedIcon from '@mui/icons-material/EvStationRounded';
import CurrencyRupeeRoundedIcon from '@mui/icons-material/CurrencyRupeeRounded';
import BuildCircleRoundedIcon from '@mui/icons-material/BuildCircleRounded';
import CalendarMonthRoundedIcon from '@mui/icons-material/CalendarMonthRounded';
import DirectionsCarRoundedIcon from '@mui/icons-material/DirectionsCarRounded';
import ElectricBoltRoundedIcon from '@mui/icons-material/ElectricBoltRounded';
import NorthEastRoundedIcon from '@mui/icons-material/NorthEastRounded';
const ArrowUpRightRoundedIcon = NorthEastRoundedIcon;
import PlaceRoundedIcon from '@mui/icons-material/PlaceRounded';
import TrendingUpRoundedIcon from '@mui/icons-material/TrendingUpRounded';
import AccessTimeRoundedIcon from '@mui/icons-material/AccessTimeRounded';
import CheckCircleRoundedIcon from '@mui/icons-material/CheckCircleRounded';
import WarningAmberRoundedIcon from '@mui/icons-material/WarningAmberRounded';
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer,
  Tooltip as RechartsTooltip, XAxis, YAxis,
} from 'recharts';
import { api } from '../app/apiClient';
import { useAppSelector } from '../app/hooks';
import { StatCard } from '../components/StatCard';
import { StatusChip } from '../components/StatusChip';
import { ErrorState, LoadingState } from '../components/feedback';
import type { Booking, MaintenanceTicket } from '../types/domain';

const money = (amount: number) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(amount || 0);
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

function Hero({
  userName, mode, description, primaryLabel, primaryTo, secondaryLabel, secondaryTo, statValue, statLabel,
}: {
  userName: string; mode: 'network' | 'owner' | 'tech' | 'manager'; description: string; primaryLabel: string; primaryTo: string;
  secondaryLabel?: string; secondaryTo?: string; statValue: string; statLabel: string;
}) {
  const kicker =
    mode === 'owner' ? 'YOUR CHARGING SPACE' :
    mode === 'tech' ? 'FIELD SERVICE DESK' :
    mode === 'manager' ? 'OPERATIONS OVERVIEW' :
    'NETWORK COMMAND CENTER';
  return (
    <Box className={`gh-hero ${mode === 'owner' ? 'gh-hero--owner' : mode === 'tech' ? 'gh-hero--tech' : ''}`} sx={{ mb: 2.5 }}>
      <Box className="gh-hero-copy">
        <Box className="gh-hero-kicker">
          <Box sx={{ width: 6, height: 6, borderRadius: '50%', bgcolor: '#B7EF79', boxShadow: '0 0 9px rgba(183,239,121,.75)' }} />
          {kicker}
        </Box>
        <Typography className="gh-hero-title">
          {mode === 'owner'
            ? `Ready for your next charge, ${userName}?`
            : mode === 'tech'
            ? `Keep the network moving, ${userName}.`
            : mode === 'manager'
            ? `Operations overview, ${userName}.`
            : `Good to see you, ${userName}.`}
        </Typography>
        <Typography className="gh-hero-description">{description}</Typography>
        <Box className="gh-hero-actions">
          <Button component={RouterLink} to={primaryTo} variant="contained" endIcon={<ArrowUpRightRoundedIcon />}>
            {primaryLabel}
          </Button>
          {secondaryLabel && secondaryTo && (
            <Button component={RouterLink} to={secondaryTo} variant="outlined">{secondaryLabel}</Button>
          )}
        </Box>
      </Box>
      <Box className="gh-hero-visual" aria-hidden="true">
        <Box className="gh-hero-orbit" />
        <Box className="gh-hero-bolt"><BoltRoundedIcon sx={{ fontSize: 42 }} /></Box>
        <Box className="gh-hero-stat"><strong>{statValue}</strong><span>{statLabel}</span></Box>
      </Box>
    </Box>
  );
}

function PanelHeading({ title, subtitle, action }: { title: string; subtitle?: string; action?: React.ReactNode }) {
  return (
    <Stack direction="row" alignItems="flex-start" justifyContent="space-between" spacing={1.5} sx={{ mb: 2.1 }}>
      <Box sx={{ minWidth: 0 }}>
        <Typography className="gh-panel-title" sx={{ fontSize: 15 }}>{title}</Typography>
        {subtitle && <Typography color="text.secondary" sx={{ mt: .4, fontSize: 11.5 }}>{subtitle}</Typography>}
      </Box>
      {action}
    </Stack>
  );
}

function RevenueTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  return (
    <Box className="gh-chart-tooltip">
      <Typography sx={{ color: '#7A8980', fontSize: 10, fontWeight: 750 }}>{label}</Typography>
      <Typography sx={{ mt: .25, color: '#176B4F', fontWeight: 850, fontSize: 14 }}>{money(Number(payload[0].value))}</Typography>
      <Typography sx={{ color: '#8A978F', fontSize: 9 }}>Completed-session revenue</Typography>
    </Box>
  );
}

function CountdownBadge({ startAt }: { startAt: string }) {
  const ms = new Date(startAt).getTime() - Date.now();
  const urgent = ms > 0 && ms < 30 * 60_000;
  return (
    <Chip
      size="small"
      icon={<AccessTimeRoundedIcon sx={{ fontSize: '13px !important' }} />}
      label={relativeTime(startAt)}
      sx={{
        bgcolor: urgent ? '#FFF5DA' : '#EEF7F1',
        color: urgent ? '#9A6210' : '#3B6E52',
        fontWeight: 850,
        fontSize: 9.5,
        height: 22,
      }}
    />
  );
}

export function DashboardPage() {
  const user = useAppSelector((state) => state.auth.user)!;
  const owner = user.roleCode === 'EV_OWNER';
  const technician = user.roleCode === 'MAINTENANCE_TECHNICIAN';
  const manager = user.roleCode === 'OPERATIONS_MANAGER';
  const isOperational = !owner && !technician;

  const report = useQuery({
    queryKey: ['dashboard', 30],
    queryFn: async () => (await api.get('/reports/dashboard', { params: { days: 30 } })).data,
    enabled: isOperational,
    refetchInterval: 60_000,
  });
  const bookings = useQuery({
    queryKey: ['bookings'],
    queryFn: async () => (await api.get<Booking[]>('/bookings')).data,
    enabled: owner,
    refetchInterval: 30_000,
  });
  const sessions = useQuery({
    queryKey: ['sessions'],
    queryFn: async () => (await api.get('/sessions')).data,
    enabled: owner,
  });
  const vehicles = useQuery({
    queryKey: ['vehicles'],
    queryFn: async () => (await api.get('/vehicles')).data,
    enabled: owner,
  });
  const maintenance = useQuery({
    queryKey: ['maintenance'],
    queryFn: async () => (await api.get<MaintenanceTicket[]>('/maintenance')).data,
    enabled: technician || manager,
    refetchInterval: 45_000,
  });

  if (!owner && !technician && report.isLoading) return <LoadingState />;
  if (!owner && !technician && report.isError) return <ErrorState error={report.error} />;
  if (owner && (bookings.isLoading || sessions.isLoading || vehicles.isLoading)) return <LoadingState />;
  if (technician && maintenance.isLoading) return <LoadingState />;
  if (technician && maintenance.isError) return <ErrorState error={maintenance.error} />;

  const d = report.data;
  const ownerBookings = bookings.data || [];
  const ownerSessions = sessions.data || [];
  const now = Date.now();

  const upcoming = ownerBookings
    .filter((item: Booking) => item.status === 'CONFIRMED' && new Date(item.startAt).getTime() > now)
    .sort((a: Booking, b: Booking) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime())
    .slice(0, 5);

  const activeSessions = ownerSessions.filter((item: any) => item.status === 'IN_PROGRESS').length;
  const completedSessions = ownerSessions.filter((item: any) => item.status === 'COMPLETED');
  const completedEnergy = completedSessions.reduce((sum: number, item: any) => sum + Number(item.energyKwh || 0), 0);
  const totalSpend = ownerSessions
    .filter((s: any) => s.invoice?.paymentStatus === 'PAID')
    .reduce((sum: number, s: any) => sum + Number(s.invoice?.totalAmount || 0), 0);

  const assignedTickets = maintenance.data || [];
  const statusCounts = d?.chargers?.byStatus || {};
  const totalChargers = Math.max(1, d?.chargers?.total || 0);
  const greeting = new Date().getHours() < 12 ? 'morning' : new Date().getHours() < 17 ? 'afternoon' : 'evening';
  const available = Number(statusCounts['AVAILABLE'] || 0);
  const uptimePercent = Math.round((available / totalChargers) * 100);

  const bookingBarData = d
    ? Object.entries(d.bookings?.byStatus || {}).map(([key, value]) => ({
        name: key.replace('_', ' '),
        count: Number(value),
        color: key === 'CONFIRMED' ? '#176B4F' : key === 'COMPLETED' ? '#3977A8' : key === 'NO_SHOW' ? '#B7791F' : '#8B8B8B',
      }))
    : [];

  return (
    <Stack spacing={2.5}>
      {owner ? (
        <Hero mode="owner" userName={user.name.split(' ')[0]}
          description="Find a compatible charger, reserve a time that works for you and keep every charging session in one simple place."
          primaryLabel="Find a charging station" primaryTo="/app/stations"
          secondaryLabel="View my bookings" secondaryTo="/app/bookings"
          statValue={`${completedEnergy.toFixed(1)} kWh`} statLabel="Energy delivered" />
      ) : technician ? (
        <Hero mode="tech" userName={user.name.split(' ')[0]}
          description="Your assigned repair queue, charger health and maintenance workflow—organized so critical faults stay visible."
          primaryLabel="Open maintenance desk" primaryTo="/app/maintenance"
          secondaryLabel="View station network" secondaryTo="/app/stations"
          statValue={String(assignedTickets.filter((t) => t.status !== 'RESOLVED').length)} statLabel="Open assignments" />
      ) : manager ? (
        <Hero mode="manager" userName={user.name.split(' ')[0]}
          description={`Network health, revenue trends and fault status at a glance. Monitor the full charging network this ${greeting}.`}
          primaryLabel="Network reports" primaryTo="/app/reports"
          secondaryLabel="Activity audit" secondaryTo="/app/audit"
          statValue={money(d?.billedRevenue || 0)} statLabel="Billed (30 days)" />
      ) : (
        <Hero mode="network" userName={user.name.split(' ')[0]}
          description={`A clear operational picture of your charging network this ${greeting}. Monitor station health, energy delivery, revenue and maintenance activity from one workspace.`}
          primaryLabel="Explore station network" primaryTo="/app/stations"
          secondaryLabel="View network reports" secondaryTo="/app/reports"
          statValue={String(d?.chargers?.total || 0)} statLabel="Registered chargers" />
      )}

      <Grid container spacing={1.7}>
        {owner ? (
          <>
            <Grid size={{ xs: 12, sm: 6, xl: 3 }}><StatCard label="Upcoming bookings" value={upcoming.length} caption="Confirmed future reservations" icon={<CalendarMonthRoundedIcon />} /></Grid>
            <Grid size={{ xs: 12, sm: 6, xl: 3 }}><StatCard label="Active sessions" value={activeSessions} caption="Charging right now" icon={<ElectricBoltRoundedIcon />} tone="blue" /></Grid>
            <Grid size={{ xs: 12, sm: 6, xl: 3 }}><StatCard label="Energy delivered" value={`${completedEnergy.toFixed(1)} kWh`} caption="Across all sessions" icon={<BoltRoundedIcon />} tone="green" /></Grid>
            <Grid size={{ xs: 12, sm: 6, xl: 3 }}><StatCard label="Total spend (paid)" value={money(totalSpend)} caption="Mock-settled invoices" icon={<CurrencyRupeeRoundedIcon />} tone="amber" /></Grid>
          </>
        ) : technician ? (
          <>
            <Grid size={{ xs: 12, sm: 6, xl: 3 }}><StatCard label="Assigned tickets" value={assignedTickets.length} caption="Tickets assigned to you" icon={<BuildCircleRoundedIcon />} /></Grid>
            <Grid size={{ xs: 12, sm: 6, xl: 3 }}><StatCard label="Open" value={assignedTickets.filter((t) => t.status === 'OPEN').length} caption="Awaiting work" icon={<WarningAmberRoundedIcon />} tone="amber" /></Grid>
            <Grid size={{ xs: 12, sm: 6, xl: 3 }}><StatCard label="In progress" value={assignedTickets.filter((t) => t.status === 'IN_PROGRESS').length} caption="Currently being repaired" icon={<BuildCircleRoundedIcon />} tone="blue" /></Grid>
            <Grid size={{ xs: 12, sm: 6, xl: 3 }}><StatCard label="Resolved" value={assignedTickets.filter((t) => t.status === 'RESOLVED').length} caption="Completed assignments" icon={<CheckCircleRoundedIcon />} tone="green" /></Grid>
          </>
        ) : (
          <>
            <Grid size={{ xs: 12, sm: 6, xl: 3 }}><StatCard label="Active stations" value={d.stations} caption="Across the network" icon={<EvStationRoundedIcon />} /></Grid>
            <Grid size={{ xs: 12, sm: 6, xl: 3 }}><StatCard label="Energy delivered" value={`${d.energyDeliveredKwh} kWh`} caption="Last 30 days" icon={<BoltRoundedIcon />} tone="blue" /></Grid>
            <Grid size={{ xs: 12, sm: 6, xl: 3 }}><StatCard label="Billed revenue" value={money(d.billedRevenue)} caption={`${money(d.paidRevenue)} collected`} icon={<CurrencyRupeeRoundedIcon />} tone="amber" /></Grid>
            <Grid size={{ xs: 12, sm: 6, xl: 3 }}><StatCard label="Open faults" value={d.openFaults} caption={`Network uptime ${uptimePercent}%`} icon={<BuildCircleRoundedIcon />} tone="red" /></Grid>
          </>
        )}
      </Grid>

      {owner && (
        <Grid container spacing={2}>
          <Grid size={{ xs: 12, lg: 8 }}>
            <Card className="gh-section-card">
              <CardContent>
                <PanelHeading title="Your upcoming reservations" subtitle="Your next confirmed charging slots"
                  action={<Button component={RouterLink} to="/app/bookings" size="small" endIcon={<ArrowUpRightRoundedIcon />}>All bookings</Button>} />
                {upcoming.length ? upcoming.map((booking: Booking) => (
                  <Stack key={booking.id} direction={{ xs: 'column', sm: 'row' }} alignItems={{ sm: 'center' }} justifyContent="space-between" spacing={1.1} sx={{ py: 1.55, borderTop: '1px solid #EDF2EE' }}>
                    <Stack direction="row" spacing={1.2} alignItems="center">
                      <Box sx={{ width: 39, height: 39, borderRadius: 2.5, bgcolor: '#EAF6EE', color: '#176B4F', display: 'grid', placeItems: 'center', flexShrink: 0 }}><EvStationRoundedIcon /></Box>
                      <Box>
                        <Typography sx={{ fontWeight: 800, fontSize: 12.5 }}>{booking.station.name}</Typography>
                        <Typography sx={{ color: '#7B8981', fontSize: 10.5 }}>{booking.charger.chargerCode} · {booking.vehicle.registrationNo}</Typography>
                        <Typography sx={{ color: '#527765', fontSize: 10.5, fontWeight: 700, mt: .25 }}>{dateTime(booking.startAt)}</Typography>
                      </Box>
                    </Stack>
                    <Stack direction="row" spacing={1} alignItems="center">
                      <CountdownBadge startAt={booking.startAt} />
                      <StatusChip status={booking.status} />
                    </Stack>
                  </Stack>
                )) : (
                  <Box sx={{ py: 4, textAlign: 'center' }}>
                    <Box sx={{ width: 52, height: 52, borderRadius: 3, bgcolor: '#F1F7F3', color: '#6E9A7E', display: 'grid', placeItems: 'center', mx: 'auto', mb: 1.4 }}><CalendarMonthRoundedIcon /></Box>
                    <Typography fontWeight={800} fontSize={13}>No upcoming reservations</Typography>
                    <Typography color="text.secondary" fontSize={11} sx={{ mt: .4, mb: 1.5 }}>Find a compatible charger and reserve a convenient slot.</Typography>
                    <Button component={RouterLink} to="/app/stations" variant="contained" size="small">Find a station</Button>
                  </Box>
                )}
                {upcoming.length >= 2 && (
                  <Alert severity="warning" sx={{ mt: 1.5 }}>
                    You have reached the <strong>2-booking limit</strong>. Cancel or complete an existing booking to reserve another slot.
                  </Alert>
                )}
              </CardContent>
            </Card>
          </Grid>
          <Grid size={{ xs: 12, lg: 4 }}>
            <Stack spacing={2} sx={{ height: '100%' }}>
              <Card className="gh-section-card" sx={{ background: 'linear-gradient(155deg,#fff 0%,#F5FBF6 100%)' }}>
                <CardContent>
                  <PanelHeading title="Your charging footprint" subtitle="Energy recorded from completed sessions" />
                  <Typography sx={{ color: '#176B4F', fontSize: 37, fontWeight: 850, letterSpacing: '-.06em', lineHeight: 1.1 }}>
                    {completedEnergy.toFixed(1)} <Typography component="span" sx={{ color: '#809087', fontSize: 14, fontWeight: 700, letterSpacing: 0 }}>kWh</Typography>
                  </Typography>
                  <Divider sx={{ my: 1.8 }} />
                  <Stack direction="row" justifyContent="space-between">
                    <Box>
                      <Typography fontSize={10} color="text.secondary">Sessions completed</Typography>
                      <Typography fontSize={20} fontWeight={850} color="#173A2A">{completedSessions.length}</Typography>
                    </Box>
                    <Box sx={{ textAlign: 'right' }}>
                      <Typography fontSize={10} color="text.secondary">Total vehicles</Typography>
                      <Typography fontSize={20} fontWeight={850} color="#173A2A">{vehicles.data?.length || 0}</Typography>
                    </Box>
                  </Stack>
                </CardContent>
              </Card>
              <Card className="gh-section-card" sx={{ flex: 1 }}>
                <CardContent>
                  <Stack direction="row" alignItems="center" spacing={.8} sx={{ mb: 1.5 }}>
                    <DirectionsCarRoundedIcon sx={{ color: '#176B4F', fontSize: 18 }} />
                    <Typography fontWeight={900} fontSize={13}>Quick links</Typography>
                  </Stack>
                  {[
                    { label: 'Find a station', to: '/app/stations', icon: <EvStationRoundedIcon fontSize="small" /> },
                    { label: 'Book a slot', to: '/app/bookings', icon: <CalendarMonthRoundedIcon fontSize="small" /> },
                    { label: 'Charging sessions', to: '/app/sessions', icon: <ElectricBoltRoundedIcon fontSize="small" /> },
                    { label: 'My vehicles', to: '/app/vehicles', icon: <DirectionsCarRoundedIcon fontSize="small" /> },
                  ].map((link) => (
                    <Button key={link.to} component={RouterLink} to={link.to} fullWidth startIcon={link.icon}
                      sx={{ justifyContent: 'flex-start', mb: .6, color: '#3B6E52', bgcolor: '#F4FAF6', '&:hover': { bgcolor: '#E8F5ED' } }}>
                      {link.label}
                    </Button>
                  ))}
                </CardContent>
              </Card>
            </Stack>
          </Grid>
        </Grid>
      )}

      {technician && (
        <Grid container spacing={2}>
          <Grid size={{ xs: 12, lg: 8 }}>
            <Card className="gh-section-card"><CardContent>
              <PanelHeading title="Assigned repair queue" subtitle="Tickets you are authorized to update"
                action={<Button component={RouterLink} to="/app/maintenance" size="small" endIcon={<ArrowUpRightRoundedIcon />}>Open desk</Button>} />
              {assignedTickets.length ? assignedTickets.slice(0, 6).map((ticket) => (
                <Stack key={ticket.id} direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ sm: 'center' }} spacing={1.1} sx={{ py: 1.45, borderTop: '1px solid #EDF2EE' }}>
                  <Box>
                    <Typography fontWeight={850} fontSize={12.5}>{ticket.ticketNo} · {ticket.charger.chargerCode}</Typography>
                    <Typography color="text.secondary" fontSize={10.5}>{ticket.charger.station?.name} · {ticket.priority} priority</Typography>
                    <Typography fontSize={11.5} sx={{ mt: .5 }}>{ticket.description}</Typography>
                  </Box>
                  <StatusChip status={ticket.status} />
                </Stack>
              )) : <Alert severity="success">There are no maintenance tickets assigned to you right now.</Alert>}
            </CardContent></Card>
          </Grid>
          <Grid size={{ xs: 12, lg: 4 }}>
            <Card className="gh-section-card" sx={{ height: '100%' }}><CardContent>
              <PanelHeading title="Repair workflow" subtitle="Keep charger availability accurate" />
              {['Review the assigned ticket and reported fault', 'Move the ticket from Open to In Progress', 'Complete the repair and record the outcome', 'Resolve only when the charger is safe to return'].map((step, index) => (
                <Stack key={step} direction="row" spacing={1.1} alignItems="flex-start" sx={{ mb: 1.65 }}>
                  <Box sx={{ width: 25, height: 25, borderRadius: '50%', bgcolor: '#E6F4EB', color: '#176B4F', fontSize: 11, fontWeight: 900, display: 'grid', placeItems: 'center', flexShrink: 0 }}>{index + 1}</Box>
                  <Typography sx={{ color: '#51675B', fontSize: 11.5, lineHeight: 1.55, pt: .35 }}>{step}</Typography>
                </Stack>
              ))}
              <Alert severity="info" sx={{ mt: 1 }}>A resolved ticket does not reactivate a charger while a vehicle remains connected or another blocking condition exists.</Alert>
            </CardContent></Card>
          </Grid>
        </Grid>
      )}

      {isOperational && d && (
        <Grid container spacing={2}>
          <Grid size={{ xs: 12, lg: 8 }}>
            <Card className="gh-section-card"><CardContent>
              <PanelHeading title="Network performance" subtitle="Daily revenue from completed charging sessions · Last 30 days"
                action={<Chip size="small" label="30 DAYS" sx={{ bgcolor: '#EAF6EE', color: '#176B4F', fontWeight: 900, fontSize: 9 }} />} />
              <Box sx={{ height: 268, mt: 1, ml: -1.2 }}>
                {d.daily.length ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={d.daily} margin={{ top: 8, right: 10, left: 4, bottom: 0 }}>
                      <defs><linearGradient id="revGradient" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#1B9366" stopOpacity={.26} /><stop offset="95%" stopColor="#1B9366" stopOpacity={0} /></linearGradient></defs>
                      <CartesianGrid stroke="#EDF2EE" vertical={false} strokeDasharray="3 5" />
                      <XAxis dataKey="date" tick={{ fontSize: 10, fill: '#87948C' }} tickFormatter={(v) => v.slice(5)} axisLine={false} tickLine={false} tickMargin={12} />
                      <YAxis tick={{ fontSize: 10, fill: '#87948C' }} axisLine={false} tickLine={false} tickFormatter={(v) => `₹${Number(v) >= 1000 ? `${(Number(v) / 1000).toFixed(0)}k` : v}`} width={48} />
                      <RechartsTooltip content={<RevenueTooltip />} cursor={{ stroke: '#95BCA4', strokeDasharray: '4 4' }} />
                      <Area type="monotone" dataKey="revenue" stroke="#17835B" strokeWidth={2.8} fill="url(#revGradient)" activeDot={{ r: 5, fill: '#17835B', stroke: '#fff', strokeWidth: 3 }} />
                    </AreaChart>
                  </ResponsiveContainer>
                ) : (
                  <Box sx={{ height: '100%', display: 'grid', placeItems: 'center', textAlign: 'center', px: 3 }}>
                    <Box><TrendingUpRoundedIcon sx={{ color: '#8DAF98', fontSize: 34, mb: 1 }} /><Typography fontWeight={800} fontSize={13}>Your performance chart is ready</Typography><Typography color="text.secondary" fontSize={11} sx={{ mt: .5 }}>Revenue will appear here as charging sessions are completed.</Typography></Box>
                  </Box>
                )}
              </Box>
            </CardContent></Card>
          </Grid>
          <Grid size={{ xs: 12, lg: 4 }}>
            <Card className="gh-section-card" sx={{ height: '100%' }}><CardContent>
              <PanelHeading title="Charger availability" subtitle="Current network status"
                action={<Chip size="small" label={`${d.chargers.total} TOTAL`} sx={{ bgcolor: '#F1F5F2', color: '#66776E', fontSize: 9, fontWeight: 900 }} />} />
              <Stack spacing={1.9}>
                {[
                  { key: 'AVAILABLE', label: 'Available', color: '#159466' },
                  { key: 'RESERVED', label: 'Reserved', color: '#D49A38' },
                  { key: 'CHARGING', label: 'Charging', color: '#4A8BBF' },
                  { key: 'FAULTY', label: 'Faulty', color: '#CA5C54' },
                  { key: 'UNDER_MAINTENANCE', label: 'Under maintenance', color: '#9275B8' },
                ].map((item) => {
                  const count = Number(statusCounts[item.key] || 0);
                  const percent = Math.min(100, (count / totalChargers) * 100);
                  return (
                    <Box key={item.key}>
                      <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: .7 }}>
                        <Stack direction="row" spacing={.8} alignItems="center">
                          <Box sx={{ width: 7, height: 7, borderRadius: '50%', bgcolor: item.color }} />
                          <Typography fontSize={11} fontWeight={700} color="#596A60">{item.label}</Typography>
                        </Stack>
                        <Tooltip title={`${percent.toFixed(1)}%`}>
                          <Typography fontSize={11} fontWeight={850} color="#1C3B2B">{count}</Typography>
                        </Tooltip>
                      </Stack>
                      <LinearProgress variant="determinate" value={percent} sx={{ height: 7, borderRadius: 5, bgcolor: '#EEF3EF', '& .MuiLinearProgress-bar': { borderRadius: 5, bgcolor: item.color } }} />
                    </Box>
                  );
                })}
              </Stack>
              <Divider sx={{ my: 2 }} />
              <Stack direction="row" alignItems="center" justifyContent="space-between">
                <Box><Typography fontSize={10} color="text.secondary">Network uptime</Typography><Typography fontSize={21} fontWeight={850} color="#173A2A">{uptimePercent}%</Typography></Box>
                <Box><Typography fontSize={10} color="text.secondary">Stations</Typography><Typography fontSize={21} fontWeight={850} color="#173A2A">{d.stations}</Typography></Box>
                <Box sx={{ width: 39, height: 39, borderRadius: 2.5, bgcolor: '#EAF5ED', display: 'grid', placeItems: 'center', color: '#176B4F' }}><PlaceRoundedIcon /></Box>
              </Stack>
            </CardContent></Card>
          </Grid>

          {/* Booking bar chart */}
          <Grid size={{ xs: 12, lg: 7 }}>
            <Card className="gh-section-card"><CardContent>
              <PanelHeading title="Booking performance" subtitle="Lifecycle outcomes recorded by the booking engine"
                action={<Button component={RouterLink} to="/app/bookings" size="small" endIcon={<ArrowUpRightRoundedIcon />}>Booking register</Button>} />
              <Box sx={{ height: 200, mt: 1 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={bookingBarData} margin={{ top: 4, right: 10, left: -20, bottom: 0 }}>
                    <CartesianGrid stroke="#EDF2EE" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#87948C' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 10, fill: '#87948C' }} axisLine={false} tickLine={false} />
                    <RechartsTooltip />
                    <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                      {bookingBarData.map((entry, i) => <Cell key={i} fill={entry.color} />)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </Box>
            </CardContent></Card>
          </Grid>

          {/* Financial summary */}
          <Grid size={{ xs: 12, lg: 5 }}>
            <Card className="gh-section-card" sx={{ height: '100%' }}><CardContent>
              <PanelHeading title="Financial summary" subtitle="30-day revenue and collections" />
              <Stack spacing={2}>
                {[
                  { label: 'Billed revenue', value: money(d.billedRevenue), color: '#173A2A', desc: 'Total invoiced amount' },
                  { label: 'Collected', value: money(d.paidRevenue), color: '#176B4F', desc: 'Paid invoices' },
                  { label: 'Outstanding', value: money(Math.max(0, d.billedRevenue - d.paidRevenue)), color: '#B7791F', desc: 'Unpaid invoices' },
                ].map((item) => (
                  <Stack key={item.label} direction="row" justifyContent="space-between" alignItems="center">
                    <Box><Typography fontSize={11} color="text.secondary">{item.label}</Typography><Typography fontSize={9.5} color="text.disabled">{item.desc}</Typography></Box>
                    <Typography fontSize={18} fontWeight={850} color={item.color}>{item.value}</Typography>
                  </Stack>
                ))}
                <Divider />
                <Stack direction="row" justifyContent="space-between" alignItems="center">
                  <Typography fontSize={12} fontWeight={800} color="text.secondary">Collection rate</Typography>
                  <Chip size="small" label={`${d.billedRevenue > 0 ? Math.round((d.paidRevenue / d.billedRevenue) * 100) : 0}%`}
                    sx={{ bgcolor: '#E5F5EC', color: '#176B4F', fontWeight: 900 }} />
                </Stack>
                <Button component={RouterLink} to="/app/reports" variant="outlined" fullWidth size="small" endIcon={<ArrowUpRightRoundedIcon />}>Full reports</Button>
              </Stack>
            </CardContent></Card>
          </Grid>
        </Grid>
      )}
    </Stack>
  );
}
