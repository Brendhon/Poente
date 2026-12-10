import { AxiosError, AxiosHeaders } from 'axios';
import { describe, expect, it } from 'vitest';
import { getSignInErrorKey } from './auth-errors';

function makeApiError(status: number, code: string) {
  return new AxiosError(
    'Request failed',
    'ERR_BAD_REQUEST',
    undefined,
    {},
    {
      status,
      statusText: 'Error',
      headers: new AxiosHeaders(),
      config: { headers: new AxiosHeaders() },
      data: { error: 'Error', code, message: 'raw backend prose that must never appear' },
    },
  );
}

describe('getSignInErrorKey', () => {
  it('maps INVALID_GOOGLE_TOKEN to the Google verification error key', () => {
    expect(getSignInErrorKey(makeApiError(401, 'INVALID_GOOGLE_TOKEN'))).toBe(
      'errors.invalidGoogle',
    );
    expect(getSignInErrorKey(makeApiError(401, 'UNAUTHORIZED'))).toBe('errors.invalidGoogle');
  });

  it('maps VALIDATION_ERROR and INVALID_REQUEST to incomplete payload key', () => {
    expect(getSignInErrorKey(makeApiError(400, 'VALIDATION_ERROR'))).toBe('errors.invalidRequest');
    expect(getSignInErrorKey(makeApiError(400, 'INVALID_REQUEST'))).toBe('errors.invalidRequest');
  });

  it('maps network errors to connectivity guidance', () => {
    const networkErr = new AxiosError('Network Error', 'ERR_NETWORK');
    expect(getSignInErrorKey(networkErr)).toBe('errors.network');
  });

  it('falls back to a generic sign-in error key for unknown failures', () => {
    expect(getSignInErrorKey(new Error('boom'))).toBe('errors.signIn');
  });
});
