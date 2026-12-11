import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { useNavigate } from 'react-router-dom';
import { Alert, Box, Button, Card, CardContent, Chip, Container, Divider, Grid, InputAdornment, Stack, TextField, Typography } from '@mui/material';
import BoltRoundedIcon from '@mui/icons-material/BoltRounded';
import EvStationRoundedIcon from '@mui/icons-material/EvStationRounded';
import ArrowForwardRoundedIcon from '@mui/icons-material/ArrowForwardRounded';
import VerifiedUserRoundedIcon from '@mui/icons-material/VerifiedUserRounded';
import MailOutlineRoundedIcon from '@mui/icons-material/MailOutlineRounded';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import { api, setAccessToken } from '../app/apiClient';
import { useAppDispatch } from '../app/hooks';
import { setSession } from '../features/auth/authSlice';

const loginSchema = z.object({ name: z.string(), email: z.string().trim().email('Enter a valid email address'), password: z.string().min(10, 'Password must contain at least 10 characters') });
type LoginValues = z.infer<typeof loginSchema>;

const demoAccounts = [
  ['EV Owner', 'owner@greenhub.demo'],
  ['EV Owner 2', 'owner2@greenhub.demo'],
  ['Administrator', 'admin@greenhub.demo'],
  ['Station Operator', 'operator@greenhub.demo'],
  ['Maintenance Technician', 'technician@greenhub.demo'],
  ['Operations Manager', 'manager@greenhub.demo'],
];

