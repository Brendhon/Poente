import { readApiError } from '@/shared/api/error-reader';

export function isTripNotFoundError(error: unknown): boolean {
  const parsed = readApiError(error);
  return parsed.kind === 'api' && (parsed.status === 404 || parsed.code === 'TRIP_NOT_FOUND');
}

export function isTripMissingOrInvalidIdError(error: unknown): boolean {
  const parsed = readApiError(error);
  if (parsed.kind !== 'api') {
    return false;
  }
  return (
    parsed.status === 404 ||
    parsed.code === 'TRIP_NOT_FOUND' ||
    (parsed.status === 400 && parsed.code === 'INVALID_REQUEST')
  );
}

export function getTripsLoadErrorMessage(error: unknown): string {
  const parsed = readApiError(error);

  if (parsed.kind === 'network') {
    return 'Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.';
  }

  return 'Não foi possível carregar suas viagens agora. Tente novamente em instantes.';
}

export function getTripSaveErrorMessage(error: unknown): string {
  const parsed = readApiError(error);

  if (parsed.kind === 'network') {
    return 'Não foi possível conectar ao servidor. Verifique sua conexão e tente salvar novamente.';
  }

  if (parsed.kind === 'api') {
    if (parsed.status === 404 || parsed.code === 'TRIP_NOT_FOUND') {
      return 'Esta viagem não foi encontrada ou já foi removida.';
    }
    if (parsed.code === 'VALIDATION_ERROR' || parsed.code === 'INVALID_REQUEST') {
      return 'Revise os campos da viagem e tente novamente.';
    }
  }

  return 'Não foi possível salvar a viagem agora. Tente novamente em instantes.';
}

export function getTripDeleteErrorMessage(error: unknown): string {
  const parsed = readApiError(error);

  if (parsed.kind === 'network') {
    return 'Não foi possível conectar ao servidor. Verifique sua conexão e tente excluir novamente.';
  }

  if (parsed.kind === 'api' && (parsed.status === 404 || parsed.code === 'TRIP_NOT_FOUND')) {
    return 'Esta viagem não foi encontrada ou já foi removida.';
  }

  return 'Não foi possível excluir a viagem agora. Tente novamente em instantes.';
}
