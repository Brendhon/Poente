import { AxiosError, AxiosHeaders, type InternalAxiosRequestConfig } from 'axios';
import { describe, expect, it } from 'vitest';
import { getProfileLoadErrorMessage, getProfileSaveErrorMessage } from './profile-errors';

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
  it('returns network-specific pt-BR error messages without exposing backend prose', () => {
    const config = { headers: new AxiosHeaders() } as InternalAxiosRequestConfig;
    const networkError = new AxiosError('Network Error', 'ERR_NETWORK', config);

    expect(getProfileLoadErrorMessage(networkError)).toContain('conexão');
    expect(getProfileSaveErrorMessage(networkError)).toContain('conexão');
  });

  it('branches on VALIDATION_ERROR / INVALID_REQUEST for saves', () => {
    expect(getProfileSaveErrorMessage(makeApiError(400, 'VALIDATION_ERROR'))).toContain(
      'Revise os campos',
    );
    expect(getProfileSaveErrorMessage(makeApiError(400, 'INVALID_REQUEST'))).toContain(
      'Revise os campos',
    );
    expect(getProfileSaveErrorMessage(makeApiError(500, 'INTERNAL_ERROR'))).toContain(
      'Não foi possível salvar',
    );
    expect(getProfileLoadErrorMessage(makeApiError(500))).toContain('Não foi possível carregar');
  });
});
