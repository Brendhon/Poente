import { describe, expect, it } from 'vitest';
import type { OperationUsage, TurnUsage } from './atlas-types';
import {
  formatCostUsd,
  formatLatency,
  formatTokens,
  modelsByRole,
  summarizeTurns,
} from './usage-view';

function op(operation: OperationUsage['operation'], model: string): OperationUsage {
  return {
    operation,
    model,
    inputTokens: 1,
    outputTokens: 1,
    reasoningTokens: null,
    latencyMs: 1,
    searches: 0,
    failure: null,
    estimatedCostUsd: null,
  };
}

function usageTurn(
  operations: OperationUsage[],
  messageId: number | null = 1,
  options: { status?: TurnUsage['status']; latencyMs?: number } = {},
): TurnUsage {
  return {
    messageId,
    status: messageId === null ? null : (options.status ?? 'completed'),
    createdAt: '2026-11-29T14:32:00Z',
    failure: null,
    latencyMs: options.latencyMs ?? 1,
    estimatedCostUsd: null,
    operations,
  };
}

describe('usage-view', () => {
  it('groups models by role in first-use order, oldest turn first', () => {
    const turns = [
      usageTurn([op('PLAN', 'lite-2'), op('REPLY', 'flash')], 2),
      usageTurn([op('COMPACT', 'lite')], null),
      usageTurn([op('CLASSIFY', 'lite'), op('SEARCH', 'lite'), op('REPLY', 'flash')], 1),
    ];
    expect(modelsByRole(turns)).toEqual({
      planning: ['lite', 'lite-2'],
      reply: ['flash'],
      compaction: ['lite'],
    });
  });

  it('summarizes replies, manual compactions and average latency ignoring pending turns', () => {
    const turns = [
      usageTurn([op('REPLY', 'flash')], 3, { status: 'pending', latencyMs: 500 }),
      usageTurn([op('REPLY', 'flash')], 2, { status: 'failed', latencyMs: 2200 }),
      usageTurn([op('COMPACT', 'lite')], null, { latencyMs: 800 }),
      usageTurn([op('REPLY', 'flash')], 1, { status: 'completed', latencyMs: 3240 }),
    ];
    expect(summarizeTurns(turns)).toEqual({
      replyCount: 3,
      compactionCount: 1,
      averageLatencyMs: 2720,
    });
  });

  it('returns null average latency when there are no finished replies', () => {
    const turns = [
      usageTurn([op('REPLY', 'flash')], 1, { status: 'pending', latencyMs: 500 }),
      usageTurn([op('COMPACT', 'lite')], null, { latencyMs: 800 }),
    ];
    expect(summarizeTurns(turns)).toEqual({
      replyCount: 1,
      compactionCount: 1,
      averageLatencyMs: null,
    });
  });

  it('formats tokens, latency and the estimated cost', () => {
    expect(formatTokens(12345)).toBe('12.345');
    expect(formatLatency(850)).toBe('850 ms');
    expect(formatLatency(3240)).toBe('3,2 s');
    expect(formatCostUsd(0.0123)).toBe('US$\u00a00,0123');
    expect(formatCostUsd(1.5)).toBe('US$\u00a01,50');
    expect(formatCostUsd(0.00001)).toBe('menos de US$\u00a00,0001');
  });
});
