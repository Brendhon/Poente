import { AxiosError, AxiosHeaders, type InternalAxiosRequestConfig } from 'axios';
import { describe, expect, it } from 'vitest';
import {
  getProfileLoadErrorKey,
  getProfileSaveErrorKey,
  getSavedTravelerErrorKey,
} from './profile-errors';

function makeApiError(status: number, code?: string) {
  const config = { headers: new AxiosHeaders() } as InternalAxiosRequestConfig;
  return new AxiosError('Request failed', 'ERR_BAD_REQUEST', config, undefined, {
    status,
    statusText: 'Error',
    headers: new AxiosHeaders(),
    config,
    data: code ? { error: 'Error', code, message: 'Internal English detail' } : {},
  });
}

describe('profile-errors', () => {
  it('returns network-specific error keys', () => {
    const config = { headers: new AxiosHeaders() } as InternalAxiosRequestConfig;
    const networkError = new AxiosError('Network Error', 'ERR_NETWORK', config);

    expect(getProfileLoadErrorKey(networkError)).toBe('errors.network');
    expect(getProfileSaveErrorKey(networkError)).toBe('errors.saveNetwork');
  });

  it('branches on VALIDATION_ERROR / INVALID_REQUEST for saves', () => {
    expect(getProfileSaveErrorKey(makeApiError(400, 'VALIDATION_ERROR'))).toBe('errors.invalid');
    expect(getProfileSaveErrorKey(makeApiError(400, 'INVALID_REQUEST'))).toBe('errors.invalid');
    expect(getProfileSaveErrorKey(makeApiError(500, 'INTERNAL_ERROR'))).toBe('errors.save');
    expect(getProfileLoadErrorKey(makeApiError(500))).toBe('errors.load');
  });

  it('classifies saved-traveler failures by code or status and uses an operation-specific fallback', () => {
    expect(
      getSavedTravelerErrorKey(makeApiError(404, 'SAVED_TRAVELER_NOT_FOUND'), 'removeError'),
    ).toBe('savedTravelers.notFound');
    expect(getSavedTravelerErrorKey(makeApiError(404), 'loadDescription')).toBe(
      'savedTravelers.notFound',
    );
    expect(getSavedTravelerErrorKey(makeApiError(400, 'VALIDATION_ERROR'), 'saveError')).toBe(
      'savedTravelers.invalid',
    );
    expect(getSavedTravelerErrorKey(makeApiError(500), 'removeError')).toBe(
      'savedTravelers.removeError',
    );
  });
});
