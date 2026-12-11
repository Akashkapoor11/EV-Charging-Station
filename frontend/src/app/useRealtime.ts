import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { io } from 'socket.io-client';
import { apiBaseUrl, getAccessToken } from './apiClient';

/** Keeps network screens fresh from authenticated server-pushed charger/session events. */
export function useRealtimeInvalidation() {
  const queryClient = useQueryClient();
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    let socket: ReturnType<typeof io> | null = null;

    const connect = () => {
      const token = getAccessToken();
      if (!token) {
        socket?.disconnect();
        socket = null;
        setConnected(false);
        return;
      }
      socket?.disconnect();
      const origin = apiBaseUrl.replace(/\/api\/v1\/?$/, '');
      socket = io(`${origin}/realtime`, {
        auth: { token },
        withCredentials: true,
        reconnection: true,
        reconnectionAttempts: 8,
        reconnectionDelay: 500,
        timeout: 8_000,
      });
      socket.on('connect', () => setConnected(true));
      socket.on('disconnect', () => setConnected(false));
      socket.on('connect_error', () => setConnected(false));
      socket.on('network:status-changed', refreshNetwork);
      socket.on('network:session-changed', refreshSessions);
    };

    const refreshNetwork = () => {
      void queryClient.invalidateQueries({ queryKey: ['stations'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      void queryClient.invalidateQueries({ queryKey: ['reports'] });
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
    };
    const refreshSessions = () => {
      void queryClient.invalidateQueries({ queryKey: ['sessions'] });
      void queryClient.invalidateQueries({ queryKey: ['bookings'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
    };

    connect();
    window.addEventListener('greenhub:access-token-changed', connect);
    return () => {
      window.removeEventListener('greenhub:access-token-changed', connect);
      socket?.disconnect();
      setConnected(false);
    };
  }, [queryClient]);

  return connected;
}
