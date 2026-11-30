/** What a turn reports before its text streams (SSE `status`). */
export interface AtlasProgress {
  step: string;
  detail?: string;
}

const LABELS: Record<string, string> = {
  understanding: 'Entendendo seu pedido…',
  memory: 'Organizando a memória…',
  thinking: 'Pensando na melhor resposta…',
  trip: 'Consultando sua viagem…',
  places: 'Buscando lugares…',
  web: 'Pesquisando na web…',
  writing: 'Escrevendo a resposta…',
};

/** pt-BR copy for a progress step; an unknown step keeps the generic wait message. */
export function progressLabel(progress: AtlasProgress | undefined): string {
  if (!progress) return 'Atlas está pensando…';
  if (progress.detail && (progress.step === 'web' || progress.step === 'places')) {
    return `${progress.step === 'web' ? 'Pesquisando' : 'Buscando'}: ${progress.detail}…`;
  }
  return LABELS[progress.step] ?? 'Atlas está pensando…';
}
