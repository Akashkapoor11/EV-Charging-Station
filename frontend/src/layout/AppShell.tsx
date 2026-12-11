import { useCallback, useEffect, useMemo, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAppDispatch, useAppSelector } from '../app/hooks';
import { clearSession } from '../features/auth/authSlice';
import { api, setAccessToken } from '../app/apiClient';
import { useRealtimeInvalidation } from '../app/useRealtime';
import { useColorMode } from '../app/ColorModeContext';
import {
  AppBar, Avatar, Box, Chip, Divider, Drawer, IconButton, List, ListItemButton, ListItemIcon,
  ListItemText, Menu, MenuItem, Stack, Switch, Toolbar, Tooltip, Typography, useMediaQuery,
} from '@mui/material';
import { useTheme } from '@mui/material/styles';
import BoltRoundedIcon from '@mui/icons-material/BoltRounded';
import DashboardRoundedIcon from '@mui/icons-material/DashboardRounded';
import EvStationRoundedIcon from '@mui/icons-material/EvStationRounded';
import CalendarMonthRoundedIcon from '@mui/icons-material/CalendarMonthRounded';
import DirectionsCarRoundedIcon from '@mui/icons-material/DirectionsCarRounded';
import ElectricBoltRoundedIcon from '@mui/icons-material/ElectricBoltRounded';
import BuildCircleRoundedIcon from '@mui/icons-material/BuildCircleRounded';
import AdminPanelSettingsRoundedIcon from '@mui/icons-material/AdminPanelSettingsRounded';
import ScienceRoundedIcon from '@mui/icons-material/ScienceRounded';
import MenuRoundedIcon from '@mui/icons-material/MenuRounded';
import LogoutRoundedIcon from '@mui/icons-material/LogoutRounded';
import KeyboardArrowDownRoundedIcon from '@mui/icons-material/KeyboardArrowDownRounded';
import InsightsRoundedIcon from '@mui/icons-material/InsightsRounded';
import HistoryRoundedIcon from '@mui/icons-material/HistoryRounded';
import DarkModeRoundedIcon from '@mui/icons-material/DarkModeRounded';
import LightModeRoundedIcon from '@mui/icons-material/LightModeRounded';
import { NotificationsBell } from '../features/notifications/NotificationsBell';

const drawerWidth = 264;

const roleLabels: Record<string, string> = {
  ADMIN: 'Network Administrator',
  EV_OWNER: 'EV Owner',
  STATION_OPERATOR: 'Station Operator',
  MAINTENANCE_TECHNICIAN: 'Maintenance Technician',
  OPERATIONS_MANAGER: 'Operations Manager',
};

type NavItem = { label: string; path: string; icon: React.ReactNode; roles: string[]; section: string };

