import { describe, expect, it } from 'vitest';
import type { AtlasTurn } from './atlas-types';
import { withoutRetriedFailures } from './retried-turns';

function turn(id: number, question: string, status: AtlasTurn['status']): AtlasTurn {
  return {
    id,
    clientMessageId: `c${id}`,
    question,
    answer: status === 'completed' ? 'ok' : null,
    status,
    createdAt: '2026-12-06T21:30:00Z',
    blocks: [],
  };
}

describe('withoutRetriedFailures', () => {
  it('hides failures the traveler sent again', () => {
    const turns = [
      turn(1, 'Preços dos passeios', 'failed'),
      turn(2, 'Preços dos passeios', 'failed'),
      turn(3, 'Preços dos passeios ', 'completed'),
    ];
    expect(withoutRetriedFailures(turns).map((t) => t.id)).toEqual([3]);
  });

  it('keeps the last failure when nobody retried it', () => {
    const turns = [
      turn(1, 'Preços dos passeios', 'failed'),
      turn(2, 'Preços dos passeios', 'failed'),
    ];
    expect(withoutRetriedFailures(turns).map((t) => t.id)).toEqual([2]);
  });

  it('keeps a failure followed by a different question', () => {
    const turns = [
      turn(1, 'Preços dos passeios', 'failed'),
      turn(2, 'Clima em julho', 'completed'),
    ];
    expect(withoutRetriedFailures(turns).map((t) => t.id)).toEqual([1, 2]);
  });

  it('hides the last failure while the same question is being answered again', () => {
    const turns = [turn(1, 'Clima', 'completed'), turn(2, 'Preços dos passeios', 'failed')];
    expect(withoutRetriedFailures(turns, 'Preços dos passeios').map((t) => t.id)).toEqual([1]);
  });
});
