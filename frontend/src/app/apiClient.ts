import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';

const baseURL = import.meta.env.VITE_API_BASE_URL || '/api/v1';
let accessToken: string | null = null;
let refreshPromise: Promise<string | null> | null = null;

export function setAccessToken(token: string | null) {
  accessToken = token;
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('greenhub:access-token-changed'));
}

export function getAccessToken() {
  return accessToken;
}

/** Single-flight refresh prevents parallel API requests from rotating the same cookie twice. */
export async function refreshAccessToken(): Promise<string | null> {
  if (!refreshPromise) {
    refreshPromise = axios.post(`${baseURL}/auth/refresh`, {}, { withCredentials: true, timeout: 10_000 })
      .then((response) => {
        const token = response.data?.accessToken as string | undefined;
        if (!token) throw new Error('Refresh endpoint did not return an access token');
        setAccessToken(token);
        return token;
      })
      .catch(() => {
        setAccessToken(null);
        window.dispatchEvent(new CustomEvent('greenhub:session-expired'));
        return null;
      })
      .finally(() => { refreshPromise = null; });
  }
  return refreshPromise;
}

export const api = axios.create({ baseURL, withCredentials: true, timeout: 20_000 });

api.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`;
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const original = error.config as (InternalAxiosRequestConfig & { _retry?: boolean }) | undefined;
    if (error.response?.status !== 401 || !original || original._retry || original.url?.includes('/auth/refresh') || original.url?.includes('/auth/login') || original.url?.includes('/auth/register')) {
      return Promise.reject(error);
    }
    original._retry = true;
    const token = await refreshAccessToken();
    if (!token) return Promise.reject(error);
    original.headers.Authorization = `Bearer ${token}`;
    return api(original);
  },
);

export const apiBaseUrl = baseURL;
