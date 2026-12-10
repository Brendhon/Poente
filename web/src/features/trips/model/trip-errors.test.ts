import { i18next } from '@/shared/i18n';
import { AxiosError, AxiosHeaders } from 'axios';
import { describe, expect, it } from 'vitest';
import {
  getActivityDeleteErrorMessage,
  getActivityLoadErrorMessage,
  getActivitySaveErrorMessage,
  getItineraryLoadErrorMessage,
  getPlacesErrorMessage,
  getTripDeleteErrorMessage,
  getTripSaveErrorMessage,
  getTripsLoadErrorMessage,
  getTravelerSaveErrorMessage,
  isActivityMissingOrInvalidIdError,
  isTripDatesConflictError,
  isTripMissingOrInvalidIdError,
  isTripNotFoundError,
} from './trip-errors';

const t = i18next.getFixedT('pt-BR', 'trips');

function makeApiError(status: number, code: string, details?: Record<string, unknown>) {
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
      data: {
        error: 'Error',
        code,
        message: 'raw backend prose that must never appear',
        ...(details ? { details } : {}),
      },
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
    expect(getTripsLoadErrorMessage(networkErr, t)).toContain('conectar ao servidor');
    expect(getTripsLoadErrorMessage(makeApiError(500, 'INTERNAL'), t)).toContain(
      'carregar suas viagens',
    );

    const validationMsg = getTripSaveErrorMessage(makeApiError(400, 'VALIDATION_ERROR'), t);
    expect(validationMsg).toContain('Revise os campos');
    expect(validationMsg).not.toContain('raw backend prose');

    expect(getTripSaveErrorMessage(makeApiError(404, 'TRIP_NOT_FOUND'), t)).toContain(
      'não foi encontrada',
    );
    expect(getTripDeleteErrorMessage(networkErr, t)).toContain('conectar ao servidor');
    expect(getTripDeleteErrorMessage(makeApiError(404, 'TRIP_NOT_FOUND'), t)).toContain(
      'não foi encontrada',
    );
  });

  it('formats TRIP_DATES_CONFLICT_WITH_ACTIVITIES in pt-BR with singular and plural counts', () => {
    const singleConflict = makeApiError(409, 'TRIP_DATES_CONFLICT_WITH_ACTIVITIES', {
      affectedActivitiesCount: 1,
    });
    expect(isTripDatesConflictError(singleConflict)).toBe(true);
    expect(getTripSaveErrorMessage(singleConflict, t)).toContain('1 atividade ficaria fora');
    expect(getTripSaveErrorMessage(singleConflict, t)).not.toContain('raw backend prose');

    const pluralConflict = makeApiError(409, 'TRIP_DATES_CONFLICT_WITH_ACTIVITIES', {
      affectedActivitiesCount: 3,
    });
    expect(getTripSaveErrorMessage(pluralConflict, t)).toContain('3 atividades ficariam fora');

    const english = i18next.getFixedT('en', 'trips');
    expect(getTripSaveErrorMessage(singleConflict, english)).toContain(
      '1 activity would fall outside',
    );
    expect(getTripSaveErrorMessage(pluralConflict, english)).toContain(
      '3 activities would fall outside',
    );

    const fallbackConflict = makeApiError(409, 'TRIP_DATES_CONFLICT_WITH_ACTIVITIES');
    expect(getTripSaveErrorMessage(fallbackConflict, t)).toContain('existem atividades fora');
  });

  it('maps activity, itinerary, and Google Places errors without leaking backend prose', () => {
    const networkErr = new AxiosError('Network', 'ERR_NETWORK');

    expect(isActivityMissingOrInvalidIdError(makeApiError(404, 'ACTIVITY_NOT_FOUND'))).toBe(true);
    expect(isActivityMissingOrInvalidIdError(makeApiError(400, 'INVALID_REQUEST'))).toBe(true);
    expect(getItineraryLoadErrorMessage(networkErr, t)).toContain('conectar ao servidor');
    expect(getActivityLoadErrorMessage(makeApiError(404, 'ACTIVITY_NOT_FOUND'), t)).toContain(
      'não foi encontrada',
    );
    expect(getActivitySaveErrorMessage(makeApiError(400, 'VALIDATION_ERROR'), t)).toContain(
      'Revise os dados',
    );
    expect(getActivityDeleteErrorMessage(networkErr, t)).toContain('conectar ao servidor');

    expect(getPlacesErrorMessage(makeApiError(504, 'PLACES_TIMEOUT'), t)).toContain(
      'demorou mais do que o esperado',
    );
    expect(getPlacesErrorMessage(makeApiError(503, 'PLACES_UNAVAILABLE'), t)).toContain(
      'indisponível no momento',
    );
    expect(getPlacesErrorMessage(makeApiError(404, 'PLACE_NOT_FOUND'), t)).toContain(
      'detalhes deste local',
    );
  });

  it('maps traveler save errors to pt-BR copy without backend prose', () => {
    expect(getTravelerSaveErrorMessage(makeApiError(404, 'TRAVELER_NOT_FOUND'), t)).toBe(
      'Este viajante já foi removido. Atualize a página e tente novamente.',
    );
    const generic = getTravelerSaveErrorMessage(makeApiError(500, 'INTERNAL'), t);
    expect(generic).toBe('Não foi possível salvar a alteração. Tente novamente.');
    expect(getTravelerSaveErrorMessage(new AxiosError('Network', 'ERR_NETWORK'), t)).toBe(generic);
  });
});
