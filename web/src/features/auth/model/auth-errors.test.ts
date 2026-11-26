import { AxiosError, AxiosHeaders } from 'axios';
import { describe, expect, it } from 'vitest';
import { getSignInErrorMessage } from './auth-errors';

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

describe('getSignInErrorMessage', () => {
  it('maps INVALID_GOOGLE_TOKEN to a friendly pt-BR message without backend prose', () => {
    const message = getSignInErrorMessage(makeApiError(401, 'INVALID_GOOGLE_TOKEN'));
    expect(message).toContain('conta Google');
    expect(message).not.toContain('raw backend prose');
  });

  it('maps VALIDATION_ERROR and INVALID_REQUEST to incomplete payload message', () => {
    expect(getSignInErrorMessage(makeApiError(400, 'VALIDATION_ERROR'))).toContain(
      'não enviou todas as informações',
    );
    expect(getSignInErrorMessage(makeApiError(400, 'INVALID_REQUEST'))).toContain(
      'não enviou todas as informações',
    );
  });

  it('maps network errors to connectivity guidance', () => {
    const networkErr = new AxiosError('Network Error', 'ERR_NETWORK');
    expect(getSignInErrorMessage(networkErr)).toContain('Confira sua internet');
  });

  it('falls back to a generic pt-BR error for unknown failures', () => {
    expect(getSignInErrorMessage(new Error('boom'))).toContain('fazer seu login');
  });
});
