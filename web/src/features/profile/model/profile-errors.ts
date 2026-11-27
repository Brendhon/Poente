import { readApiError } from '@/shared/api/error-reader';

export function getProfileLoadErrorMessage(error: unknown): string {
  const parsed = readApiError(error);

  if (parsed.kind === 'network') {
    return 'Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.';
  }

  return 'Não foi possível carregar suas preferências agora. Tente novamente em instantes.';
}

export function getProfileSaveErrorMessage(error: unknown): string {
  const parsed = readApiError(error);

  if (parsed.kind === 'network') {
    return 'Não foi possível conectar ao servidor. Verifique sua conexão e tente salvar novamente.';
  }

  if (
    parsed.kind === 'api' &&
    (parsed.code === 'VALIDATION_ERROR' || parsed.code === 'INVALID_REQUEST')
  ) {
    return 'Revise os campos do perfil e tente novamente.';
  }

  return 'Não foi possível salvar suas preferências agora. Tente novamente em instantes.';
}
