import React, { useMemo, useState } from 'react';
import ReactDOM from 'react-dom/client';
import { Provider } from 'react-redux';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { CssBaseline, ThemeProvider } from '@mui/material';
import { store } from './app/store';
import { ColorModeContext } from './app/ColorModeContext';
import { createAppTheme } from './theme/theme';
import App from './App';
import 'leaflet/dist/leaflet.css';
import './styles.css';

const queryClient = new QueryClient({
  defaultOptions: {
    queries:   { staleTime: 15_000, retry: 1, refetchOnWindowFocus: false },
    mutations: { retry: 0 },
  },
});

function Root() {
  const [mode, setMode] = useState<'light' | 'dark'>(() => {
    try {
      return localStorage.getItem('gh-dark-mode') === '1' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });

  const colorMode = useMemo(
    () => ({
      mode,
      toggleColorMode: () => {
        setMode((prev) => {
          const next = prev === 'light' ? 'dark' : 'light';
          try { localStorage.setItem('gh-dark-mode', next === 'dark' ? '1' : '0'); } catch { /* ignore */ }
          return next;
        });
      },
    }),
    [mode],
  );

  const theme = useMemo(() => createAppTheme(mode), [mode]);

  return (
    <ColorModeContext.Provider value={colorMode}>
      <ThemeProvider theme={theme}>
        <CssBaseline />
        <App />
      </ThemeProvider>
    </ColorModeContext.Provider>
  );
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <Provider store={store}>
      <QueryClientProvider client={queryClient}>
        <Root />
      </QueryClientProvider>
    </Provider>
  </React.StrictMode>,
);
