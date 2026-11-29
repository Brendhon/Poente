import type { TurnUsage, UsageFailure, UsageOperation, UsageTotals } from './atlas-types';

export type ModelRole = 'planning' | 'reply' | 'compaction';

const ROLE_OF: Record<UsageOperation, ModelRole> = {
  CLASSIFY: 'planning',
  PLAN: 'planning',
  SEARCH: 'planning',
  REPLY: 'reply',
  COMPACT: 'compaction',
};

/** Distinct models per role, in first-use order; operations themselves are never shown. */
export function modelsByRole(turns: TurnUsage[]): Record<ModelRole, string[]> {
  const roles: Record<ModelRole, Set<string>> = {
    planning: new Set(),
    reply: new Set(),
    compaction: new Set(),
  };
  // Turns come newest first; walk oldest first so the order matches first use.
  for (const turn of [...turns].reverse()) {
    for (const operation of turn.operations)
      roles[ROLE_OF[operation.operation]].add(operation.model);
  }
  return {
    planning: [...roles.planning],
    reply: [...roles.reply],
    compaction: [...roles.compaction],
  };
}

const FAILURE_COPY: Record<UsageFailure, string> = {
  TRUNCATED: 'A resposta foi interrompida. Tente de novo.',
  TIMEOUT: 'O Atlas demorou demais para responder. Tente de novo.',
  PROVIDER: 'O serviço de IA ficou indisponível neste momento.',
  INVALID_PLAN: 'O Atlas não conseguiu concluir uma ação desta resposta.',
};

export interface TurnNotice {
  text: string;
  /** `failure` when the reply did not come; `note` when it came despite a failed step. */
  tone: 'failure' | 'note';
}

/**
 * Plain-language notice for a turn, or null when every call went through. A failed turn is
 * explained by its last failed call, since an earlier search can fail and be absorbed.
 */
export function turnNotice(turn: Pick<TurnUsage, 'status' | 'operations'>): TurnNotice | null {
  const failed = turn.operations.filter((operation) => operation.failure);
  if (turn.status === 'failed') {
    const last = failed.at(-1)?.failure;
    return {
      text: last ? FAILURE_COPY[last] : 'O Atlas não respondeu esta mensagem.',
      tone: 'failure',
    };
  }
  if (turn.status === 'pending' || failed.length === 0) return null;
  if (failed.some((operation) => operation.failure === 'INVALID_PLAN')) {
    return { text: FAILURE_COPY.INVALID_PLAN, tone: 'note' };
  }
  if (turn.status === null) return { text: 'A compactação não foi concluída.', tone: 'failure' };
  return { text: 'A busca na web não respondeu; o Atlas seguiu sem ela.', tone: 'note' };
}

export function totalTokens(totals: UsageTotals): number {
  return totals.inputTokens + totals.outputTokens + totals.reasoningTokens;
}

export function formatTokens(count: number): string {
  return count.toLocaleString('pt-BR');
}

export function formatLatency(ms: number): string {
  if (ms < 1000) return `${ms} ms`;
  return `${(ms / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} s`;
}

const usd = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 2,
  maximumFractionDigits: 4,
});

/** An estimate, never an invoice; null means some call had no configured rate. */
export function formatCostUsd(value: number | null): string {
  if (value === null) return 'Estimativa indisponível';
  if (value > 0 && value < 0.0001) return `menos de ${usd.format(0.0001)}`;
  return usd.format(value);
}

const when = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
});

export function turnLabel(turn: Pick<TurnUsage, 'messageId' | 'createdAt'>): string {
  const time = when.format(new Date(turn.createdAt));
  return turn.messageId === null ? `Compactação manual · ${time}` : `Resposta · ${time}`;
}
