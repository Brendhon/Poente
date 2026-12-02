import { readApiError } from '@/shared/api/error-reader';

/** pt-BR copy for Atlas failures, classified by `code`/status only. */
export function getAtlasErrorMessage(error: unknown): string {
  const parsed = readApiError(error);
  if (parsed.kind === 'network')
    return 'Sem conexão com o Poente. Verifique a internet e tente de novo.';
  switch (parsed.code) {
    case 'ATLAS_CONFLICT':
      return 'O Atlas ainda está concluindo outra ação nesta conversa. Aguarde um instante.';
    case 'ATLAS_PROVIDER_UNAVAILABLE':
    case 'ATLAS_GENERATION_FAILED':
      return 'O Atlas não conseguiu responder agora. Tente novamente.';
    case 'ATLAS_NOT_FOUND':
      return 'Esta conversa ou item não está mais disponível.';
    case 'ACTIVITY_MOVE_OVERLAPS_NOT_ACCEPTED':
      return 'A mudança cria conflito de horário. Marque "Manter mesmo com conflito" para seguir.';
    case 'ACTIVITY_MOVE_PREVIEW_STALE':
      return 'O roteiro mudou desde a proposta. Peça ao Atlas para revisar a mudança.';
    case 'TRAVELER_REVIEW_STALE':
      return 'As preferências mudaram. Clique em confirmar para carregar a revisão atualizada.';
    case 'TRIP_DATES_CONFLICT_WITH_ACTIVITIES':
      return 'Há atividades fora das novas datas. Ajuste ou mova essas atividades antes.';
    case 'VALIDATION_ERROR':
    case 'INVALID_REQUEST':
      return 'Não foi possível enviar esta mensagem. Revise o texto e tente de novo.';
    default:
      return 'Algo deu errado. Tente novamente.';
  }
}
