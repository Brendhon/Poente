// @vitest-environment jsdom
import { AxiosError, AxiosHeaders, type InternalAxiosRequestConfig } from 'axios';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { clearAuthSession, setAccessToken } from '@/shared/session/auth-session';
import { apiClient, setUnauthorizedHandler } from './http-client';

const originalAdapter = apiClient.defaults.adapter;

afterEach(() => {
  apiClient.defaults.adapter = originalAdapter;
  setUnauthorizedHandler(null);
  clearAuthSession();
  window.localStorage.clear();
});

describe('apiClient interceptors', () => {
  it('attaches Bearer token on protected endpoints and omits it on /auth/google and /actuator/health', async () => {
    setAccessToken('jwt-token-123');
    const seenAuthHeaders: Array<string | undefined> = [];

    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      seenAuthHeaders.push(config.headers.Authorization as string | undefined);
      return {
        data: { ok: true },
        status: 200,
        statusText: 'OK',
        headers: new AxiosHeaders(),
        config,
      };
    };

    await apiClient.get('/auth/me');
    await apiClient.post('/auth/google', { idToken: 'google-token' });
    await apiClient.get('/actuator/health');

    expect(seenAuthHeaders).toEqual(['Bearer jwt-token-123', undefined, undefined]);
  });

  it('invokes unauthorized handler on 401 from protected routes', async () => {
    const onUnauthorized = vi.fn();
    setUnauthorizedHandler(onUnauthorized);

    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      throw new AxiosError(
        'Unauthorized',
        'ERR_BAD_REQUEST',
        config,
        {},
        {
          status: 401,
          statusText: 'Unauthorized',
          headers: new AxiosHeaders(),
          config,
          data: { error: 'Unauthorized', code: 'UNAUTHORIZED', message: 'Authentication required' },
        },
      );
    };

    await expect(apiClient.get('/trips')).rejects.toThrow();
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });

  it('does not invoke unauthorized handler on 401 from /auth/google', async () => {
    const onUnauthorized = vi.fn();
    setUnauthorizedHandler(onUnauthorized);

    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      throw new AxiosError(
        'Unauthorized',
        'ERR_BAD_REQUEST',
        config,
        {},
        {
          status: 401,
          statusText: 'Unauthorized',
          headers: new AxiosHeaders(),
          config,
          data: {
            error: 'Unauthorized',
            code: 'INVALID_GOOGLE_TOKEN',
            message: 'Google ID token is invalid',
          },
        },
      );
    };

    await expect(apiClient.post('/auth/google', { idToken: 'bad' })).rejects.toThrow();
    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  it('does not invoke unauthorized handler on 401 from /actuator/health', async () => {
    const onUnauthorized = vi.fn();
    setUnauthorizedHandler(onUnauthorized);

    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      throw new AxiosError(
        'Unauthorized',
        'ERR_BAD_REQUEST',
        config,
        {},
        {
          status: 401,
          statusText: 'Unauthorized',
          headers: new AxiosHeaders(),
          config,
          data: {
            error: 'Unauthorized',
            code: 'UNAUTHORIZED',
            message: 'Unauthorized',
          },
        },
      );
    };

    await expect(apiClient.get('/actuator/health')).rejects.toThrow();
    expect(onUnauthorized).not.toHaveBeenCalled();
  });
});
