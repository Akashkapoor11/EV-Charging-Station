import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { useAppDispatch, useAppSelector } from './app/hooks';
import { refreshAccessToken, setAccessToken } from './app/apiClient';
import { clearSession, finishBootstrap, setSession } from './features/auth/authSlice';
import { AppShell } from './layout/AppShell';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { StationsPage } from './pages/StationsPage';
import { VehiclesPage } from './pages/VehiclesPage';
import { BookingsPage } from './pages/BookingsPage';
import { SessionsPage } from './pages/SessionsPage';
import { MaintenancePage } from './pages/MaintenancePage';
import { AdminPage } from './pages/AdminPage';
import { QaWorkbenchPage } from './pages/QaWorkbenchPage';
import { ReportsPage } from './pages/ReportsPage';
import { AuditPage } from './pages/AuditPage';
import { Box, CircularProgress } from '@mui/material';

function AuthBootstrap() {
  const dispatch = useAppDispatch();
  useEffect(() => {
    let active = true;
    refreshAccessToken().then((token) => {
      if (!active) return;
      if (token) {
        // Resolve the rotated session identity from the API before opening protected routes.
        // The refresh response is intentionally kept minimal in the shared token helper.
        return import('./app/apiClient').then(({ api }) => api.get('/auth/me')).then(({ data }) => {
          if (active) dispatch(setSession({ user: data }));
        });
      }
      dispatch(finishBootstrap());
    }).catch(() => { if (active) { setAccessToken(null); dispatch(finishBootstrap()); } });
    const onExpired = () => dispatch(clearSession());
    window.addEventListener('greenhub:session-expired', onExpired);
    return () => { active = false; window.removeEventListener('greenhub:session-expired', onExpired); };
  }, [dispatch]);
  return null;
}

function AuthGate({ children }: { children: React.ReactNode }) {
  const { authenticated, bootstrapping } = useAppSelector((state) => state.auth);
  if (bootstrapping) return <Box sx={{ minHeight: '100vh', display: 'grid', placeItems: 'center' }}><CircularProgress /></Box>;
  return authenticated ? <>{children}</> : <Navigate to="/login" replace />;
}

function RoleGate({ roles, children }: { roles: string[]; children: React.ReactNode }) {
  const user = useAppSelector((state) => state.auth.user);
  if (!user || !roles.includes(user.roleCode)) return <Navigate to="/app" replace />;
  return <>{children}</>;
}

export default function App() {
  return <BrowserRouter>
    <AuthBootstrap />
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/" element={<Navigate to="/app" replace />} />
      <Route path="/app" element={<AuthGate><AppShell /></AuthGate>}>
        <Route index element={<DashboardPage />} />
        <Route path="stations" element={<RoleGate roles={['ADMIN', 'EV_OWNER', 'STATION_OPERATOR', 'OPERATIONS_MANAGER']}><StationsPage /></RoleGate>} />
        <Route path="vehicles" element={<RoleGate roles={['EV_OWNER', 'ADMIN']}><VehiclesPage /></RoleGate>} />
        <Route path="bookings" element={<RoleGate roles={['ADMIN', 'EV_OWNER', 'STATION_OPERATOR', 'OPERATIONS_MANAGER']}><BookingsPage /></RoleGate>} />
        <Route path="sessions" element={<RoleGate roles={['ADMIN', 'EV_OWNER', 'STATION_OPERATOR', 'OPERATIONS_MANAGER']}><SessionsPage /></RoleGate>} />
        <Route path="maintenance" element={<MaintenancePage />} />
        <Route path="reports" element={<RoleGate roles={['ADMIN', 'STATION_OPERATOR', 'OPERATIONS_MANAGER']}><ReportsPage /></RoleGate>} />
        <Route path="audit" element={<RoleGate roles={['ADMIN', 'OPERATIONS_MANAGER']}><AuditPage /></RoleGate>} />
        <Route path="admin" element={<RoleGate roles={['ADMIN']}><AdminPage /></RoleGate>} />
        <Route path="qa" element={<QaWorkbenchPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/app" replace />} />
    </Routes>
  </BrowserRouter>;
}