export function AppShell() {
  const realtimeConnected = useRealtimeInvalidation();
  const { user } = useAppSelector((state) => state.auth);
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const theme = useTheme();
  const mobile = useMediaQuery(theme.breakpoints.down('md'));
  const [mobileOpen, setMobileOpen] = useState(false);
  const [anchor, setAnchor] = useState<null | HTMLElement>(null);

  // Dark mode — driven by ColorModeContext (persisted in main.tsx)
  const { mode, toggleColorMode } = useColorMode();
  const darkMode = mode === 'dark';

  // Global keyboard shortcut: Alt+D = toggle dark mode
  const handleGlobalKey = useCallback((e: KeyboardEvent) => {
    if (e.altKey && e.key === 'd') toggleColorMode();
  }, [toggleColorMode]);
  useEffect(() => {
    window.addEventListener('keydown', handleGlobalKey);
    return () => window.removeEventListener('keydown', handleGlobalKey);
  }, [handleGlobalKey]);

  const navItems = useMemo<NavItem[]>(() => {
    const all: NavItem[] = [
      { section: 'Workspace', label: 'Overview', path: '/app', icon: <DashboardRoundedIcon />, roles: ['ADMIN', 'EV_OWNER', 'STATION_OPERATOR', 'MAINTENANCE_TECHNICIAN', 'OPERATIONS_MANAGER'] },
      { section: 'Network operations', label: 'Charging stations', path: '/app/stations', icon: <EvStationRoundedIcon />, roles: ['ADMIN', 'EV_OWNER', 'STATION_OPERATOR', 'OPERATIONS_MANAGER'] },
      { section: 'Network operations', label: 'Slot bookings', path: '/app/bookings', icon: <CalendarMonthRoundedIcon />, roles: ['ADMIN', 'EV_OWNER', 'STATION_OPERATOR', 'OPERATIONS_MANAGER'] },
      { section: 'Network operations', label: 'Charging sessions', path: '/app/sessions', icon: <ElectricBoltRoundedIcon />, roles: ['ADMIN', 'EV_OWNER', 'STATION_OPERATOR', 'OPERATIONS_MANAGER'] },
      { section: 'Network operations', label: 'Maintenance', path: '/app/maintenance', icon: <BuildCircleRoundedIcon />, roles: ['ADMIN', 'EV_OWNER', 'STATION_OPERATOR', 'MAINTENANCE_TECHNICIAN', 'OPERATIONS_MANAGER'] },
      { section: 'My mobility', label: 'My vehicles', path: '/app/vehicles', icon: <DirectionsCarRoundedIcon />, roles: ['EV_OWNER', 'ADMIN'] },
      { section: 'Insights & control', label: 'Network reports', path: '/app/reports', icon: <InsightsRoundedIcon />, roles: ['ADMIN', 'STATION_OPERATOR', 'OPERATIONS_MANAGER'] },
      { section: 'Insights & control', label: 'Activity audit', path: '/app/audit', icon: <HistoryRoundedIcon />, roles: ['ADMIN', 'OPERATIONS_MANAGER'] },
      { section: 'Insights & control', label: 'Administration', path: '/app/admin', icon: <AdminPanelSettingsRoundedIcon />, roles: ['ADMIN'] },
      { section: 'Insights & control', label: 'QA workbench', path: '/app/qa', icon: <ScienceRoundedIcon />, roles: ['ADMIN', 'EV_OWNER', 'STATION_OPERATOR', 'MAINTENANCE_TECHNICIAN', 'OPERATIONS_MANAGER'] },
    ];
    return all.filter((item) => user && item.roles.includes(user.roleCode));
  }, [user]);

  const pageTitle = navItems.find(
    (item) => item.path === location.pathname || (item.path !== '/app' && location.pathname.startsWith(`${item.path}/`))
  )?.label || 'Green Mobility Charge Hub';

  const dateLabel = new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: '2-digit', month: 'short' }).format(new Date());
  const sections = [...new Set(navItems.map((item) => item.section))];

  async function signOut() {
    try { await api.post('/auth/logout'); } catch { /* local sign-out must still complete */ }
    setAccessToken(null);
    dispatch(clearSession());
    setAnchor(null);
    navigate('/login', { replace: true });
  }

  const drawer = (
    <Box sx={{ height: '100%', bgcolor: '#0B241B', color: '#EAF5EF', display: 'flex', flexDirection: 'column', backgroundImage: 'radial-gradient(circle at 5% 0%, rgba(71,160,106,.16), transparent 28%)' }}>
      {/* Brand */}
      <Box className="gh-sidebar-brand">
        <Box className="gh-brand-mark"><BoltRoundedIcon sx={{ fontSize: 25 }} /></Box>
        <Box sx={{ minWidth: 0 }}>
          <Typography sx={{ fontWeight: 900, fontSize: 16, letterSpacing: '-.045em', lineHeight: 1.1, color: '#F3FAF5' }}>GREENHUB</Typography>
          <Typography sx={{ mt: .55, color: '#8DB5A0', fontSize: 9, letterSpacing: '.19em', fontWeight: 900 }}>CHARGE NETWORK</Typography>
        </Box>
      </Box>

      {/* Realtime connection indicator */}
      <Box sx={{ px: 2.2, pb: 1.7 }}>
        <Box sx={{ px: 1.35, py: 1.2, borderRadius: 2.5, border: '1px solid rgba(255,255,255,.09)', bgcolor: 'rgba(255,255,255,.045)' }}>
          <Stack direction="row" alignItems="center" spacing={1.1}>
            <Box sx={{
              width: 7, height: 7, borderRadius: '50%',
              bgcolor: realtimeConnected ? '#8FE7A7' : '#E9B967',
              boxShadow: realtimeConnected ? '0 0 0 4px rgba(143,231,167,.12)' : '0 0 0 4px rgba(233,185,103,.12)',
            }} />
            <Typography sx={{ fontSize: 10, fontWeight: 800, color: '#D4E9DC' }}>
              {realtimeConnected ? 'Network connection healthy' : 'Reconnecting to network'}
            </Typography>
          </Stack>
          <Typography sx={{ color: '#80A391', fontSize: 9.5, mt: .65, pl: 2.1 }}>
            {realtimeConnected ? 'Live charger events are available' : 'Standard API access remains available'}
          </Typography>
        </Box>
      </Box>

      <Divider sx={{ borderColor: 'rgba(255,255,255,.08)', mx: 2.2 }} />

      {/* Nav links */}
      <Box sx={{ flex: 1, overflowY: 'auto', py: 1.2, scrollbarWidth: 'thin', scrollbarColor: '#315B46 transparent' }}>
        {sections.map((section) => (
          <Box key={section} sx={{ mb: .7 }}>
            <Typography className="gh-nav-section">{section}</Typography>
            <List sx={{ px: 1.5, py: 0 }}>
              {navItems.filter((item) => item.section === section).map((item) => {
                const active = item.path === '/app'
                  ? location.pathname === '/app'
                  : location.pathname === item.path || location.pathname.startsWith(`${item.path}/`);
                return (
                  <ListItemButton
                    key={item.path}
                    component={NavLink}
                    to={item.path}
                    onClick={() => setMobileOpen(false)}
                    sx={{
                      position: 'relative', borderRadius: 2.2, mb: .35, minHeight: 43, px: 1.45,
                      color: active ? '#F8FFF9' : '#A7C2B3',
                      bgcolor: active ? 'rgba(157,223,165,.13)' : 'transparent',
                      '&:hover': { bgcolor: active ? 'rgba(157,223,165,.16)' : 'rgba(255,255,255,.055)' },
                      '&.active': { bgcolor: 'rgba(157,223,165,.13)', color: '#F8FFF9' },
                      '&::before': active ? { content: '""', position: 'absolute', left: -6, top: 9, bottom: 9, width: 3, borderRadius: 4, bgcolor: '#B7EF79' } : {},
                    }}
                  >
                    <ListItemIcon sx={{ minWidth: 35, color: active ? '#B7EF79' : '#87A997', '& svg': { fontSize: 19 } }}>
                      {item.icon}
                    </ListItemIcon>
                    <ListItemText
                      primary={item.label}
                      primaryTypographyProps={{ fontSize: 12, fontWeight: active ? 800 : 650, letterSpacing: '-.005em' }}
                    />
                    {active && (
                      <Box sx={{ width: 5, height: 5, borderRadius: '50%', bgcolor: '#B7EF79', boxShadow: '0 0 12px rgba(183,239,121,.7)' }} />
                    )}
                  </ListItemButton>
                );
              })}
            </List>
          </Box>
        ))}
      </Box>

      {/* User profile footer */}
      <Box sx={{ p: 1.8, pt: 1.1 }}>
        <Divider sx={{ borderColor: 'rgba(255,255,255,.08)', mb: 1.6 }} />
        <Stack direction="row" spacing={1.1} alignItems="center" sx={{ p: 1.1, borderRadius: 2.5, bgcolor: 'rgba(255,255,255,.055)' }}>
          <Avatar sx={{ width: 34, height: 34, bgcolor: '#D5F2D8', color: '#174B34', fontWeight: 900, fontSize: 13 }}>
            {user?.name?.slice(0, 1).toUpperCase() || 'G'}
          </Avatar>
          <Box sx={{ minWidth: 0, flex: 1 }}>
            <Typography noWrap sx={{ color: '#F1F8F2', fontSize: 11, fontWeight: 800 }}>{user?.name}</Typography>
            <Typography noWrap sx={{ color: '#8CAC9B', fontSize: 9.5 }}>{roleLabels[user?.roleCode || ''] || 'Member'}</Typography>
          </Box>
          <Tooltip title="Account settings">
            <IconButton size="small" onClick={(event) => setAnchor(event.currentTarget)} sx={{ color: '#B7CBBE' }}>
              <KeyboardArrowDownRoundedIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        </Stack>
      </Box>
    </Box>
  );

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh', bgcolor: 'background.default' }}>
      {/* Permanent drawer (desktop) */}
      {!mobile && (
        <Drawer variant="permanent" sx={{ width: drawerWidth, flexShrink: 0, '& .MuiDrawer-paper': { width: drawerWidth, border: 0, boxSizing: 'border-box', bgcolor: '#0B241B' } }}>
          {drawer}
        </Drawer>
      )}
      {/* Temporary drawer (mobile) */}
      {mobile && (
        <Drawer variant="temporary" open={mobileOpen} onClose={() => setMobileOpen(false)} ModalProps={{ keepMounted: true }} sx={{ '& .MuiDrawer-paper': { width: drawerWidth, border: 0, bgcolor: '#0B241B' } }}>
          {drawer}
        </Drawer>
      )}

      <Box sx={{ flex: 1, minWidth: 0 }}>
        {/* Top app bar */}
        <AppBar position="sticky" elevation={0} color="inherit" sx={{ borderBottom: `1px solid ${darkMode ? '#1E3828' : '#E6ECE7'}`, bgcolor: darkMode ? 'rgba(21,43,31,.92)' : 'rgba(255,255,255,.92)', backdropFilter: 'blur(16px)' }}>
          <Toolbar sx={{ minHeight: '72px !important', px: { xs: 1.8, md: 3.4 } }}>
            {mobile && (
              <IconButton onClick={() => setMobileOpen(true)} sx={{ mr: 1, color: '#244638' }} aria-label="Open navigation">
                <MenuRoundedIcon />
              </IconButton>
            )}

            {/* Page title */}
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Stack direction="row" alignItems="center" spacing={.8} sx={{ mb: .25 }}>
                <Typography sx={{ color: '#829087', fontSize: 9, fontWeight: 900, letterSpacing: '.15em' }}>GREEN MOBILITY</Typography>
                <Box sx={{ width: 3, height: 3, borderRadius: '50%', bgcolor: '#B5C5BA' }} />
                <Typography sx={{ color: '#829087', fontSize: 9, fontWeight: 800, letterSpacing: '.1em' }}>WORKSPACE</Typography>
              </Stack>
              <Typography noWrap sx={{ fontWeight: 820, fontSize: 16, color: 'text.primary', letterSpacing: '-.025em', lineHeight: 1.2 }}>
                {pageTitle}
              </Typography>
            </Box>

            {/* Date chip */}
            <Chip
              size="small" label={dateLabel} variant="outlined"
              sx={{ mr: 1.4, display: { xs: 'none', sm: 'inline-flex' }, height: 29, borderColor: '#E2EAE4', bgcolor: '#FAFCFA', color: '#708078', fontSize: 10, fontWeight: 750 }}
            />

            {/* Realtime pill */}
            <Tooltip title={realtimeConnected ? 'Real-time connection active' : 'Real-time connection reconnecting'}>
              <Chip
                size="small"
                icon={<Box component="span" sx={{ width: 6, height: 6, borderRadius: '50%', bgcolor: realtimeConnected ? '#239A66' : '#D39B3E', ml: '10px !important' }} />}
                label={realtimeConnected ? 'Live' : 'Syncing'}
                sx={{
                  mr: 1, display: { xs: 'none', md: 'inline-flex' }, height: 29,
                  color: realtimeConnected ? '#176B4F' : '#94691C',
                  bgcolor: realtimeConnected ? '#EAF7EF' : '#FFF6E5',
                  fontWeight: 850, fontSize: 10,
                  '& .MuiChip-icon': { width: 6 },
                }}
              />
            </Tooltip>

            {/* Dark mode toggle */}
            <Tooltip title={darkMode ? 'Switch to light mode (Alt+D)' : 'Switch to dark mode (Alt+D)'}>
              <IconButton onClick={toggleColorMode} sx={{ mr: .5, color: 'text.secondary' }} aria-label="Toggle dark mode">
                {darkMode ? <LightModeRoundedIcon fontSize="small" /> : <DarkModeRoundedIcon fontSize="small" />}
              </IconButton>
            </Tooltip>

            {/* Notifications */}
            <NotificationsBell />

            {/* Avatar / account menu */}
            <Tooltip title="Account menu">
              <IconButton onClick={(event) => setAnchor(event.currentTarget)} sx={{ ml: .5, p: .45 }}>
                <Avatar sx={{ width: 34, height: 34, bgcolor: '#DDF2E5', color: '#176B4F', fontWeight: 900, fontSize: 13 }}>
                  {user?.name?.slice(0, 1).toUpperCase() || 'G'}
                </Avatar>
              </IconButton>
            </Tooltip>

            <Menu
              anchorEl={anchor} open={Boolean(anchor)} onClose={() => setAnchor(null)}
              PaperProps={{ sx: { mt: 1.2, minWidth: 240, border: '1px solid #E6ECE7', borderRadius: 2.5, boxShadow: '0 14px 40px rgba(15,40,28,.13)' } }}
            >
              <MenuItem disabled sx={{ py: 1.2 }}>
                <Stack spacing={.25}>
                  <Typography fontWeight={850} color="text.primary" fontSize={13}>{user?.name}</Typography>
                  <Typography variant="caption" color="text.secondary">{user?.email}</Typography>
                  <Typography variant="caption" color="primary.main" fontWeight={800}>{roleLabels[user?.roleCode || '']}</Typography>
                </Stack>
              </MenuItem>
              <Divider />
              <MenuItem sx={{ py: 1 }}>
                <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ width: '100%' }}>
                  <Stack direction="row" alignItems="center" spacing={1}>
                    {darkMode ? <DarkModeRoundedIcon fontSize="small" color="action" /> : <LightModeRoundedIcon fontSize="small" color="action" />}
                    <Typography fontSize={13}>{darkMode ? 'Dark mode' : 'Light mode'}</Typography>
                  </Stack>
                  <Switch size="small" checked={darkMode} onChange={toggleColorMode} />
                </Stack>
              </MenuItem>
              <Divider />
              <MenuItem onClick={signOut} sx={{ py: 1.1, fontSize: 13, color: '#B44D47' }}>
                <ListItemIcon><LogoutRoundedIcon fontSize="small" color="error" /></ListItemIcon>
                Sign out
              </MenuItem>
            </Menu>
          </Toolbar>
        </AppBar>

        {/* Main content */}
        <Box component="main" className="gh-app-main" sx={{ p: { xs: 2, sm: 2.5, lg: 3.5 }, maxWidth: 1720, mx: 'auto', bgcolor: 'background.default', minHeight: 'calc(100vh - 72px)' }}>
          <Outlet />
        </Box>
      </Box>
    </Box>
  );
}
