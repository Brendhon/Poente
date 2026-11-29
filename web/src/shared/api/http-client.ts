import axios from 'axios';
import { getAccessToken } from '@/shared/session/auth-session';

const PUBLIC_AUTH_PATHS = ['/auth/google'];

type UnauthorizedHandler = () => void;

let unauthorizedHandler: UnauthorizedHandler | null = null;

function isPublicAuthRequest(url: string | undefined): boolean {
  if (!url) {
    return false;
  }
  const normalized = url.startsWith('/') ? url : `/${url}`;
  return PUBLIC_AUTH_PATHS.some(
    (path) =>
      normalized === path || normalized.startsWith(`${path}?`) || normalized.startsWith(`${path}/`),
  );
}

export const apiClient = axios.create({
  headers: {
    'Content-Type': 'application/json',
  },
});

export function configureApiClient(baseURL: string): void {
  apiClient.defaults.baseURL = baseURL;
}

export function setUnauthorizedHandler(handler: UnauthorizedHandler | null): void {
  unauthorizedHandler = handler;
}

/** Lets the streaming client reuse the session-expiry handling of `apiClient`. */
export function notifyUnauthorized(): void {
  unauthorizedHandler?.();
}

apiClient.interceptors.request.use((config) => {
  if (!isPublicAuthRequest(config.url)) {
    // Read token per request so sign-in or sign-out in another tab takes effect immediately.
    const token = getAccessToken();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  (error: unknown) => {
    if (
      axios.isAxiosError(error) &&
      error.response?.status === 401 &&
      !isPublicAuthRequest(error.config?.url)
    ) {
      unauthorizedHandler?.();
    }
    return Promise.reject(error);
  },
);
