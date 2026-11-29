import { describe, expect, it } from 'vitest';
import { deckReducer, initialDeck } from './deck';

describe('deckReducer', () => {
  const reduce = deckReducer(3);

  it('moves one option at a time and reaches the summary', () => {
    let state = reduce(initialDeck, { type: 'select', id: 'a' });
    state = reduce(state, { type: 'skip', id: 'b' });
    state = reduce(state, { type: 'select', id: 'c' });
    expect(state).toMatchObject({ index: 3, selected: ['a', 'c'] });
    expect(reduce(state, { type: 'skip', id: 'x' }).index).toBe(3);
  });

  it('goes back without losing picks and never duplicates one', () => {
    let state = reduce(initialDeck, { type: 'select', id: 'a' });
    state = reduce(state, { type: 'back' });
    expect(state).toMatchObject({ index: 0, direction: 'back' });
    state = reduce(state, { type: 'select', id: 'a' });
    expect(state.selected).toEqual(['a']);
    expect(reduce(reduce(state, { type: 'back' }), { type: 'skip', id: 'a' }).selected).toEqual([]);
    expect(reduce(state, { type: 'restart' }).index).toBe(0);
  });
});
