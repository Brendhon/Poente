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

export function isActivityMissingOrInvalidIdError(error: unknown): boolean {
  const parsed = readApiError(error);
  if (parsed.kind !== 'api') {
    return false;
  }
  return (
    parsed.status === 404 ||
    parsed.code === 'TRIP_NOT_FOUND' ||
    parsed.code === 'ACTIVITY_NOT_FOUND' ||
    (parsed.status === 400 && parsed.code === 'INVALID_REQUEST')
  );
}

/** A place lookup failure that a later retry can fix: no connection, throttling, or a server error. */
export function isTransientError(error: unknown): boolean {
  const parsed = readApiError(error);
  return (
    parsed.kind === 'network' ||
    (parsed.kind === 'api' &&
      parsed.status !== undefined &&
      (parsed.status === 429 || parsed.status >= 500))
  );
}

export function isTripDatesConflictError(error: unknown): boolean {
  const parsed = readApiError(error);
  return parsed.kind === 'api' && parsed.code === 'TRIP_DATES_CONFLICT_WITH_ACTIVITIES';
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
    if (parsed.code === 'TRIP_CURRENCY_LOCKED') {
      return 'A viagem já tem custos registrados. Para trocar a moeda, remova os valores nas atividades ou nos custos gerais.';
    }
    if (parsed.code === 'TRIP_DATES_CONFLICT_WITH_ACTIVITIES') {
      const rawCount = parsed.details?.affectedActivitiesCount;
      const count =
        typeof rawCount === 'number' && Number.isInteger(rawCount) && rawCount > 0
          ? rawCount
          : null;

      if (count === 1) {
        return 'Não foi possível alterar as datas da viagem porque 1 atividade ficaria fora do novo período. Ajuste ou remova essa atividade no roteiro antes de salvar.';
      }
      if (count !== null) {
        return `Não foi possível alterar as datas da viagem porque ${count} atividades ficariam fora do novo período. Ajuste ou remova essas atividades no roteiro antes de salvar.`;
      }
      return 'Não foi possível alterar as datas da viagem porque existem atividades fora do novo período. Ajuste ou remova essas atividades no roteiro antes de salvar.';
    }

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

export function getItineraryLoadErrorMessage(error: unknown): string {
  const parsed = readApiError(error);

  if (parsed.kind === 'network') {
    return 'Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.';
  }

  return 'Não foi possível carregar o roteiro da viagem agora. Tente novamente em instantes.';
}

export function getActivityLoadErrorMessage(error: unknown): string {
  const parsed = readApiError(error);

  if (parsed.kind === 'network') {
    return 'Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.';
  }

  if (
    parsed.kind === 'api' &&
    (parsed.status === 404 ||
      parsed.code === 'ACTIVITY_NOT_FOUND' ||
      parsed.code === 'TRIP_NOT_FOUND')
  ) {
    return 'Esta atividade não foi encontrada ou já foi removida.';
  }

  return 'Não foi possível carregar os detalhes da atividade agora.';
}

export function getActivitySaveErrorMessage(error: unknown): string {
  const parsed = readApiError(error);

  if (parsed.kind === 'network') {
    return 'Não foi possível conectar ao servidor. Verifique sua conexão e tente salvar novamente.';
  }

  if (parsed.kind === 'api') {
    if (parsed.code === 'TRIP_NOT_FOUND') {
      return 'Esta viagem não foi encontrada ou já foi removida.';
    }
    if (parsed.code === 'ACTIVITY_COST_CURRENCY_MISMATCH') {
      return 'A moeda da viagem mudou. Reabra o formulário e confira o valor na moeda atual.';
    }
    if (parsed.code === 'ACTIVITY_NOT_FOUND' || parsed.status === 404) {
      return 'Esta atividade não foi encontrada ou já foi removida.';
    }
    if (parsed.code === 'VALIDATION_ERROR' || parsed.code === 'INVALID_REQUEST') {
      return 'Revise os dados, datas e horários da atividade e tente novamente.';
    }
  }

  return 'Não foi possível salvar a atividade agora. Tente novamente em instantes.';
}

export function getActivityDeleteErrorMessage(error: unknown): string {
  const parsed = readApiError(error);

  if (parsed.kind === 'network') {
    return 'Não foi possível conectar ao servidor. Verifique sua conexão e tente excluir novamente.';
  }

  if (
    parsed.kind === 'api' &&
    (parsed.status === 404 ||
      parsed.code === 'ACTIVITY_NOT_FOUND' ||
      parsed.code === 'TRIP_NOT_FOUND')
  ) {
    return 'Esta atividade não foi encontrada ou já foi removida.';
  }

  return 'Não foi possível excluir a atividade agora. Tente novamente em instantes.';
}

export function getPlacesErrorMessage(error: unknown): string {
  const parsed = readApiError(error);

  if (parsed.kind === 'network') {
    return 'Sem conexão para buscar locais agora. Você pode preencher a atividade manualmente.';
  }

  if (parsed.kind === 'api') {
    if (parsed.code === 'PLACES_TIMEOUT' || parsed.status === 504) {
      return 'A busca de locais demorou mais do que o esperado. Tente novamente ou preencha manualmente.';
    }
    if (parsed.code === 'PLACES_UNAVAILABLE' || parsed.status === 503) {
      return 'A busca no Google Places está indisponível no momento. Você pode preencher a atividade manualmente.';
    }
    if (parsed.code === 'PLACE_NOT_FOUND' || parsed.status === 404) {
      return 'Não encontramos os detalhes deste local. Escolha outro resultado ou preencha manualmente.';
    }
  }

  return 'Não foi possível buscar locais agora. Você pode preencher a atividade manualmente.';
}

export function getTripExpenseSaveErrorMessage(error: unknown): string {
  const parsed = readApiError(error);

  if (parsed.kind === 'network') {
    return 'Não foi possível conectar ao servidor. Verifique sua conexão e tente salvar novamente.';
  }

  if (parsed.kind === 'api') {
    if (parsed.code === 'TRIP_NOT_FOUND') {
      return 'Esta viagem não foi encontrada ou já foi removida.';
    }
    if (parsed.code === 'EXPENSE_NOT_FOUND' || parsed.status === 404) {
      return 'Este custo geral não foi encontrado ou já foi removido.';
    }
    if (parsed.code === 'ACTIVITY_COST_CURRENCY_MISMATCH') {
      return 'A moeda da viagem mudou. Reabra a janela e confira o valor na moeda atual.';
    }
    if (parsed.code === 'VALIDATION_ERROR' || parsed.code === 'INVALID_REQUEST') {
      return 'Revise o título, a categoria e o valor do custo e tente novamente.';
    }
  }

  return 'Não foi possível salvar o custo geral agora. Tente novamente em instantes.';
}

export function getTripExpenseDeleteErrorMessage(error: unknown): string {
  const parsed = readApiError(error);

  if (parsed.kind === 'network') {
    return 'Não foi possível conectar ao servidor. Verifique sua conexão e tente excluir novamente.';
  }

  if (
    parsed.kind === 'api' &&
    (parsed.status === 404 ||
      parsed.code === 'EXPENSE_NOT_FOUND' ||
      parsed.code === 'TRIP_NOT_FOUND')
  ) {
    return 'Este custo geral não foi encontrado ou já foi removido.';
  }

  return 'Não foi possível excluir o custo geral agora. Tente novamente em instantes.';
}

export function getTravelerSaveErrorMessage(error: unknown): string {
  const parsed = readApiError(error);
  if (parsed.kind === 'api' && parsed.code === 'TRAVELER_NOT_FOUND') {
    return 'Este viajante já foi removido. Atualize a página e tente novamente.';
  }
  return 'Não foi possível salvar a alteração. Tente novamente.';
}
