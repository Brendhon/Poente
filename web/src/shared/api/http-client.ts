import axios from 'axios';
import { getAccessToken } from '@/shared/session/auth-session';

const PUBLIC_AUTH_PATHS = ['/auth/google'];

export const apiClient = axios.create({
  headers: {
    'Content-Type': 'application/json',
  },
});

export function configureApiClient(baseURL: string): void {
  apiClient.defaults.baseURL = baseURL;
}

apiClient.interceptors.request.use((config) => {
  const url = config.url ?? '';
  const isPublicAuth = PUBLIC_AUTH_PATHS.some((path) => url.startsWith(path));
  if (!isPublicAuth) {
    // Read token per request so sign-in or sign-out in another tab takes effect immediately.
    const token = getAccessToken();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
  }
  return config;
});
