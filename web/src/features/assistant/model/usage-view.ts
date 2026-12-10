import type { TFunction } from 'i18next';
import { getIntlLocale } from '@/shared/i18n/formatting';
import { getActiveLocale } from '@/shared/i18n/i18n';
import type { AppLocale } from '@/shared/i18n/locales';
import type { TurnUsage, UsageOperation, UsageTotals } from './atlas-types';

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

export interface TurnSummary {
  replyCount: number;
  compactionCount: number;
  averageLatencyMs: number | null;
}

/** Counts replies and manual compactions, averaging latency across finished replies only. */
export function summarizeTurns(turns: TurnUsage[]): TurnSummary {
  let replyCount = 0;
  let compactionCount = 0;
  let finishedCount = 0;
  let finishedLatencyMs = 0;
  for (const turn of turns) {
    if (turn.messageId === null) {
      compactionCount += 1;
      continue;
    }
    replyCount += 1;
    if (turn.status !== 'pending') {
      finishedCount += 1;
      finishedLatencyMs += turn.latencyMs;
    }
  }
  return {
    replyCount,
    compactionCount,
    averageLatencyMs: finishedCount > 0 ? Math.round(finishedLatencyMs / finishedCount) : null,
  };
}

export function totalTokens(totals: UsageTotals): number {
  return totals.inputTokens + totals.outputTokens + totals.reasoningTokens;
}

export function formatTokens(count: number, locale: AppLocale = getActiveLocale()): string {
  return count.toLocaleString(getIntlLocale(locale));
}

export function formatLatency(ms: number, locale: AppLocale = getActiveLocale()): string {
  if (ms < 1000) return `${ms} ms`;
  return `${(ms / 1000).toLocaleString(getIntlLocale(locale), { maximumFractionDigits: 1 })} s`;
}

const usdFormatters = new Map<AppLocale, Intl.NumberFormat>();

function getUsdFormatter(locale: AppLocale): Intl.NumberFormat {
  let formatter = usdFormatters.get(locale);
  if (!formatter) {
    formatter = new Intl.NumberFormat(getIntlLocale(locale), {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 2,
      maximumFractionDigits: 4,
    });
    usdFormatters.set(locale, formatter);
  }
  return formatter;
}

/** Formats an estimated USD cost; callers omit cost UI when the estimate is null. */
export function formatCostUsd(
  value: number,
  t: TFunction<'assistant'>,
  locale: AppLocale = getActiveLocale(),
): string {
  const usd = getUsdFormatter(locale);
  if (value > 0 && value < 0.0001) return t('usage.belowCost', { amount: usd.format(0.0001) });
  return usd.format(value);
}