export function LoginPage() {
  const { register: bind, handleSubmit, setValue, formState: { errors } } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { name: '', email: 'owner@greenhub.demo', password: 'Demo@12345' },
  });
  const [register, setRegister] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const dispatch = useAppDispatch();
  const navigate = useNavigate();

  async function submit(values: LoginValues) {
    setError('');
    if (register && values.name.trim().length < 2) { setError('Please enter your full name (at least 2 characters).'); return; }
    setBusy(true);
    try {
      const response = register
        ? await api.post('/auth/register', { name: values.name.trim(), email: values.email, password: values.password })
        : await api.post('/auth/login', { email: values.email, password: values.password });
      setAccessToken(response.data.accessToken);
      dispatch(setSession({ user: response.data.user }));
      navigate('/app', { replace: true });
    } catch (err: any) {
      const message = err?.response?.data?.message || 'Unable to sign in. Check that the API and database are running.';
      setError(Array.isArray(message) ? message.join(', ') : message);
    } finally { setBusy(false); }
  }

  return <Box sx={{ minHeight: '100vh', display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'minmax(0, 1.05fr) minmax(440px, .95fr)' }, bgcolor: '#F4F7F5' }}>
    <Box sx={{ display: { xs: 'none', md: 'flex' }, position: 'relative', overflow: 'hidden', p: 6, color: 'white', flexDirection: 'column', justifyContent: 'space-between', background: 'radial-gradient(circle at 80% 15%, rgba(81,202,140,.34), transparent 30%), linear-gradient(145deg, #0C2C21 0%, #123D2D 55%, #0C211B 100%)' }}>
      <Box sx={{ position: 'absolute', width: 600, height: 600, border: '1px solid rgba(255,255,255,.08)', borderRadius: '50%', right: -240, bottom: -230 }} />
      <Box sx={{ position: 'absolute', width: 420, height: 420, border: '1px solid rgba(255,255,255,.08)', borderRadius: '50%', right: -145, bottom: -140 }} />
      <Stack direction="row" spacing={1.5} alignItems="center" sx={{ position: 'relative' }}><Box sx={{ width: 48, height: 48, borderRadius: 3, display: 'grid', placeItems: 'center', bgcolor: '#20A76B' }}><BoltRoundedIcon sx={{ fontSize: 30 }} /></Box><Box><Typography fontFamily="Manrope" fontWeight={900} letterSpacing="-.02em">GREENHUB</Typography><Typography fontSize={10} letterSpacing=".15em" color="#9CCBB3" fontWeight={800}>CHARGE NETWORK</Typography></Box></Stack>
      <Box sx={{ maxWidth: 620, position: 'relative' }}>
        <Typography sx={{ color: '#7DE0AB', fontSize: 12, fontWeight: 900, letterSpacing: '.15em', mb: 2 }}>SMARTER CHARGING. CLEANER CITIES.</Typography>
        <Typography variant="h1" sx={{ fontSize: { md: 48, lg: 60 }, lineHeight: 1.05, mb: 2.5 }}>Power your next journey.</Typography>
        <Typography sx={{ color: '#B5CEC1', fontSize: 16, lineHeight: 1.8, maxWidth: 520 }}>Discover compatible chargers, reserve with confidence and manage every charging session in one connected network.</Typography>
        <Box sx={{ position: 'relative', mt: 3.2, mb: 1, maxWidth: 500, minHeight: 125, p: 2, overflow: 'hidden', borderRadius: 4, border: '1px solid rgba(255,255,255,.14)', background: 'linear-gradient(115deg,rgba(255,255,255,.09),rgba(255,255,255,.025))', backdropFilter: 'blur(8px)' }}>
          <Stack direction="row" alignItems="center" spacing={1.2}>
            <Box sx={{ width: 46, height: 46, borderRadius: 3, bgcolor: 'rgba(183,239,121,.16)', border: '1px solid rgba(183,239,121,.28)', color: '#B7EF79', display: 'grid', placeItems: 'center' }}><EvStationRoundedIcon sx={{ fontSize: 26 }} /></Box>
            <Box><Typography fontWeight={850} fontSize={13}>One connected charging network</Typography><Typography fontSize={10.5} color="#A8C8B6" sx={{ mt: .3 }}>Discover · Reserve · Charge · Manage</Typography></Box>
          </Stack>
          <Stack direction="row" spacing={1} sx={{ mt: 1.8, flexWrap: 'wrap' }}>
            {['Live charger status', 'Conflict-aware booking', 'Transparent billing'].map((item) => <Chip key={item} size="small" label={item} sx={{ mb: .5, color: '#D8F3E2', bgcolor: 'rgba(255,255,255,.08)', border: '1px solid rgba(255,255,255,.11)', fontSize: 9, fontWeight: 750 }} />)}
          </Stack>
        </Box>
        <Grid container spacing={1.4} sx={{ mt: 1.5 }}>
          {[['Live visibility', 'Charger status in real time'], ['Reliable booking', 'Conflict-aware slot engine'], ['Clear billing', 'Energy and idle-fee breakdown']].map(([title, desc]) => <Grid key={title} size={{ xs: 12, lg: 4 }}><Box sx={{ border: '1px solid rgba(255,255,255,.13)', borderRadius: 3, p: 2, bgcolor: 'rgba(255,255,255,.055)', height: '100%' }}><Typography fontWeight={800}>{title}</Typography><Typography fontSize={12} color="#A7C4B5" sx={{ mt: .5 }}>{desc}</Typography></Box></Grid>)}
        </Grid>
      </Box>
      <Typography fontSize={11} color="#84A997" sx={{ position: 'relative' }}>GREEN MOBILITY CHARGE HUB · ENTERPRISE DEMONSTRATION</Typography>
    </Box>

    <Box sx={{ display: 'grid', placeItems: 'center', p: { xs: 2, sm: 4 } }}>
      <Container maxWidth="sm">
        <Card sx={{ borderRadius: 4, overflow: 'hidden', border: '1px solid #E3EBE5', boxShadow: '0 22px 70px rgba(19,52,35,.10)' }}>
          <CardContent sx={{ p: { xs: 2.7, sm: 3.7 } }}>
            <Stack spacing={.5} sx={{ mb: 3 }}>
              <Stack direction="row" alignItems="center" spacing={.8}><VerifiedUserRoundedIcon sx={{ color: '#16845B', fontSize: 16 }} /><Typography variant="overline" color="primary.main" fontWeight={900} letterSpacing=".14em">SECURE WORKSPACE ACCESS</Typography></Stack>
              <Typography variant="h4" sx={{ fontSize: 30 }}>{register ? 'Create your account' : 'Sign in to your hub'}</Typography>
              <Typography color="text.secondary" variant="body2">{register ? 'Create an EV owner account to get started.' : 'Access your charging network workspace.'}</Typography>
            </Stack>
            {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
            <Box component="form" onSubmit={handleSubmit(submit)}>
              <Stack spacing={2}>
                {register && <TextField label="Full name" {...bind('name')} required error={Boolean(errors.name)} helperText={errors.name?.message} inputProps={{ maxLength: 80 }} />}
                <TextField label="Email address" type="email" {...bind('email')} required error={Boolean(errors.email)} helperText={errors.email?.message} InputProps={{ startAdornment: <InputAdornment position="start"><MailOutlineRoundedIcon color="action" fontSize="small" /></InputAdornment> }} />
                <TextField label="Password" type="password" {...bind('password')} required error={Boolean(errors.password)} helperText={errors.password?.message} InputProps={{ startAdornment: <InputAdornment position="start"><LockOutlinedIcon color="action" fontSize="small" /></InputAdornment> }} />
                <Button type="submit" size="large" variant="contained" disabled={busy}>{busy ? 'Please wait…' : register ? 'Create account' : 'Sign in'} <span style={{ marginLeft: 8 }}>→</span></Button>
                <Button color="inherit" onClick={() => { setRegister(!register); setError(''); }} size="small">{register ? 'Already registered? Sign in' : 'Create a new EV owner account'}</Button>
              </Stack>
            </Box>
            {!register && <>
              <Divider sx={{ my: 2.5 }}><Typography color="text.secondary" sx={{ fontSize: 9, fontWeight: 900, letterSpacing: '.12em' }}>DEMO WORKSPACES</Typography></Divider>
              <Alert severity="info" icon={false} sx={{ mb: 1.5, fontSize: 11, bgcolor: '#F1F7FB', color: '#45657A', '& .MuiAlert-message': { py: .1 } }}>Seeded demo password: <strong>Demo@12345</strong></Alert>
              <Grid container spacing={.8}>
                {demoAccounts.map(([role, account]) => <Grid size={{ xs: 12, sm: 6 }} key={account}><Button fullWidth color="inherit" onClick={() => { setValue('email', account); setValue('password', 'Demo@12345'); }} sx={{ justifyContent: 'space-between', textAlign: 'left', minHeight: 52, px: 1.2, py: .8, border: '1px solid #E8EFEA', borderRadius: 2.5, bgcolor: '#FBFDFC', '&:hover': { borderColor: '#B8D9C4', bgcolor: '#F2F8F3' } }}>
                  <Box sx={{ minWidth: 0 }}><Typography sx={{ display: 'block', fontSize: 10.5, fontWeight: 850, color: '#294B3A' }}>{role}</Typography><Typography sx={{ display: 'block', fontSize: 9, color: '#85938A', textTransform: 'none', whiteSpace: 'normal', overflowWrap: 'anywhere' }}>{account}</Typography></Box><ArrowForwardRoundedIcon sx={{ flexShrink: 0, color: '#6F9B7F', fontSize: 15 }} />
                </Button></Grid>)}
              </Grid>
            </>}
          </CardContent>
        </Card>
        <Typography textAlign="center" color="text.secondary" sx={{ display: 'block', mt: 2, fontSize: 10 }}>Secure access · Role-based workspace · Real-time charger network</Typography>
      </Container>
    </Box>
  </Box>;
}
