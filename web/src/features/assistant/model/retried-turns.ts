import type { AtlasTurn } from './atlas-types';

/**
 * Hides a failed turn the traveler sent again: the next turn, or the reply still in flight, asks
 * the same question. A failure nobody retried stays visible.
 */
export function withoutRetriedFailures(turns: AtlasTurn[], pendingQuestion?: string): AtlasTurn[] {
  return turns.filter((turn, index) => {
    if (turn.status !== 'failed') return true;
    const next = turns[index + 1]?.question ?? pendingQuestion;
    return next?.trim() !== turn.question.trim();
  });
}
