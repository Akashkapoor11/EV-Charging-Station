import { createTheme } from '@mui/material/styles';

// ── Brand tokens ──────────────────────────────────────────────────────────────
const forestLight = '#116B4F';
const forestDark  = '#4EBB8B';
const ink         = '#142A22';

// ── Light palette constants ───────────────────────────────────────────────────
const canvasLight  = '#F3F6F3';
const borderLight  = '#E5ECE7';

// ── Dark palette constants ────────────────────────────────────────────────────
const canvasDark   = '#0E1E17';
const paperDark    = '#152B1F';
const borderDark   = '#1E3828';

export function createAppTheme(mode: 'light' | 'dark') {
  const dark = mode === 'dark';
  const forest  = dark ? forestDark  : forestLight;
  const canvas  = dark ? canvasDark  : canvasLight;
  const paper   = dark ? paperDark   : '#FFFFFF';
  const border  = dark ? borderDark  : borderLight;

  return createTheme({
    palette: {
      mode,
      primary: {
        main:         forest,
        dark:         dark ? '#2E9A6E' : '#0B4F3A',
        light:        dark ? '#1E4435' : '#DDF2E8',
        contrastText: dark ? '#0B1F14' : '#FFFFFF',
      },
      secondary: {
        main:  dark ? '#7CA890' : '#294E43',
        dark:  dark ? '#5A8070' : '#18382E',
        light: dark ? '#1A3528' : '#E7F0EB',
      },
      success: {
        main:  dark ? '#50C87C' : '#16845B',
        dark:  dark ? '#3A9A5E' : '#0D6543',
        light: dark ? '#1A3A28' : '#E5F5EC',
      },
      warning: {
        main:  dark ? '#E8A83A' : '#B7791F',
        dark:  dark ? '#B07B22' : '#8F5B12',
        light: dark ? '#3A2A10' : '#FFF5DF',
      },
      error: {
        main:  dark ? '#E07068' : '#C4544E',
        dark:  dark ? '#B84E48' : '#963A35',
        light: dark ? '#3A1A18' : '#FDEDEA',
      },
      info: {
        main:  dark ? '#5A9ED4' : '#3977A8',
        dark:  dark ? '#3A7DAA' : '#27577F',
        light: dark ? '#1A2C3A' : '#EAF3FA',
      },
      background: { default: canvas, paper },
      text: {
        primary:   dark ? '#E8F5EE' : ink,
        secondary: dark ? '#8BAD9A' : '#718078',
      },
      divider: border,
    },
    shape: { borderRadius: 14 },
    typography: {
      fontFamily: 'Inter, "DM Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
      h1: { fontWeight: 800, letterSpacing: '-0.055em', lineHeight: 1.02 },
      h2: { fontWeight: 800, letterSpacing: '-0.045em', lineHeight: 1.08 },
      h3: { fontWeight: 800, letterSpacing: '-0.04em',  lineHeight: 1.12 },
      h4: { fontWeight: 800, letterSpacing: '-0.035em', lineHeight: 1.16 },
      h5: { fontWeight: 750, letterSpacing: '-0.025em' },
      h6: { fontWeight: 750, letterSpacing: '-0.02em' },
      subtitle1: { fontWeight: 650 },
      button:  { textTransform: 'none', fontWeight: 750, letterSpacing: '-0.01em' },
      overline: { fontWeight: 800, letterSpacing: '.13em' },
    },
    components: {
      MuiCssBaseline: {
        styleOverrides: {
          body: { backgroundColor: canvas, color: dark ? '#E8F5EE' : ink },
          '*': { boxSizing: 'border-box' },
          '::selection': {
            background: dark ? '#2A5C40' : '#BCE8D0',
            color:      dark ? '#E8F5EE' : '#103C2C',
          },
        },
      },
      MuiPaper: { styleOverrides: { root: { backgroundImage: 'none' } } },
      MuiCard: {
        styleOverrides: {
          root: {
            border: `1px solid ${border}`,
            borderRadius: 18,
            boxShadow: dark
              ? '0 7px 24px rgba(0,0,0,.35)'
              : '0 7px 24px rgba(24, 54, 40, 0.045)',
            transition: 'border-color .18s ease, box-shadow .18s ease, transform .18s ease',
          },
        },
      },
      MuiButton: {
        styleOverrides: {
          root: { borderRadius: 11, paddingInline: 17, minHeight: 42, boxShadow: 'none' },
          contained: {
            boxShadow: dark
              ? '0 5px 12px rgba(78,187,139,.2)'
              : '0 5px 12px rgba(17,107,79,.15)',
            '&:hover': {
              boxShadow: dark
                ? '0 8px 18px rgba(78,187,139,.28)'
                : '0 8px 18px rgba(17,107,79,.2)',
            },
          },
          outlined: {
            borderColor: dark ? '#2A4538' : '#D9E4DD',
            '&:hover': {
              borderColor:     dark ? '#3D6652' : '#AFCDBB',
              backgroundColor: dark ? '#1A3528' : '#F5FAF7',
            },
          },
        },
      },
      MuiIconButton: { styleOverrides: { root: { borderRadius: 11 } } },
      MuiTextField: { defaultProps: { size: 'small', fullWidth: true } },
      MuiOutlinedInput: {
        styleOverrides: {
          root: {
            borderRadius: 11,
            backgroundColor: paper,
            '& fieldset': { borderColor: dark ? '#2A4538' : '#DDE6E0' },
            '&:hover fieldset': { borderColor: dark ? '#3D6652' : '#AFC7B8' },
            '&.Mui-focused fieldset': { borderWidth: 1.5 },
          },
        },
      },
      MuiTableCell: {
        styleOverrides: {
          head: {
            fontWeight: 800,
            color:      dark ? '#8BAD9A' : '#52645A',
            background: dark ? '#112218' : '#F6F9F7',
          },
          root: { borderColor: dark ? '#1E3828' : '#EDF1EE' },
        },
      },
      MuiChip: {
        styleOverrides: {
          root:      { borderRadius: 8, fontWeight: 750 },
          sizeSmall: { height: 25 },
        },
      },
      MuiAlert:  { styleOverrides: { root: { borderRadius: 12 }, message: { fontSize: 13 } } },
      MuiDialog: {
        styleOverrides: {
          paper: {
            borderRadius: 18,
            border: `1px solid ${border}`,
            boxShadow: dark
              ? '0 24px 80px rgba(0,0,0,.55)'
              : '0 24px 80px rgba(15,40,28,.18)',
          },
        },
      },
      MuiTooltip: { styleOverrides: { tooltip: { borderRadius: 8, fontWeight: 650 } } },
    },
  });
}

// Legacy default export for any file still importing `theme` directly
export const theme = createAppTheme('light');
