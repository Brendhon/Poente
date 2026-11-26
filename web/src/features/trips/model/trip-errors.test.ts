import { AxiosError, AxiosHeaders } from 'axios';
import { describe, expect, it } from 'vitest';
import {
  getTripDeleteErrorMessage,
  getTripSaveErrorMessage,
  getTripsLoadErrorMessage,
  isTripMissingOrInvalidIdError,
  isTripNotFoundError,
} from './trip-errors';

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

describe('trip-errors', () => {
  it('identifies not found and malformed trip ID errors without leaking backend prose', () => {
    expect(isTripNotFoundError(makeApiError(404, 'TRIP_NOT_FOUND'))).toBe(true);
    expect(isTripNotFoundError(makeApiError(400, 'INVALID_REQUEST'))).toBe(false);
    expect(isTripMissingOrInvalidIdError(makeApiError(400, 'INVALID_REQUEST'))).toBe(true);
    expect(isTripMissingOrInvalidIdError(new AxiosError('Network', 'ERR_NETWORK'))).toBe(false);
  });

  it('maps load, save, and delete errors to pt-BR copy without backend prose', () => {
    const networkErr = new AxiosError('Network', 'ERR_NETWORK');
    expect(getTripsLoadErrorMessage(networkErr)).toContain('conectar ao servidor');
    expect(getTripsLoadErrorMessage(makeApiError(500, 'INTERNAL'))).toContain(
      'carregar suas viagens',
    );

    const validationMsg = getTripSaveErrorMessage(makeApiError(400, 'VALIDATION_ERROR'));
    expect(validationMsg).toContain('Revise os campos');
    expect(validationMsg).not.toContain('raw backend prose');

    expect(getTripSaveErrorMessage(makeApiError(404, 'TRIP_NOT_FOUND'))).toContain(
      'não foi encontrada',
    );
    expect(getTripDeleteErrorMessage(networkErr)).toContain('conectar ao servidor');
    expect(getTripDeleteErrorMessage(makeApiError(404, 'TRIP_NOT_FOUND'))).toContain(
      'não foi encontrada',
    );
  });
});
