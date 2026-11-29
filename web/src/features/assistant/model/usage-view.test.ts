import { describe, expect, it } from 'vitest';
import type { OperationUsage, TurnUsage } from './atlas-types';
import {
  formatCostUsd,
  formatLatency,
  formatTokens,
  modelsByRole,
  turnLabel,
  turnNotice,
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

function usageTurn(operations: OperationUsage[], messageId: number | null = 1): TurnUsage {
  return {
    messageId,
    status: messageId === null ? null : 'completed',
    createdAt: '2026-11-29T14:32:00Z',
    failure: null,
    latencyMs: 1,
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

  it('explains a failed turn by its last failed call, in plain language', () => {
    const failedOp = (
      operation: OperationUsage['operation'],
      failure: OperationUsage['failure'],
    ): OperationUsage => ({ ...op(operation, 'm'), failure });
    const failed = (operations: OperationUsage[]): Pick<TurnUsage, 'status' | 'operations'> => ({
      status: 'failed',
      operations,
    });
    expect(
      turnNotice(failed([failedOp('SEARCH', 'TIMEOUT'), failedOp('REPLY', 'TRUNCATED')])),
    ).toEqual({ text: 'A resposta foi interrompida. Tente de novo.', tone: 'failure' });
    expect(turnNotice(failed([failedOp('REPLY', 'TIMEOUT')]))?.text).toMatch(/demorou demais/);
    expect(turnNotice(failed([failedOp('PLAN', 'PROVIDER')]))?.text).toMatch(/indisponível/);
    expect(turnNotice(failed([op('REPLY', 'm')]))?.text).toBe(
      'O Atlas não respondeu esta mensagem.',
    );
  });

  it('notes a completed turn that absorbed a failed step, and stays silent otherwise', () => {
    const completed = (
      failure: OperationUsage['failure'],
      operation: OperationUsage['operation'],
    ) =>
      turnNotice({
        status: 'completed',
        operations: [{ ...op(operation, 'm'), failure }, op('REPLY', 'm')],
      });
    expect(completed('INVALID_PLAN', 'PLAN')).toEqual({
      text: 'O Atlas não conseguiu concluir uma ação desta resposta.',
      tone: 'note',
    });
    expect(completed('PROVIDER', 'SEARCH')).toEqual({
      text: 'A busca na web não respondeu; o Atlas seguiu sem ela.',
      tone: 'note',
    });
    expect(completed(null, 'PLAN')).toBeNull();
    expect(turnNotice({ status: 'pending', operations: [] })).toBeNull();
    expect(
      turnNotice({ status: null, operations: [{ ...op('COMPACT', 'm'), failure: 'TIMEOUT' }] }),
    ).toEqual({ text: 'A compactação não foi concluída.', tone: 'failure' });
  });

  it('formats tokens, latency and the estimated cost', () => {
    expect(formatTokens(12345)).toBe('12.345');
    expect(formatLatency(850)).toBe('850 ms');
    expect(formatLatency(3240)).toBe('3,2 s');
    expect(formatCostUsd(null)).toBe('Estimativa indisponível');
    expect(formatCostUsd(0.0123)).toBe('US$\u00a00,0123');
    expect(formatCostUsd(1.5)).toBe('US$\u00a01,50');
    expect(formatCostUsd(0.00001)).toBe('menos de US$\u00a00,0001');
  });

  it('labels replies and manual compactions', () => {
    expect(turnLabel({ messageId: 3, createdAt: '2026-11-29T14:32:00Z' })).toMatch(/^Resposta · /);
    expect(turnLabel({ messageId: null, createdAt: '2026-11-29T14:32:00Z' })).toMatch(
      /^Compactação manual · /,
    );
  });
});
