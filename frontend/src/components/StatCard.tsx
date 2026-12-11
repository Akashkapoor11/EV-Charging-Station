import { Box, Card, CardContent, Stack, Typography } from '@mui/material';

const tones = {
  green: { soft: '#E7F5EC', ink: '#176B4F', line: '#A8D9BB' },
  blue: { soft: '#EAF2FB', ink: '#356F9F', line: '#B8D1E8' },
  amber: { soft: '#FFF4E1', ink: '#A66D18', line: '#EBD09B' },
  red: { soft: '#FCEDEC', ink: '#B44D47', line: '#E9BAB6' },
} as const;

export function StatCard({ label, value, caption, icon, tone = 'green' }: {
  label: string; value: string | number; caption?: string; icon: React.ReactNode; tone?: keyof typeof tones;
}) {
  const colors = tones[tone];
  return (
    <Card className="gh-stat-card gh-card-hover">
      <CardContent sx={{ p: { xs: 2, md: 2.4 }, position: 'relative', zIndex: 1, '&:last-child': { pb: { xs: 2, md: 2.4 } } }}>
        <Stack direction="row" justifyContent="space-between" alignItems="center" spacing={1.5}>
          <Typography sx={{ color: '#718078', fontSize: 11, fontWeight: 800, letterSpacing: '.015em' }}>{label}</Typography>
          <Box className="gh-stat-icon" sx={{ color: colors.ink, bgcolor: colors.soft, border: `1px solid ${colors.line}55` }}>{icon}</Box>
        </Stack>
        <Typography className="gh-stat-value" sx={{ mt: 1.45, position: 'relative', zIndex: 1 }}>{value}</Typography>
        {caption && <Typography sx={{ mt: .7, fontSize: 10.5, color: '#86938C', fontWeight: 600, position: 'relative', zIndex: 1 }}>{caption}</Typography>}
      </CardContent>
    </Card>
  );
}
